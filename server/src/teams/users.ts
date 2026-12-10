import { QueryTypes } from 'sequelize';
import { AuthProviderType, Viewer } from 'server/src/auth/index.ts';
import type { UUID } from 'common/types/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { OrgMembersEntity } from 'server/src/entity/org_members/OrgMembersEntity.ts';
import { UserEntity } from 'server/src/entity/user/UserEntity.ts';
import { UserMutator } from 'server/src/entity/user/UserMutator.ts';
import { TeamsUserLinkEntity } from 'server/src/entity/teams_user_link/TeamsUserLinkEntity.ts';
import { getSequelize } from 'server/src/entity/sequelize.ts';
import { chooseTeamsUser } from 'server/src/teams/matching.ts';

export async function upsertTeamsUser({
  teamsOrgID,
  externalID,
  name,
  email,
}: {
  teamsOrgID: UUID;
  externalID: string;
  name: string;
  email: string | null;
}): Promise<UserEntity> {
  const mutator = new UserMutator(Viewer.createServiceViewer(), null);
  const user = await getSequelize().transaction(async (transaction) => {
    const [created] = await mutator.updateOrCreateExternalUserInSlackOrg(
      {
        name,
        screenName: null,
        email,
        profilePictureURL: null,
        externalID,
        externalProvider: AuthProviderType.TEAMS,
      },
      teamsOrgID,
      false,
      transaction,
    );
    return created;
  });
  if (!user) {
    throw new Error('Could not create the Teams user');
  }
  return user;
}

export async function linkPlatformUserToTeamsUser({
  sourceUserID,
  sourceOrgID,
  teamsUserID,
  teamsOrgID,
}: {
  sourceUserID: UUID;
  sourceOrgID: UUID;
  teamsUserID: UUID;
  teamsOrgID: UUID;
}): Promise<void> {
  await TeamsUserLinkEntity.upsert({
    sourceUserID,
    sourceOrgID,
    teamsUserID,
    teamsOrgID,
  });
}

async function findTeamsUsersByEmail(
  teamsOrgID: UUID,
  email: string,
): Promise<UserEntity[]> {
  return await getSequelize().query<UserEntity>(
    `
      SELECT users.* FROM users, org_members
      WHERE users.id = org_members."userID"
      AND org_members."orgID" = $1
      AND users."externalProvider" = $2
      AND lower(users."email") = lower($3)
      AND users."state" != 'deleted'
    `,
    {
      bind: [teamsOrgID, AuthProviderType.TEAMS, email],
      type: QueryTypes.SELECT,
      model: UserEntity,
    },
  );
}

export async function findTeamsUserForNotification(
  org: OrgEntity,
  target: UserEntity,
): Promise<UserEntity | null> {
  if (target.externalProvider === AuthProviderType.TEAMS) {
    return target;
  }
  const link = await org.loadTeamsLink();
  if (!link) {
    return null;
  }
  const userLink = await TeamsUserLinkEntity.findOne({
    where: { sourceUserID: target.id, sourceOrgID: org.id },
  });
  const linked = userLink
    ? await UserEntity.findByPk(userLink.teamsUserID)
    : null;
  if (linked) {
    return linked;
  }
  if (!target.email) {
    return null;
  }
  return chooseTeamsUser(
    null,
    await findTeamsUsersByEmail(link.teamsOrgID, target.email),
  );
}

export async function viewerForTeamsAuthor({
  aadObjectID,
  threadOrgID,
  sharerUserID,
  authorName,
}: {
  aadObjectID: string | undefined;
  threadOrgID: UUID;
  sharerUserID: UUID;
  authorName: string;
}): Promise<{ viewer: Viewer; namePrefix: string | null }> {
  const sharer = await UserEntity.findByPk(sharerUserID);
  const sharerOrg = await OrgEntity.findByPk(threadOrgID);
  if (!sharer || !sharerOrg) {
    throw new Error('Teams reply is missing its Cord sharer');
  }
  const fallback = {
    viewer: await Viewer.createLoggedInPlatformViewer({
      user: sharer,
      org: sharerOrg,
    }),
    namePrefix: authorName || 'Teams',
  };
  if (!aadObjectID) {
    return fallback;
  }
  const teamsUser = await UserEntity.findOne({
    where: {
      externalProvider: AuthProviderType.TEAMS,
      externalID: aadObjectID,
    },
  });
  if (!teamsUser) {
    return fallback;
  }
  const link = await TeamsUserLinkEntity.findOne({
    where: { teamsUserID: teamsUser.id, sourceOrgID: threadOrgID },
  });
  if (!link) {
    return { ...fallback, namePrefix: teamsUser.name || authorName || 'Teams' };
  }
  const source = await UserEntity.findByPk(link.sourceUserID);
  const membership = source
    ? await OrgMembersEntity.findOne({
        where: { userID: source.id, orgID: threadOrgID },
      })
    : null;
  if (!source?.platformApplicationID || !membership) {
    return { ...fallback, namePrefix: teamsUser.name || authorName || 'Teams' };
  }
  return {
    viewer: await Viewer.createLoggedInPlatformViewer({
      user: source,
      org: sharerOrg,
    }),
    namePrefix: null,
  };
}
