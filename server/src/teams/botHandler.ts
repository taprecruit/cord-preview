// Teams must reach POST /teams/bot/messages over public HTTPS.
// Local work: tunnel to the API port, set the bot messaging endpoint to
// https://<tunnel>/teams/bot/messages, and register
// https://<tunnel>/auth/teams/redirect as the Entra redirect URI.
// validDomains in the sideload manifest must include that host. Do not invent
// a service URL; installation in the team is what stores serviceUrl.
import type { Request, Response } from 'express';

import { v4 as uuid } from 'uuid';
import { AuthProviderType } from 'server/src/auth/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { importTeamsReply } from 'server/src/teams/inbound.ts';
import type { TeamsActivity } from 'server/src/teams/types.ts';

export default async function TeamsBotMessagesHandler(
  req: Request,
  res: Response,
) {
  const activity = req.body as TeamsActivity;
  try {
    if (
      activity?.type === 'conversationUpdate' ||
      activity?.type === 'installationUpdate'
    ) {
      await storeConversationReference(activity);
    } else if (activity?.type === 'message') {
      await importTeamsReply(activity);
    }
  } catch (error) {
    anonymousLogger().exceptionLogger('JobNav Teams activity failed')(error);
  }
  res.sendStatus(200);
}

async function storeConversationReference(activity: TeamsActivity) {
  const serviceUrl = activity.serviceUrl;
  const conversationID = activity.conversation?.id;
  if (!serviceUrl || !conversationID) {
    return;
  }
  if (
    activity.action === 'remove' ||
    activity.channelData?.eventType === 'teamDeleted'
  ) {
    await TeamsConversationReferenceEntity.destroy({
      where: { conversationID },
    });
    return;
  }
  const tenantID =
    activity.channelData?.tenant?.id || activity.conversation?.tenantId || null;
  const teamID = activity.channelData?.team?.id ?? null;
  const channelID = activity.channelData?.channel?.id ?? null;
  const userAadID = activity.from?.aadObjectId ?? null;
  const personal =
    activity.conversation?.conversationType === 'personal' ||
    (!teamID && !!userAadID);
  const scope = personal ? 'personal' : 'team';
  const refKey = personal
    ? `personal:${tenantID ?? 'unknown'}:${userAadID ?? conversationID}`
    : `team:${tenantID ?? 'unknown'}:${teamID ?? conversationID}`;
  const teamsOrg = tenantID
    ? await OrgEntity.findOne({
        where: {
          externalProvider: AuthProviderType.TEAMS,
          externalID: tenantID,
          platformApplicationID: null,
        },
      })
    : null;
  const existing = await TeamsConversationReferenceEntity.findOne({
    where: { refKey },
  });
  if (existing) {
    existing.conversationID = conversationID;
    existing.serviceUrl = serviceUrl;
    existing.teamsOrgID = teamsOrg?.id ?? existing.teamsOrgID;
    existing.teamID = teamID;
    existing.channelID = channelID;
    existing.userAadID = userAadID;
    existing.tenantID = tenantID;
    existing.scope = scope;
    await existing.save();
    return;
  }
  await TeamsConversationReferenceEntity.create({
    id: uuid(),
    refKey,
    teamsOrgID: teamsOrg?.id ?? null,
    scope,
    teamID,
    channelID,
    userAadID,
    conversationID,
    serviceUrl,
    tenantID,
  });
}
