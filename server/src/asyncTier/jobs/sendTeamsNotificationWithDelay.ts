import type { UUID } from 'common/types/index.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import { Viewer } from 'server/src/auth/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { getSequelize } from 'server/src/entity/sequelize.ts';
import { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { contextWithSession } from 'server/src/RequestContext.ts';
import type { Logger } from 'server/src/logging/Logger.ts';
import { sendPersonalActivity } from 'server/src/teams/bot.ts';
import { teamsNotificationActivity } from 'server/src/teams/card.ts';
import { findOrCreatePersonalConversation } from 'server/src/teams/personal.ts';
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
  pageURL: string | null;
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
  if (data.viewerUserID !== data.platformTargetUserID && message) {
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

  const delivered = await tryDeliverTeamsDM(data, data.viewerOrgID, logger);
  if (!delivered && data.emailFallback) {
    logger.info('Teams DM was not possible; sending the email fallback', {
      targetTeamsUserID: data.targetTeamsUserID,
    });
    await sendEmailNotification(data.emailFallback);
  }
}

// Any failure to deliver, whether the person cannot be messaged or the send
// itself errors, counts as not delivered so the email fallback applies.
async function tryDeliverTeamsDM(
  data: SendTeamsNotificationData,
  platformOrgID: UUID,
  logger: Logger,
): Promise<boolean> {
  try {
    const teamsUser = await UserEntity.findByPk(data.targetTeamsUserID);
    const platformOrg = await OrgEntity.findByPk(platformOrgID);
    const teamsOrg = await platformOrg?.loadLinkedTeamsOrg();
    if (!teamsUser || !teamsOrg) {
      return false;
    }
    const conversation = await findOrCreatePersonalConversation(
      teamsOrg,
      teamsUser,
    );
    if (!conversation) {
      return false;
    }
    const sent = await sendPersonalActivity({
      serviceUrl: conversation.serviceUrl,
      conversationID: conversation.conversationID,
      activity: teamsNotificationActivity({
        title: [data.senderName, data.actionText].filter(Boolean).join(' '),
        text: data.messageText,
        imageURLs: data.imageURLs,
        url: data.pageURL,
      }),
    });
    return !sent.forbidden && !!sent.id;
  } catch (error) {
    logger.warn('Teams DM failed', {
      failure: error instanceof Error ? error.message : 'error',
    });
    return false;
  }
}
