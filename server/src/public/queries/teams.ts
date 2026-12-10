import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import type { Resolvers } from 'server/src/schema/resolverTypes.ts';
import { teamsCredentialsConfigured } from 'server/src/teams/config.ts';
import { teamsAuthNeedsReconnect } from 'server/src/teams/reauth.ts';

// `_externalOrgID` is consumed by the Apollo middleware, which switches the
// viewer to that org before these resolvers run. They always read the viewer's
// org.

export const teamsChannelsQueryResolver: Resolvers['Query']['teamsChannels'] =
  async (_parent, _args, context) => {
    const orgID = context.session.viewer.orgID;
    if (!orgID || !teamsCredentialsConfigured()) {
      return [];
    }
    const org = await context.loaders.orgLoader.loadOrg(orgID);
    const link = org ? await org.loadTeamsLink() : null;
    if (!link) {
      return [];
    }
    const channels = await TeamsChannelEntity.findAll({
      where: { sourceOrgID: orgID, membershipType: 'standard' },
    });
    return channels.map((channel) => ({
      teamID: channel.teamID,
      channelID: channel.channelID,
      name: channel.name,
      added: channel.added,
    }));
  };

export const teamsConnectionQueryResolver: Resolvers['Query']['teamsConnection'] =
  async (_parent, _args, context) => {
    if (!teamsCredentialsConfigured()) {
      return { available: false, connected: false, needsReconnect: false };
    }
    const orgID = context.session.viewer.orgID;
    if (!orgID) {
      return { available: true, connected: false, needsReconnect: false };
    }
    const org = await context.loaders.orgLoader.loadOrg(orgID);
    const link = org ? await org.loadTeamsLink() : null;
    if (!link) {
      return { available: true, connected: false, needsReconnect: false };
    }
    return {
      available: true,
      connected: true,
      needsReconnect: teamsAuthNeedsReconnect(link),
    };
  };
