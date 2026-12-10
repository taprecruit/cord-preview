import { chooseTeamsUser } from 'server/src/teams/matching.ts';

test('an explicit link wins over email matches', () => {
  expect(chooseTeamsUser('linked', ['a', 'b'])).toBe('linked');
});

test('a single email match is used', () => {
  expect(chooseTeamsUser(null, ['a'])).toBe('a');
});

test('an ambiguous or missing email match is not used', () => {
  expect(chooseTeamsUser(null, ['a', 'b'])).toBeNull();
  expect(chooseTeamsUser(undefined, [])).toBeNull();
});
