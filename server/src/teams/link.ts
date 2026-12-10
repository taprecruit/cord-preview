import type { UUID } from 'common/types/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { getSequelize } from 'server/src/entity/sequelize.ts';
import { TeamsChannelEntity } from 'server/src/entity/teams_channel/TeamsChannelEntity.ts';
import { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import { TeamsMessageEntity } from 'server/src/entity/teams_message/TeamsMessageEntity.ts';
import { TeamsMirroredThreadEntity } from 'server/src/entity/teams_mirrored_thread/TeamsMirroredThreadEntity.ts';
import { TeamsUserLinkEntity } from 'server/src/entity/teams_user_link/TeamsUserLinkEntity.ts';

// A platform org may be connected to exactly one Microsoft tenant at a time.
// Reconnecting the same tenant (for example to approve new scopes) is always
// fine; switching to a different tenant needs a disconnect first, so one
// member cannot silently repoint the whole group.
export async function canLinkToTenant(
  sourceOrgID: UUID,
  tenantExternalID: string,
): Promise<boolean> {
  const existing = await TeamsLinkedOrgEntity.findByPk(sourceOrgID);
  if (!existing) {
    return true;
  }
  const currentTenant = await OrgEntity.findByPk(existing.teamsOrgID);
  return !currentTenant || currentTenant.externalID === tenantExternalID;
}

// Stores the connection and the delegated grant on the platform org's own
// link row. Nothing about the grant is written to the shared tenant org.
export async function saveTeamsLink({
  sourceOrgID,
  teamsOrgID,
  connectedByUserID,
  refreshToken,
  scopes,
}: {
  sourceOrgID: UUID;
  teamsOrgID: UUID;
  connectedByUserID: UUID;
  refreshToken: string;
  scopes: string;
}): Promise<void> {
  await TeamsLinkedOrgEntity.upsert({
    sourceOrgID,
    teamsOrgID,
    mergerUserID: connectedByUserID,
    refreshToken,
    scopes,
    needsReauth: false,
    connectedAt: new Date(),
  });
}

// Removes a platform org's Teams connection: its grant, its channel list, the
// links between its users and Teams people, and the threads it mirrored. The
// shared tenant record and its directory users stay, so another platform org
// connected to the same tenant is unaffected. When this was the tenant's last
// connection the tenant org is deactivated; reconnecting reactivates it.
//
// Returns false when the org had no Teams connection.
export async function disconnectTeams(sourceOrgID: UUID): Promise<boolean> {
  return await getSequelize().transaction(async (transaction) => {
    const link = await TeamsLinkedOrgEntity.findByPk(sourceOrgID, {
      transaction,
    });
    if (!link) {
      return false;
    }
    await TeamsMirroredThreadEntity.destroy({
      where: { threadOrgID: sourceOrgID },
      transaction,
    });
    await TeamsMessageEntity.destroy({
      where: { sharerOrgID: sourceOrgID },
      transaction,
    });
    await TeamsUserLinkEntity.destroy({ where: { sourceOrgID }, transaction });
    await TeamsChannelEntity.destroy({ where: { sourceOrgID }, transaction });
    await link.destroy({ transaction });

    const remaining = await TeamsLinkedOrgEntity.count({
      where: { teamsOrgID: link.teamsOrgID },
      transaction,
    });
    if (remaining === 0) {
      await OrgEntity.update(
        { state: 'inactive' },
        { where: { id: link.teamsOrgID }, transaction },
      );
    }
    return true;
  });
}
