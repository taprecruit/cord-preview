import { Op } from 'sequelize';

import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import type { Logger } from 'server/src/logging/Logger.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import type { EmptyJsonObject } from 'common/types/index.ts';
import {
  teamsAppCredentials,
  teamsCredentialsConfigured,
} from 'server/src/teams/config.ts';
import {
  delegatedTokenForLink,
  listStandardChannels,
  markLinkNeedsReauth,
  TeamsGraphError,
} from 'server/src/teams/graph.ts';
import { graphStatusNeedsReconnect } from 'server/src/teams/reauth.ts';

// One Entra app per deployment. Register the cron on every tier that has
// those credentials, including cord-test where CORD_TIER is prod. A deploy
// with no Teams vars adds no schedule and does not throw.
const syncTeamsChannelsListJob = new AsyncTierJobDefinition(
  'syncTeamsChannelsList',
  syncTeamsChannelsList,
);
if (teamsAppCredentials()) {
  syncTeamsChannelsListJob.schedule({
    tier: 'all',
    name: 'daily',
    cron: '0 10 * * *',
    data: {},
  });
}
export default syncTeamsChannelsListJob;

// Each platform org lists channels with its own grant, so the channels it
// offers are always ones its connecting user can see.
async function syncTeamsChannelsList(_: EmptyJsonObject, logger: Logger) {
  if (!teamsCredentialsConfigured()) {
    logger.info('Skipping Teams channel sync; JobNav credentials are not set');
    return;
  }
  const links = await TeamsLinkedOrgEntity.findAll({
    where: { refreshToken: { [Op.ne]: null } },
  });
  for (const link of links) {
    try {
      await syncChannelsForLink(link);
    } catch (error) {
      if (
        error instanceof TeamsGraphError &&
        graphStatusNeedsReconnect(error.status, error.graphErrorCode)
      ) {
        await markLinkNeedsReauth(link);
      }
      logger.exceptionLogger('Teams channel sync failed for an org', {
        orgID: link.sourceOrgID,
      })(error);
    }
  }
}

async function syncChannelsForLink(link: TeamsLinkedOrgEntity) {
  const accessToken = await delegatedTokenForLink(link);
  if (!accessToken) {
    return;
  }
  const teamsOrg = await OrgEntity.findByPk(link.teamsOrgID);
  if (!teamsOrg) {
    return;
  }
  const channels = await listStandardChannels(accessToken);
  // Only teams in this tenant that have the bot installed can be posted to.
  const installed = await TeamsConversationReferenceEntity.findAll({
    where: {
      scope: 'team',
      teamID: { [Op.ne]: null },
      tenantID: teamsOrg.externalID,
    },
  });
  const installedTeams = new Set(
    installed.map((reference) => reference.teamID),
  );
  const key = (teamID: string, channelID: string) => `${teamID}/${channelID}`;
  const current = new Set(
    channels.map((channel) => key(channel.teamID, channel.channelID)),
  );
  for (const channel of channels) {
    await TeamsChannelEntity.upsert({
      sourceOrgID: link.sourceOrgID,
      teamID: channel.teamID,
      channelID: channel.channelID,
      name: channel.name,
      membershipType: channel.membershipType,
      added: installedTeams.has(channel.teamID),
    });
  }
  // Drop channels the connecting user can no longer see, so they cannot be
  // chosen as share targets.
  const stored = await TeamsChannelEntity.findAll({
    where: { sourceOrgID: link.sourceOrgID },
  });
  for (const row of stored) {
    if (!current.has(key(row.teamID, row.channelID))) {
      await row.destroy();
    }
  }
}
