import type { TeamsAppCredentials } from 'server/src/teams/config.ts';
import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';

type CachedToken = { token: string; expiresAt: number };

const cache = new Map<string, CachedToken>();

async function clientCredentialsToken(
  creds: TeamsAppCredentials,
  tenant: string,
  scope: string,
): Promise<string> {
  const key = `${creds.appID}:${tenant}:${scope}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }
  const body = new URLSearchParams({
    client_id: creds.appID,
    client_secret: creds.clientSecret,
    grant_type: 'client_credentials',
    scope,
  });
  const response = await fetch(
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Teams token request failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
  const json = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) {
    throw new Error('Teams token response did not include an access token');
  }
  cache.set(key, {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  });
  return json.access_token;
}

export function graphAppToken(
  creds: TeamsAppCredentials,
  tenantID: string,
): Promise<string> {
  return clientCredentialsToken(
    creds,
    tenantID,
    'https://graph.microsoft.com/.default',
  );
}

export function botFrameworkToken(creds: TeamsAppCredentials): Promise<string> {
  return clientCredentialsToken(
    creds,
    'botframework.com',
    'https://api.botframework.com/.default',
  );
}

// Channel sync only needs the scopes that predate the directory listing, so a
// connection that has not yet granted User.ReadBasic.All keeps syncing channels.
const CHANNEL_SCOPES = TEAMS_DELEGATED_SCOPES.split(' ')
  .filter((scope) => scope !== 'User.ReadBasic.All')
  .join(' ');

export class TeamsTokenError extends Error {
  constructor(
    readonly status: number,
    readonly tokenError: string | null,
  ) {
    super(
      tokenError
        ? `Teams refresh failed (${status}: ${tokenError})`
        : `Teams refresh failed (${status})`,
    );
    this.name = 'TeamsTokenError';
  }
}

function readTokenError(text: string): string | null {
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    const tokenError = parsed.error;
    if (
      typeof tokenError !== 'string' ||
      !/^[A-Za-z0-9_.-]{1,80}$/.test(tokenError)
    ) {
      return null;
    }
    return tokenError;
  } catch {
    return null;
  }
}

export async function refreshDelegatedToken(
  creds: TeamsAppCredentials,
  refreshToken: string,
  scope: string = CHANNEL_SCOPES,
): Promise<{ accessToken: string; refreshToken: string; scope?: string }> {
  const body = new URLSearchParams({
    client_id: creds.appID,
    client_secret: creds.clientSecret,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    scope,
  });
  const response = await fetch(
    'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new TeamsTokenError(response.status, readTokenError(text));
  }
  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
  };
  if (!json.access_token) {
    throw new Error('Teams refresh response did not include an access token');
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token || refreshToken,
    scope: json.scope,
  };
}
