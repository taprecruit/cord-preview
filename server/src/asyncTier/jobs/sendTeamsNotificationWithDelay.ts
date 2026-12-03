import type { UUID } from 'common/types/index.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import { Viewer } from 'server/src/auth/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { getSequelize } from 'server/src/entity/sequelize.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { contextWithSession } from 'server/src/RequestContext.ts';
import { sendPersonalActivity } from 'server/src/teams/bot.ts';
import type { SendEmailNotificationWithDelayData } from 'server/src/asyncTier/jobs/sendEmailNotificationWithDelay.ts';
import { sendEmailNotification } from 'server/src/asyncTier/jobs/sendEmailNotificationWithDelay.ts';

export default new AsyncTierJobDefinition(
  'sendTeamsNotificationWithDelay',
  sendTeamsNotificationWithDelay,
);

export type SendTeamsNotificationData = {
  viewerUserID: UUID | undefined;
  viewerOrgID: UUID | undefined;
  viewerPlatformApplicationID: UUID | undefined;
  senderName: string;
  targetTeamsUserID: UUID;
  platformTargetUserID: UUID;
  messageID: UUID;
  actionText: string;
  messageText: string;
  imageURLs: string[];
  emailFallback: SendEmailNotificationWithDelayData | null;
};

export async function sendTeamsNotificationWithDelay(
  data: SendTeamsNotificationData,
) {
  const logger = anonymousLogger();
  if (!data.viewerUserID || !data.viewerOrgID) {
    throw new Error('Teams notification is missing the viewer');
  }
  let viewer: Viewer;
  if (data.viewerPlatformApplicationID) {
    const [user, org] = await Promise.all([
      UserEntity.findByPk(data.viewerUserID),
      OrgEntity.findByPk(data.viewerOrgID),
    ]);
    if (!user || !org) {
      throw new Error('Teams notification viewer could not be loaded');
    }
    viewer = await Viewer.createLoggedInPlatformViewer({ user, org });
  } else {
    viewer = Viewer.createLoggedInViewer(data.viewerUserID, data.viewerOrgID);
  }
  const context = await contextWithSession(
    { viewer },
    getSequelize(),
    null,
    null,
  );
  const message = await context.loaders.messageLoader.loadMessage(
    data.messageID,
  );
  if (
    data.viewerUserID !== data.platformTargetUserID &&
    message
  ) {
    const lastSeen = (
      await context.loaders.threadParticipantLoader.loadForUser({
        userID: data.platformTargetUserID,
        threadID: message.threadID,
      })
    )?.lastSeenTimestamp;
    if (lastSeen && lastSeen >= message.timestamp) {
      return;
    }
  }

  const teamsUser = await UserEntity.findByPk(data.targetTeamsUserID);
  const reference = teamsUser?.externalID
    ? await TeamsConversationReferenceEntity.findOne({
        where: { scope: 'personal', userAadID: teamsUser.externalID },
      })
    : null;
  const text = [data.senderName, data.actionText, data.messageText]
    .filter(Boolean)
    .join('\n');
  let forbidden = !reference;
  if (reference) {
    const sent = await sendPersonalActivity({
      serviceUrl: reference.serviceUrl,
      conversationID: reference.conversationID,
      activity: {
        type: 'message',
        text,
      },
    });
    forbidden = sent.forbidden;
    if (!sent.forbidden) {
      return;
    }
  }
  if (forbidden && data.emailFallback) {
    logger.info(
      'Teams mention DM was not allowed; sending the email fallback',
      { targetTeamsUserID: data.targetTeamsUserID },
    );
    await sendEmailNotification(data.emailFallback);
  }
}
