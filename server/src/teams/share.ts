import { Op } from 'sequelize';

import type { MessageContent } from '@cord-sdk/types';

import { isInlineDisplayableImage } from '@cord-sdk/react/common/lib/uploads.ts';
import type { UUID } from 'common/types/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { FileEntity } from 'server/src/entity/file/FileEntity.ts';
import { MessageEntity } from 'server/src/entity/message/MessageEntity.ts';
import { MessageAttachmentEntity } from 'server/src/entity/message_attachment/MessageAttachmentEntity.ts';
import type { ThreadEntity } from 'server/src/entity/thread/ThreadEntity.ts';
import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import { TeamsMessageEntity } from 'server/src/entity/teams_message/TeamsMessageEntity.ts';
import { TeamsMirroredThreadEntity } from 'server/src/entity/teams_mirrored_thread/TeamsMirroredThreadEntity.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { ApiCallerError } from 'server/src/public/routes/platform/util.ts';
import {
  deleteBotActivity,
  sendChannelActivity,
  updateBotActivity,
} from 'server/src/teams/bot.ts';
import { teamsCardActivity } from 'server/src/teams/card.ts';
import { plainTextFromMessageContent } from 'server/src/teams/message.ts';

async function imageURLsForMessage(message: MessageEntity): Promise<string[]> {
  const attachments = await MessageAttachmentEntity.findAll({
    where: { messageID: message.id },
  });
  const fileIDs = attachments.flatMap((attachment) => attachment.getFileIDs());
  if (fileIDs.length === 0) {
    return [];
  }
  const files = await FileEntity.findAll({ where: { id: fileIDs } });
  return files
    .filter((file) => isInlineDisplayableImage(file.mimeType))
    .map((file) => file.getPermanentDownloadURL());
}

// Sharing starts the Teams thread from one message. If the Cord thread had
// replies before it, say so, so the Teams side does not look complete.
async function earlierRepliesFooter(
  message: MessageEntity,
): Promise<string | undefined> {
  const earlier = await MessageEntity.count({
    where: {
      threadID: message.threadID,
      timestamp: { [Op.lt]: message.timestamp },
      deletedTimestamp: null,
      type: { [Op.ne]: 'action_message' },
    },
  });
  if (earlier === 0) {
    return undefined;
  }
  return `${earlier} earlier ${
    earlier === 1 ? 'reply' : 'replies'
  } in this thread ${earlier === 1 ? 'is' : 'are'} not shown here.`;
}

export async function addThreadToSelectedTeamsChannel({
  thread,
  teamID,
  channelID,
  sharerUserID,
  message,
}: {
  thread: ThreadEntity;
  teamID: string;
  channelID: string;
  sharerUserID: UUID;
  message: MessageEntity | null;
}): Promise<void> {
  const existing = await TeamsMirroredThreadEntity.findByPk(thread.id);
  if (existing) {
    throw new ApiCallerError('thread_already_shared');
  }
  const platformOrg = await OrgEntity.findByPk(thread.orgID);
  const teamsOrg = platformOrg ? await platformOrg.loadLinkedTeamsOrg() : null;
  if (!platformOrg || !teamsOrg) {
    throw new ApiCallerError('teams_not_connected');
  }
  // The channel has to be one this group's own Teams connection listed. The
  // IDs come from the client, so they are never trusted on their own.
  const channel = await TeamsChannelEntity.findOne({
    where: { sourceOrgID: platformOrg.id, teamID, channelID },
  });
  if (!channel || !teamsOrg.externalID) {
    throw new ApiCallerError('teams_channel_not_found');
  }
  const reference = await TeamsConversationReferenceEntity.findOne({
    where: {
      teamID,
      scope: 'team',
      tenantID: teamsOrg.externalID,
      serviceUrl: { [Op.ne]: '' },
    },
  });
  if (!reference?.serviceUrl) {
    throw new ApiCallerError('teams_channel_not_found', {
      message:
        'Install JobNav Comments in that team before sharing. The bot does not have a service URL for the team yet.',
    });
  }

  const text = message
    ? plainTextFromMessageContent(message.content)
    : thread.name || 'Shared from JobNav Comments';
  const imageURLs = message ? await imageURLsForMessage(message) : [];
  const footer = message ? await earlierRepliesFooter(message) : undefined;
  const sent = await sendChannelActivity({
    serviceUrl: reference.serviceUrl,
    tenantID: teamsOrg.externalID,
    teamID,
    channelID,
    conversationID: null,
    activity: teamsCardActivity(text, imageURLs, { footer }),
  });
  if (sent.forbidden || !sent.id || !sent.conversationID) {
    throw new ApiCallerError('teams_channel_not_found', {
      message: 'JobNav Comments could not post in that Teams channel.',
    });
  }

  await TeamsMirroredThreadEntity.create({
    threadID: thread.id,
    threadOrgID: thread.orgID,
    teamsOrgID: teamsOrg.id,
    teamID,
    channelID,
    teamsRootMessageID: sent.id,
    conversationID: sent.conversationID,
    serviceUrl: reference.serviceUrl,
    timestamp: new Date(),
  });
  if (message) {
    await TeamsMessageEntity.create({
      teamsOrgID: teamsOrg.id,
      teamID,
      channelID,
      teamsMessageID: sent.id,
      messageID: message.id,
      sharerOrgID: thread.orgID,
      sharerUserID,
      timestamp: new Date(),
    });
  }
}

export async function addMessageToMirroredTeamsThread(
  message: MessageEntity,
  args: {
    importedTeamsMessageID?: string | null;
  },
): Promise<void> {
  const mirror = await TeamsMirroredThreadEntity.findByPk(message.threadID);
  if (!mirror) {
    return;
  }
  // A message imported from Teams is already there; posting it back would
  // echo it.
  if (args.importedTeamsMessageID) {
    return;
  }
  const teamsOrg = await OrgEntity.findByPk(mirror.teamsOrgID);
  if (!teamsOrg?.externalID) {
    anonymousLogger().warn('Teams mirror is missing its tenant', {
      threadID: message.threadID,
    });
    return;
  }
  const text = plainTextFromMessageContent(message.content);
  const imageURLs = await imageURLsForMessage(message);
  const sent = await sendChannelActivity({
    serviceUrl: mirror.serviceUrl,
    tenantID: teamsOrg.externalID,
    teamID: mirror.teamID,
    channelID: mirror.channelID,
    conversationID: mirror.conversationID,
    activity: teamsCardActivity(text, imageURLs, {
      replyToId: mirror.teamsRootMessageID,
    }),
  });
  if (sent.forbidden || !sent.id) {
    anonymousLogger().warn('Teams mirror post was rejected', {
      threadID: message.threadID,
      status: sent.status,
    });
    return;
  }
  await TeamsMessageEntity.create({
    teamsOrgID: mirror.teamsOrgID,
    teamID: mirror.teamID,
    channelID: mirror.channelID,
    teamsMessageID: sent.id,
    messageID: message.id,
    sharerOrgID: mirror.threadOrgID,
    sharerUserID: message.sourceID,
    timestamp: new Date(),
  });
}

// The Teams copy of a Cord message that the bot posted, or null when there is
// none to keep in step. Messages imported from Teams are the person's own, so
// the bot cannot edit or delete them.
async function mirroredTeamsCopy(message: MessageEntity) {
  if (message.importedTeamsMessageID) {
    return null;
  }
  const [mirror, copy] = await Promise.all([
    TeamsMirroredThreadEntity.findByPk(message.threadID),
    TeamsMessageEntity.findOne({ where: { messageID: message.id } }),
  ]);
  return mirror && copy ? { mirror, copy } : null;
}

export async function updateMirroredTeamsMessage(
  message: MessageEntity,
  content: MessageContent,
): Promise<void> {
  const found = await mirroredTeamsCopy(message);
  if (!found) {
    return;
  }
  const { mirror, copy } = found;
  const isRoot = copy.teamsMessageID === mirror.teamsRootMessageID;
  const edited = await updateBotActivity({
    serviceUrl: mirror.serviceUrl,
    conversationID: mirror.conversationID,
    activityID: copy.teamsMessageID,
    activity: teamsCardActivity(
      plainTextFromMessageContent(content),
      await imageURLsForMessage(message),
      isRoot ? {} : { replyToId: mirror.teamsRootMessageID },
    ),
  });
  if (!edited) {
    anonymousLogger().warn('Teams mirror edit was not applied', {
      messageID: message.id,
    });
  }
}

export async function deleteMirroredTeamsMessage(
  message: MessageEntity,
): Promise<void> {
  const found = await mirroredTeamsCopy(message);
  if (!found) {
    return;
  }
  const { mirror, copy } = found;
  await deleteBotActivity({
    serviceUrl: mirror.serviceUrl,
    conversationID: mirror.conversationID,
    activityID: copy.teamsMessageID,
  });
  // The mapping is no use once the Teams copy is gone.
  await copy.destroy();
}
