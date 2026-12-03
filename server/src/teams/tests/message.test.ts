import {
  messageContentFromTeamsText,
  plainTextFromMessageContent,
  plainTextFromTeamsActivity,
} from 'server/src/teams/message.ts';

test('teams text becomes a Cord paragraph and back', () => {
  const content = messageContentFromTeamsText('hello from Teams');
  expect(plainTextFromMessageContent(content)).toBe('hello from Teams');
});

test('teams activity text drops mention markup', () => {
  expect(
    plainTextFromTeamsActivity('Hi <at>JobNav</at> there'),
  ).toBe('Hi  there');
});
