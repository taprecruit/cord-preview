import { Sequelize } from 'sequelize';
import { v4 as uuid } from 'uuid';

import { ApplicationEntity } from 'server/src/entity/application/ApplicationEntity.ts';
import { MessageEntity } from 'server/src/entity/message/MessageEntity.ts';
import { MessageMutator } from 'server/src/entity/message/MessageMutator.ts';
import { PageEntity } from 'server/src/entity/page/PageEntity.ts';
import { TeamsMessageEntity } from 'server/src/entity/teams_message/TeamsMessageEntity.ts';
import { TeamsMirroredThreadEntity } from 'server/src/entity/teams_mirrored_thread/TeamsMirroredThreadEntity.ts';
import { ThreadEntity } from 'server/src/entity/thread/ThreadEntity.ts';
import { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import type { FlagsUser } from 'server/src/featureflags/index.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { executeNewMessageCreationTasks } from 'server/src/message/executeMessageTasks.ts';
import { getSequelize } from 'server/src/entity/sequelize.ts';
import { publishPubSubEvent } from 'server/src/pubsub/index.ts';
import { contextWithSession } from 'server/src/RequestContext.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { filesFromTeamsActivity } from 'server/src/teams/files.ts';
import {
  messageContentFromTeamsText,
  plainTextFromTeamsActivity,
} from 'server/src/teams/message.ts';
import type { TeamsActivity } from 'server/src/teams/types.ts';
import { viewerForTeamsAuthor } from 'server/src/teams/users.ts';

export async function importTeamsReply(activity: TeamsActivity): Promise<void> {
  const logger = anonymousLogger();
  const activityID = activity.id;
  const conversationID = activity.conversation?.id;
  if (!activityID || !conversationID) {
    return;
  }
  const creds = teamsAppCredentials();
  const fromID = activity.from?.id ?? '';
  if (creds && (fromID === creds.appID || fromID.endsWith(creds.appID))) {
    return;
  }
  const alreadyImported = await TeamsMessageEntity.findOne({
    where: { teamsMessageID: activityID },
  });
  if (alreadyImported) {
    return;
  }

  const mirror =
    (await TeamsMirroredThreadEntity.findOne({
      where: { conversationID },
    })) ||
    (activity.replyToId
      ? await TeamsMirroredThreadEntity.findOne({
          where: { teamsRootMessageID: activity.replyToId },
        })
      : null);
  if (!mirror) {
    return;
  }
  const root =
    activity.replyToId && activity.replyToId !== activityID
      ? activity.replyToId
      : mirror.teamsRootMessageID;
  if (activityID === mirror.teamsRootMessageID) {
    return;
  }

  const text = plainTextFromTeamsActivity(
    activity.text,
    activity.entities,
    creds?.appID,
  );
  const thread = await ThreadEntity.findByPk(mirror.threadID);
  if (!thread) {
    return;
  }
  const sharerMessage = await TeamsMessageEntity.findOne({
    where: {
      channelID: mirror.channelID,
      teamsMessageID: mirror.teamsRootMessageID,
    },
  });
  const sharerUserID = sharerMessage?.sharerUserID;
  const sharer = sharerUserID ? await UserEntity.findByPk(sharerUserID) : null;
  if (!sharer) {
    logger.warn('Teams reply has no Cord sharer to attribute', {
      threadID: mirror.threadID,
    });
    return;
  }

  const { viewer, namePrefix } = await viewerForTeamsAuthor({
    aadObjectID: activity.from?.aadObjectId,
    threadOrgID: mirror.threadOrgID,
    sharerUserID: sharer.id,
    authorName: activity.from?.name || 'Teams',
  });
  const body = namePrefix ? `${namePrefix}: ${text}` : text;
  const context = await contextWithSession(
    { viewer },
    getSequelize(),
    null,
    null,
  );
  const message = await new MessageMutator(
    viewer,
    context.loaders,
  ).createMessage({
    id: uuid(),
    thread,
    content: messageContentFromTeamsText(body || ' '),
    url: null,
    importedTeamsChannelID: mirror.channelID,
    importedTeamsMessageID: activityID,
    importedTeamsRootMessageID: root,
  });
  await TeamsMessageEntity.create({
    teamsOrgID: mirror.teamsOrgID,
    teamID: mirror.teamID,
    channelID: mirror.channelID,
    teamsMessageID: activityID,
    messageID: message.id,
    sharerOrgID: mirror.threadOrgID,
    sharerUserID: sharer.id,
    timestamp: new Date(),
  });

  const fileAttachments = await filesFromTeamsActivity({
    activity,
    sharerViewer: viewer,
    logger,
  });

  const application = await ApplicationEntity.findByPk(
    thread.platformApplicationID,
  );
  const page = await PageEntity.findOne({
    where: { contextHash: thread.pageContextHash },
  });
  if (!application || !page) {
    logger.warn('Teams reply could not load the thread application or page', {
      threadID: thread.id,
      messageID: message.id,
    });
    return;
  }
  const flagsUser: FlagsUser = {
    userID: viewer.userID || '',
    orgID: viewer.orgID,
    platformApplicationID: application.id,
    version: context.clientVersion,
    customerID: application.customerID,
  };
  await executeNewMessageCreationTasks({
    context,
    flagsUser,
    application,
    page,
    thread,
    message,
    fileAttachments,
    annotationAttachments: [],
    screenshotAttachment: null,
    isFirstMessage: false,
    task: null,
    subscribeToThread: false,
    sendNotifications: true,
  });
}

// What Teams tells us about messages in mirrored threads. Only replies that
// were imported into Cord are touched; the messages the bot posted are Cord's.
export async function handleTeamsActivity(
  activity: TeamsActivity,
): Promise<void> {
  switch (activity.type) {
    case 'message':
      await importTeamsReply(activity);
      return;
    case 'messageUpdate':
      await applyTeamsEdit(activity);
      return;
    case 'messageDelete':
      await applyTeamsDelete(activity);
      return;
  }
}

async function importedMessageFor(activity: TeamsActivity) {
  if (!activity.id) {
    return null;
  }
  const copy = await TeamsMessageEntity.findOne({
    where: { teamsMessageID: activity.id },
  });
  const message = copy ? await MessageEntity.findByPk(copy.messageID) : null;
  if (!copy || !message || message.importedTeamsMessageID !== activity.id) {
    return null;
  }
  return { copy, message };
}

async function applyTeamsEdit(activity: TeamsActivity): Promise<void> {
  const found = await importedMessageFor(activity);
  if (!found) {
    return;
  }
  const { copy, message } = found;
  const text = plainTextFromTeamsActivity(
    activity.text,
    activity.entities,
    teamsAppCredentials()?.appID,
  );
  const { namePrefix } = await viewerForTeamsAuthor({
    aadObjectID: activity.from?.aadObjectId,
    threadOrgID: copy.sharerOrgID,
    sharerUserID: copy.sharerUserID,
    authorName: activity.from?.name || 'Teams',
  });
  const body = namePrefix ? `${namePrefix}: ${text}` : text;
  await MessageEntity.update(
    {
      content: messageContentFromTeamsText(body || ' '),
      lastUpdatedTimestamp: Sequelize.fn('NOW'),
    },
    { where: { id: message.id } },
  );
  await publishPubSubEvent(
    'thread-message-updated',
    { threadID: message.threadID },
    { messageID: message.id },
  );
}

async function applyTeamsDelete(activity: TeamsActivity): Promise<void> {
  const found = await importedMessageFor(activity);
  if (!found) {
    return;
  }
  const { message } = found;
  await MessageEntity.update(
    { deletedTimestamp: Sequelize.fn('NOW') },
    { where: { id: message.id } },
  );
  await publishPubSubEvent(
    'thread-message-removed',
    { threadID: message.threadID },
    { messageID: message.id },
  );
}
