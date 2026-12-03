import type { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { refreshDelegatedToken } from 'server/src/teams/tokens.ts';

export type TeamsGraphChannel = {
  teamID: string;
  channelID: string;
  name: string;
  membershipType: string;
};

type GraphList<T> = { value?: T[] };

async function graphGet<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Graph ${path} failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
  return (await response.json()) as T;
}

export async function fetchGraphMe(accessToken: string): Promise<{
  id: string;
  displayName: string;
  email: string | null;
}> {
  const me = await graphGet<{
    id?: string;
    displayName?: string;
    mail?: string | null;
    userPrincipalName?: string | null;
  }>(accessToken, '/me');
  if (!me.id) {
    throw new Error('Graph /me did not return an id');
  }
  return {
    id: me.id,
    displayName: me.displayName || me.userPrincipalName || 'Teams user',
    email: me.mail || me.userPrincipalName || null,
  };
}

export async function fetchGraphOrganization(accessToken: string): Promise<{
  id: string;
  displayName: string;
  domain: string;
}> {
  const result = await graphGet<
    GraphList<{
      id?: string;
      displayName?: string;
      verifiedDomains?: Array<{ name?: string; isDefault?: boolean }>;
    }>
  >(accessToken, '/organization');
  const org = result.value?.[0];
  if (!org?.id) {
    throw new Error('Graph /organization did not return a tenant');
  }
  const domain =
    org.verifiedDomains?.find((item) => item.isDefault)?.name ||
    org.verifiedDomains?.[0]?.name ||
    'teams.microsoft.com';
  return {
    id: org.id,
    displayName: org.displayName || domain,
    domain,
  };
}

export async function delegatedTokenForTeamsOrg(
  org: OrgEntity,
): Promise<string | null> {
  const auth = await org.getTeamsAuthData();
  const creds = teamsAppCredentials();
  if (!auth || !creds) {
    return null;
  }
  const refreshed = await refreshDelegatedToken(creds, auth.refreshToken);
  if (refreshed.refreshToken !== auth.refreshToken) {
    org.externalAuthData = {
      tenant_id: auth.tenantID,
      refresh_token: refreshed.refreshToken,
    };
    await org.save();
  }
  return refreshed.accessToken;
}

// Channel.ReadBasic.All is a delegated scope on the connecting user. It is
// not ChannelMessage.Read.All and it is not the RSC permission. RSC install
// is recorded separately from the bot conversation update.
export async function listStandardChannels(
  accessToken: string,
): Promise<TeamsGraphChannel[]> {
  const teams = await graphGet<GraphList<{ id?: string }>>(
    accessToken,
    '/me/joinedTeams',
  );
  const channels: TeamsGraphChannel[] = [];
  for (const team of teams.value ?? []) {
    if (!team.id) {
      continue;
    }
    const result = await graphGet<
      GraphList<{
        id?: string;
        displayName?: string;
        membershipType?: string;
      }>
    >(accessToken, `/teams/${team.id}/channels`);
    for (const channel of result.value ?? []) {
      if (!channel.id || channel.membershipType !== 'standard') {
        continue;
      }
      channels.push({
        teamID: team.id,
        channelID: channel.id,
        name: channel.displayName || channel.id,
        membershipType: 'standard',
      });
    }
  }
  return channels;
}
