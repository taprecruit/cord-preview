import type { Logger } from 'server/src/logging/Logger.ts';
import type { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';
import {
  delegatedTokenForLink,
  listDirectoryUsers,
} from 'server/src/teams/graph.ts';
import { upsertTeamsUser } from 'server/src/teams/users.ts';

const BATCH = 20;

// Lists the tenant's directory with the grant of one platform org's link and
// stores the people on the tenant's shared Teams org.
export async function syncTeamsDirectory(
  link: TeamsLinkedOrgEntity,
  logger: Logger,
): Promise<number | null> {
  const accessToken = await delegatedTokenForLink(link, TEAMS_DELEGATED_SCOPES);
  if (!accessToken) {
    logger.info('Skipping Teams directory sync; no delegated token', {
      sourceOrgID: link.sourceOrgID,
    });
    return null;
  }
  const users = await listDirectoryUsers(accessToken);
  for (let offset = 0; offset < users.length; offset += BATCH) {
    await Promise.all(
      users.slice(offset, offset + BATCH).map((user) =>
        upsertTeamsUser({
          teamsOrgID: link.teamsOrgID,
          externalID: user.id,
          name: user.displayName,
          email: user.mail || user.userPrincipalName,
        }),
      ),
    );
  }
  logger.info('Synced Teams directory users', {
    teamsOrgID: link.teamsOrgID,
    count: users.length,
  });
  return users.length;
}
