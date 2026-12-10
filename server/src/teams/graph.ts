import type { TeamsLinkedOrgEntity } from 'server/src/entity/teams_linked_org/TeamsLinkedOrgEntity.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { graphPathFromNextLink } from 'server/src/teams/graphPath.ts';
import { tokenErrorNeedsReconnect } from 'server/src/teams/reauth.ts';
import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';
import {
  refreshDelegatedToken,
  TeamsTokenError,
} from 'server/src/teams/tokens.ts';

export type TeamsGraphChannel = {
  teamID: string;
  channelID: string;
  name: string;
  membershipType: string;
};

type GraphList<T> = { value?: T[] };

export class TeamsGraphError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
    readonly graphErrorCode: string | null,
  ) {
    super(
      graphErrorCode
        ? `Graph ${path} failed (${status}: ${graphErrorCode})`
        : `Graph ${path} failed (${status})`,
    );
    this.name = 'TeamsGraphError';
  }
}

function readGraphErrorCode(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { error?: { code?: unknown } };
    const code = parsed.error?.code;
    if (typeof code !== 'string' || !/^[A-Za-z0-9_.-]{1,80}$/.test(code)) {
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

async function graphGet<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new TeamsGraphError(path, response.status, readGraphErrorCode(text));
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

export async function markLinkNeedsReauth(
  link: TeamsLinkedOrgEntity,
): Promise<void> {
  if (link.needsReauth) {
    return;
  }
  link.needsReauth = true;
  await link.save();
}

// Exchanges the refresh token stored on the platform org's own link row for an
// access token, and stores a rotated token back on that row. A full-scope
// refresh succeeding proves the grant still covers every current scope, so it
// also records the scopes and clears needsReauth.
export async function delegatedTokenForLink(
  link: TeamsLinkedOrgEntity,
  scope?: string,
): Promise<string | null> {
  const creds = teamsAppCredentials();
  if (!link.refreshToken || !creds) {
    return null;
  }
  let refreshed;
  try {
    refreshed = await refreshDelegatedToken(creds, link.refreshToken, scope);
  } catch (error) {
    if (
      error instanceof TeamsTokenError &&
      tokenErrorNeedsReconnect(error.tokenError)
    ) {
      await markLinkNeedsReauth(link);
    }
    throw error;
  }
  const fullScopeRefresh = scope === TEAMS_DELEGATED_SCOPES;
  if (refreshed.refreshToken !== link.refreshToken || fullScopeRefresh) {
    link.refreshToken = refreshed.refreshToken;
    if (fullScopeRefresh) {
      link.scopes = refreshed.scope || TEAMS_DELEGATED_SCOPES;
      link.needsReauth = false;
    }
    await link.save();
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

export type TeamsDirectoryUser = {
  id: string;
  displayName: string;
  mail: string | null;
  userPrincipalName: string | null;
};

type DirectoryPage = GraphList<{
  id?: string;
  displayName?: string;
  mail?: string | null;
  userPrincipalName?: string | null;
}> & { '@odata.nextLink'?: string };

// User.ReadBasic.All on /users. This is the tenant directory, not Teams,
// so a tenant with no Teams license can still list people.
export async function listDirectoryUsers(
  accessToken: string,
): Promise<TeamsDirectoryUser[]> {
  const users: TeamsDirectoryUser[] = [];
  let path: string | null =
    '/users?$select=id,displayName,mail,userPrincipalName&$top=999';
  while (path) {
    const page = await graphGet<DirectoryPage>(accessToken, path);
    for (const user of page.value ?? []) {
      if (!user.id) {
        continue;
      }
      users.push({
        id: user.id,
        displayName: user.displayName || user.userPrincipalName || 'Teams user',
        mail: user.mail || null,
        userPrincipalName: user.userPrincipalName || null,
      });
    }
    path = graphPathFromNextLink(page['@odata.nextLink']);
  }
  return users;
}
