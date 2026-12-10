import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';

// Microsoft often omits offline_access from the token response even when it
// returns a refresh token. The other delegated scopes are compared as granted.
const SCOPE_NOT_ECHOED = new Set(['offline_access']);

const GRAPH_REAUTH_CODES = new Set([
  'Authorization_RequestDenied',
  'InsufficientPrivileges',
  'ErrorAccessDenied',
  'AccessDenied',
]);

// The part of a teams_linked_orgs row that decides whether it has to reconnect.
type AuthData = {
  scopes?: string | null;
  needsReauth?: boolean;
} | null;

function scopeName(scope: string): string {
  const trimmed = scope.trim();
  const slash = trimmed.lastIndexOf('/');
  return slash === -1 ? trimmed : trimmed.slice(slash + 1);
}

export function missingDelegatedScopes(granted: string | null): string[] {
  const required = TEAMS_DELEGATED_SCOPES.split(' ');
  const have = new Set(
    (granted ?? '')
      .split(/\s+/)
      .map(scopeName)
      .filter((scope) => scope !== ''),
  );
  if (have.size === 0) {
    return required;
  }
  return required.filter(
    (scope) => !SCOPE_NOT_ECHOED.has(scope) && !have.has(scopeName(scope)),
  );
}

// A linked org with no stored scopes (connections made before scopes were
// recorded) needs reconnect, as does one whose grant is short of the current
// delegated list or that a Graph call marked needsReauth.
export function teamsAuthNeedsReconnect(data: AuthData): boolean {
  if (data?.needsReauth === true) {
    return true;
  }
  return missingDelegatedScopes(data?.scopes ?? null).length > 0;
}

export function tokenErrorNeedsReconnect(tokenError: string | null): boolean {
  return (
    tokenError === 'invalid_grant' ||
    tokenError === 'interaction_required' ||
    tokenError === 'consent_required'
  );
}

export function graphStatusNeedsReconnect(
  status: number,
  graphErrorCode: string | null,
): boolean {
  if (status === 401) {
    return true;
  }
  if (status !== 403 || !graphErrorCode) {
    return false;
  }
  return (
    GRAPH_REAUTH_CODES.has(graphErrorCode) ||
    /insufficient|consent|privileg/i.test(graphErrorCode)
  );
}
