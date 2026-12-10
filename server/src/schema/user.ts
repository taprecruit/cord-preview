import { AuthProviderType } from 'server/src/auth/index.ts';
import type { UUID } from 'common/types/index.ts';
import {
  detailsForDisplay,
  loadLinkedSlackUserOrgScoped,
} from 'server/src/entity/user/util.ts';
import type { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import type { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { deprecatedFunction } from 'server/src/logging/deprecate.ts';
import type { RequestContext } from 'server/src/RequestContext.ts';
import type { Resolvers } from 'server/src/schema/resolverTypes.ts';
import { chooseTeamsUser } from 'server/src/teams/matching.ts';
import { findSlackUserEmailMatch } from 'server/src/util/findSlackUserEmailMatch.ts';

// The explicit teams_user_links row, not an email match. Email matches stay
// in the mention list so a synced directory user is not hidden behind the
// platform profile.
async function linkedTeamsUserID(
  user: UserEntity,
  org: OrgEntity,
  context: RequestContext,
): Promise<UUID | null> {
  if (org.externalProvider !== 'platform') {
    return null;
  }
  const teamsOrgID =
    await context.loaders.linkedOrgsLoader.getConnectedTeamsOrgID(org.id);
  if (!teamsOrgID) {
    return null;
  }
  return await context.loaders.linkedOrgsLoader.getTeamsLinkedUserID(
    user.id,
    org.id,
  );
}

async function teamsUserForNotificationMatch(
  user: UserEntity,
  org: OrgEntity,
  context: RequestContext,
): Promise<UUID | null> {
  const linked = await linkedTeamsUserID(user, org, context);
  if (linked) {
    return linked;
  }
  if (org.externalProvider !== 'platform' || !user.email) {
    return null;
  }
  const teamsOrgID =
    await context.loaders.linkedOrgsLoader.getConnectedTeamsOrgID(org.id);
  if (!teamsOrgID) {
    return null;
  }
  const matches = await context.loaders.userLoader.loadUserForEmailInOrg(
    user.email,
    teamsOrgID,
  );
  return chooseTeamsUser(null, matches)?.id ?? null;
}

// use Required so that userWithOrgDetailsResolver can reuse field
// resolvers
export const userResolver: Required<Resolvers['User']> = {
  id: (user) => user.id,
  externalID: (user) => user.externalID,
  metadata: (user) => user.metadata,
  // In the case of platform users, names will come from the latest of a slack
  // linking, user updated name or platform api updated name
  displayName: async (user, _, context) =>
    (await detailsForDisplay(user, context)).displayName,
  fullName: async (user, _, context) =>
    (await detailsForDisplay(user, context)).fullName,
  name: (user) => user.name,
  shortName: (user) => user.screenName,
  // Like name, profilePictureURL will be the latest of a slack linking, user-
  // uploaded picture, or api update
  profilePictureURL: async (user, _, context) =>
    (await detailsForDisplay(user, context)).profilePictureURL,
  userType: deprecatedFunction(
    async (user) => user.userType,
    'graphql: user.userType',
  ),
};

export const userWithOrgDetailsResolver: Resolvers['UserWithOrgDetails'] = {
  // Shared fields with User
  id: ({ user }, args, context) => userResolver.id(user, args, context),
  metadata: ({ user }, args, context) =>
    userResolver.metadata(user, args, context),
  externalID: ({ user }, args, context) =>
    userResolver.externalID(user, args, context),
  displayName: ({ user }, args, context) =>
    userResolver.displayName(user, args, context),
  fullName: ({ user }, args, context) =>
    userResolver.fullName(user, args, context),
  name: ({ user }, args, context) => userResolver.name(user, args, context),
  shortName: ({ user }, args, context) =>
    userResolver.shortName(user, args, context),
  profilePictureURL: ({ user }, args, context) =>
    userResolver.profilePictureURL(user, args, context),
  userType: ({ user }, args, context) =>
    userResolver.userType(user, args, context),

  // This is org-scoped and only used for email-matching at the moment
  linkedUserID: async ({ user, org }, _, context) => {
    if (org.externalProvider !== 'platform') {
      // only users from platform orgs can have a linked (Slack) user
      return null;
    }

    return (
      await context.loaders.linkedUsersLoader.loadLinkedUserFromSourceOrgScoped(
        user.id,
        org.id,
      )
    )?.linkedUserID;
  },
  // Org-scoped because this is used in relation to notifications
  canBeNotifiedOnSlack: async ({ user, org }, _, context) =>
    !!(await loadLinkedSlackUserOrgScoped(user, context, org.id)),
  canBeNotifiedOnTeams: async ({ user, org }, _, context) => {
    if (user.externalProvider === AuthProviderType.TEAMS) {
      return true;
    }
    return (await teamsUserForNotificationMatch(user, org, context)) !== null;
  },
  slackUserWithMatchingEmail: async ({ user, org }, _, context) =>
    (await findSlackUserEmailMatch(context, org, user))?.id,
  teamsUserWithMatchingEmail: async ({ user, org }, _, context) =>
    await linkedTeamsUserID(user, org, context),
};
