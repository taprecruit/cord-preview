import { Op } from 'sequelize';

import type { UUID } from 'common/types/index.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import type { Logger } from 'server/src/logging/Logger.ts';
import {
  teamsAppCredentials,
  teamsCredentialsConfigured,
} from 'server/src/teams/config.ts';
import { syncTeamsDirectory } from 'server/src/teams/directory.ts';
import {
  markLinkNeedsReauth,
  TeamsGraphError,
} from 'server/src/teams/graph.ts';
import { graphStatusNeedsReconnect } from 'server/src/teams/reauth.ts';

// `orgID` is the tenant's Teams org. null syncs every tenant that is linked.
export type SyncTeamsDirectoryUsersData = { orgID: UUID | null };

const syncTeamsDirectoryUsersJob = new AsyncTierJobDefinition(
  'syncTeamsDirectoryUsers',
  syncTeamsDirectoryUsers,
);
if (teamsAppCredentials()) {
  syncTeamsDirectoryUsersJob.schedule({
    tier: 'all',
    name: 'daily',
    cron: '30 10 * * *',
    data: { orgID: null },
  });
}
export default syncTeamsDirectoryUsersJob;

// The directory belongs to the tenant, so it is listed once per tenant using
// the grant of any platform org connected to it. The most recently connected
// grant goes first, then older ones if that one is rejected.
async function syncTeamsDirectoryUsers(
  data: SyncTeamsDirectoryUsersData,
  logger: Logger,
) {
  if (!teamsCredentialsConfigured()) {
    logger.info(
      'Skipping Teams directory sync; JobNav credentials are not set',
    );
    return;
  }
  const links = await TeamsLinkedOrgEntity.findAll({
    where: {
      refreshToken: { [Op.ne]: null },
      needsReauth: false,
      ...(data.orgID ? { teamsOrgID: data.orgID } : {}),
    },
    order: [['connectedAt', 'DESC']],
  });
  const linksByTenant = new Map<UUID, TeamsLinkedOrgEntity[]>();
  for (const link of links) {
    const tenantLinks = linksByTenant.get(link.teamsOrgID) ?? [];
    tenantLinks.push(link);
    linksByTenant.set(link.teamsOrgID, tenantLinks);
  }
  for (const [teamsOrgID, tenantLinks] of linksByTenant) {
    for (const link of tenantLinks) {
      if (await trySyncWithLink(link, logger)) {
        break;
      }
    }
    logger.info('Finished Teams directory sync for a tenant', { teamsOrgID });
  }
}

async function trySyncWithLink(
  link: TeamsLinkedOrgEntity,
  logger: Logger,
): Promise<boolean> {
  try {
    return (await syncTeamsDirectory(link, logger)) !== null;
  } catch (error) {
    if (
      error instanceof TeamsGraphError &&
      graphStatusNeedsReconnect(error.status, error.graphErrorCode)
    ) {
      await markLinkNeedsReauth(link);
    }
    if (error instanceof TeamsGraphError) {
      logger.warn('Teams directory sync failed', {
        sourceOrgID: link.sourceOrgID,
        graphPath: error.path,
        graphStatus: error.status,
        graphErrorCode: error.graphErrorCode,
      });
      return false;
    }
    logger.warn('Teams directory sync failed', {
      sourceOrgID: link.sourceOrgID,
      failure: error instanceof Error ? error.name : 'error',
    });
    return false;
  }
}
