import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import type { Resolvers } from 'server/src/schema/resolverTypes.ts';

export const teamsChannelsQueryResolver: Resolvers['Query']['teamsChannels'] =
  async (_parent, _args, context) => {
    const orgID = context.session.viewer.orgID;
    if (!orgID) {
      return [];
    }
    const org = await context.loaders.orgLoader.loadOrg(orgID);
    const teamsOrg = org ? await org.loadLinkedTeamsOrg() : null;
    if (!teamsOrg) {
      return [];
    }
    const channels = await TeamsChannelEntity.findAll({
      where: { orgID: teamsOrg.id, membershipType: 'standard' },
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
    const orgID = context.session.viewer.orgID;
    if (!orgID) {
      return { connected: false };
    }
    const org = await context.loaders.orgLoader.loadOrg(orgID);
    const teamsOrg = org ? await org.loadLinkedTeamsOrg() : null;
    return { connected: !!teamsOrg };
  };
