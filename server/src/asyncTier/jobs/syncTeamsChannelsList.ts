import { Op } from 'sequelize';

import { AuthProviderType } from 'server/src/auth/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import { TeamsConversationReferenceEntity } from 'server/src/entity/teams_conversation_reference/TeamsConversationReferenceEntity.ts';
import type { Logger } from 'server/src/logging/Logger.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import type { EmptyJsonObject } from 'common/types/index.ts';
import { teamsCredentialsConfigured } from 'server/src/teams/config.ts';
import {
  delegatedTokenForTeamsOrg,
  listStandardChannels,
} from 'server/src/teams/graph.ts';

export default new AsyncTierJobDefinition(
  'syncTeamsChannelsList',
  syncTeamsChannelsList,
).schedule({
  tier: 'staging',
  name: 'daily',
  cron: '0 10 * * *',
  data: {},
});

async function syncTeamsChannelsList(_: EmptyJsonObject, logger: Logger) {
  if (!teamsCredentialsConfigured()) {
    logger.info('Skipping Teams channel sync; JobNav credentials are not set');
    return;
  }
  const orgs = await OrgEntity.findAll({
    where: {
      externalProvider: AuthProviderType.TEAMS,
      state: 'active',
    },
  });
  for (const org of orgs) {
    try {
      const accessToken = await delegatedTokenForTeamsOrg(org);
      if (!accessToken) {
        continue;
      }
      const channels = await listStandardChannels(accessToken);
      const installed = await TeamsConversationReferenceEntity.findAll({
        where: { scope: 'team', teamID: { [Op.ne]: null } },
      });
      const installedTeams = new Set(
        installed.map((reference) => reference.teamID).filter(Boolean),
      );
      for (const channel of channels) {
        await TeamsChannelEntity.upsert({
          orgID: org.id,
          teamID: channel.teamID,
          channelID: channel.channelID,
          name: channel.name,
          membershipType: channel.membershipType,
          added: installedTeams.has(channel.teamID),
        });
      }
    } catch (error) {
      logger.exceptionLogger('Teams channel sync failed for an org', {
        orgID: org.id,
      })(error);
    }
  }
}
