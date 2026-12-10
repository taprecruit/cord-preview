import { Op } from 'sequelize';
import { v4 as uuid } from 'uuid';

import type { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import type { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import { createPersonalConversation } from 'server/src/teams/bot.ts';

export type PersonalConversation = {
  serviceUrl: string;
  conversationID: string;
};

// The chat the bot can use to message this person. A stored one is reused.
// Otherwise the bot tries to open one using the service URL of any
// conversation it already has in the tenant. Null means the person is not
// reachable, and the caller should use another channel. Failures are not
// thrown because there is nothing the caller could do differently.
export async function findOrCreatePersonalConversation(
  teamsOrg: OrgEntity,
  teamsUser: UserEntity,
): Promise<PersonalConversation | null> {
  const aadObjectID = teamsUser.externalID;
  const tenantID = teamsOrg.externalID;
  if (!aadObjectID || !tenantID) {
    return null;
  }
  const stored = await TeamsConversationReferenceEntity.findOne({
    where: {
      scope: 'personal',
      tenantID,
      userAadID: aadObjectID,
      serviceUrl: { [Op.ne]: '' },
    },
  });
  if (stored) {
    return {
      serviceUrl: stored.serviceUrl,
      conversationID: stored.conversationID,
    };
  }
  const anyReference = await TeamsConversationReferenceEntity.findOne({
    where: { tenantID, serviceUrl: { [Op.ne]: '' } },
  });
  if (!anyReference) {
    return null;
  }
  try {
    const created = await createPersonalConversation({
      serviceUrl: anyReference.serviceUrl,
      tenantID,
      aadObjectID,
    });
    if (!created) {
      return null;
    }
    await TeamsConversationReferenceEntity.create({
      id: uuid(),
      refKey: `personal:${tenantID}:${aadObjectID}`,
      teamsOrgID: teamsOrg.id,
      scope: 'personal',
      teamID: null,
      channelID: null,
      userAadID: aadObjectID,
      conversationID: created.conversationID,
      serviceUrl: anyReference.serviceUrl,
      tenantID,
    });
    return {
      serviceUrl: anyReference.serviceUrl,
      conversationID: created.conversationID,
    };
  } catch {
    return null;
  }
}
