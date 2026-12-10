import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';
import {
  graphStatusNeedsReconnect,
  missingDelegatedScopes,
  teamsAuthNeedsReconnect,
  tokenErrorNeedsReconnect,
} from 'server/src/teams/reauth.ts';

test('a grant of the current delegated scopes does not need reconnect', () => {
  expect(teamsAuthNeedsReconnect({ scopes: TEAMS_DELEGATED_SCOPES })).toBe(
    false,
  );
});

test('Microsoft omitting offline_access still covers the grant', () => {
  const granted = TEAMS_DELEGATED_SCOPES.split(' ')
    .filter((scope) => scope !== 'offline_access')
    .join(' ');
  expect(missingDelegatedScopes(granted)).toEqual([]);
});

test('a connection with no stored scopes needs reconnect', () => {
  expect(teamsAuthNeedsReconnect(null)).toBe(true);
  expect(teamsAuthNeedsReconnect({})).toBe(true);
});

test('a grant missing User.ReadBasic.All needs reconnect', () => {
  const granted = TEAMS_DELEGATED_SCOPES.split(' ')
    .filter((scope) => scope !== 'User.ReadBasic.All')
    .join(' ');
  expect(missingDelegatedScopes(granted)).toEqual(['User.ReadBasic.All']);
});

test('needsReauth stays set when the stored scopes already match', () => {
  expect(
    teamsAuthNeedsReconnect({
      scopes: TEAMS_DELEGATED_SCOPES,
      needsReauth: true,
    }),
  ).toBe(true);
});

test('token and graph failures that mean a missing scope', () => {
  expect(tokenErrorNeedsReconnect('invalid_grant')).toBe(true);
  expect(tokenErrorNeedsReconnect('consent_required')).toBe(true);
  expect(tokenErrorNeedsReconnect('interaction_required')).toBe(true);
  expect(tokenErrorNeedsReconnect('invalid_client')).toBe(false);
  expect(graphStatusNeedsReconnect(401, null)).toBe(true);
  expect(graphStatusNeedsReconnect(403, 'Authorization_RequestDenied')).toBe(
    true,
  );
  expect(graphStatusNeedsReconnect(403, 'Forbidden')).toBe(false);
});
