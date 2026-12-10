import { assertViewerHasIdentity } from 'server/src/auth/index.ts';
import { sendErrors } from 'server/src/public/mutations/util/sendErrors.ts';
import { ApiCallerError } from 'server/src/public/routes/platform/util.ts';
import type { Resolvers } from 'server/src/schema/resolverTypes.ts';
import { disconnectTeams } from 'server/src/teams/link.ts';

// `_externalOrgID` is consumed by the Apollo middleware, which makes the
// viewer's org the group the user is disconnecting.
export const disconnectTeamsMutationResolver: Resolvers['Mutation']['disconnectTeams'] =
  sendErrors(async (_, __, context) => {
    const { orgID } = assertViewerHasIdentity(context.session.viewer);
    const disconnected = await disconnectTeams(orgID);
    if (!disconnected) {
      throw new ApiCallerError('teams_not_connected');
    }
    return { success: true, failureDetails: null };
  });
