import { sign, verify } from 'jsonwebtoken';

import { API_ORIGIN } from 'common/const/Urls.ts';
import env from 'server/src/config/Env.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';
import type { TeamsOAuthState } from 'server/src/teams/types.ts';

export function teamsRedirectURI(): string {
  return `${API_ORIGIN}/auth/teams/redirect`;
}

export function signTeamsOAuthState(state: TeamsOAuthState): string {
  return sign(state, env.OAUTH_STATE_SIGNING_SECRET, { expiresIn: '1h' });
}

export function readTeamsOAuthState(token: string): TeamsOAuthState {
  const decoded = verify(token, env.OAUTH_STATE_SIGNING_SECRET);
  if (!decoded || typeof decoded === 'string') {
    throw new Error('Invalid Teams OAuth state');
  }
  const state = decoded as TeamsOAuthState;
  if (
    state.purpose !== 'teams_link' ||
    !state.userID ||
    !state.orgID ||
    !state.nonce ||
    !state.referer
  ) {
    throw new Error('Invalid Teams OAuth state');
  }
  return state;
}

export function teamsAuthorizeURL(state: string): string {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Comments is not configured');
  }
  const params = new URLSearchParams({
    client_id: creds.appID,
    response_type: 'code',
    redirect_uri: teamsRedirectURI(),
    response_mode: 'query',
    scope: TEAMS_DELEGATED_SCOPES,
    state,
    prompt: 'consent',
  });
  return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
}

export async function exchangeTeamsAuthCode(code: string): Promise<{
  accessToken: string;
  refreshToken: string;
  scope: string;
}> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Comments is not configured');
  }
  const body = new URLSearchParams({
    client_id: creds.appID,
    client_secret: creds.clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: teamsRedirectURI(),
    scope: TEAMS_DELEGATED_SCOPES,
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
    throw new Error(
      `Teams code exchange failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
  };
  if (!json.access_token || !json.refresh_token) {
    throw new Error('Teams code exchange did not return tokens');
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    scope: json.scope || TEAMS_DELEGATED_SCOPES,
  };
}
