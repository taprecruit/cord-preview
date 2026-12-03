import { Op } from 'sequelize';

import { isInlineDisplayableImage } from '@cord-sdk/react/common/lib/uploads.ts';
import type { UUID } from 'common/types/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { FileEntity } from 'server/src/entity/file/FileEntity.ts';
import type { MessageEntity } from 'server/src/entity/message/MessageEntity.ts';
import { MessageAttachmentEntity } from 'server/src/entity/message_attachment/MessageAttachmentEntity.ts';
import type { ThreadEntity } from 'server/src/entity/thread/ThreadEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import { TeamsMessageEntity } from 'server/src/entity/teams_message/TeamsMessageEntity.ts';
import { TeamsMirroredThreadEntity } from 'server/src/entity/teams_mirrored_thread/TeamsMirroredThreadEntity.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { ApiCallerError } from 'server/src/public/routes/platform/util.ts';
import { sendChannelActivity } from 'server/src/teams/bot.ts';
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
  const teamsOrg = platformOrg
    ? await platformOrg.loadLinkedTeamsOrg()
    : null;
  if (!platformOrg || !teamsOrg) {
    throw new ApiCallerError('teams_not_connected');
  }
  const reference = await TeamsConversationReferenceEntity.findOne({
    where: {
      teamID,
      scope: 'team',
      serviceUrl: { [Op.ne]: '' },
    },
  });
  if (!reference?.serviceUrl || !teamsOrg.externalID) {
    throw new ApiCallerError('teams_channel_not_found', {
      message:
        'Install JobNav in that team before sharing. The bot does not have a service URL for the team yet.',
    });
  }

  const text = message
    ? plainTextFromMessageContent(message.content)
    : thread.name || 'Shared from JobNav';
  const imageURLs = message ? await imageURLsForMessage(message) : [];
  const sent = await sendChannelActivity({
    serviceUrl: reference.serviceUrl,
    tenantID: teamsOrg.externalID,
    teamID,
    channelID,
    conversationID: null,
    activity: teamsCardActivity(text, imageURLs),
  });
  if (sent.forbidden || !sent.id || !sent.conversationID) {
    throw new ApiCallerError('teams_channel_not_found', {
      message: 'JobNav could not post in that Teams channel.',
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
    importedTeamsChannelID?: string | null;
    importedTeamsRootMessageID?: string | null;
  },
): Promise<void> {
  const mirror = await TeamsMirroredThreadEntity.findByPk(message.threadID);
  if (!mirror) {
    return;
  }
  if (
    args.importedTeamsChannelID === mirror.channelID &&
    args.importedTeamsRootMessageID === mirror.teamsRootMessageID
  ) {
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
    activity: teamsCardActivity(text, imageURLs, mirror.teamsRootMessageID),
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
