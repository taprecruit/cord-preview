import {
  messageContentFromTeamsText,
  plainTextFromMessageContent,
  plainTextFromTeamsActivity,
} from 'server/src/teams/message.ts';

test('teams text becomes Cord paragraphs and back', () => {
  const content = messageContentFromTeamsText('first line\nsecond line');
  expect(content).toHaveLength(2);
  expect(plainTextFromMessageContent(content)).toBe('first line\nsecond line');
});

test('mentions keep their name', () => {
  expect(plainTextFromTeamsActivity('Hi <at>Alice</at> there')).toBe(
    'Hi @Alice there',
  );
});

test('the bot mention is dropped but other mentions stay', () => {
  const entities = [
    {
      type: 'mention',
      text: '<at>JobNav</at>',
      mentioned: { id: '28:app-id' },
    },
    { type: 'mention', text: '<at>Alice</at>', mentioned: { id: '29:alice' } },
  ];
  expect(
    plainTextFromTeamsActivity(
      '<at>JobNav</at> ask <at>Alice</at>',
      entities,
      'app-id',
    ),
  ).toBe('ask @Alice');
});

test('paragraphs and line breaks stay line breaks', () => {
  expect(plainTextFromTeamsActivity('<p>one</p><p>two<br>three</p>')).toBe(
    'one\ntwo\nthree',
  );
});

test('entities are decoded after markup is removed', () => {
  expect(
    plainTextFromTeamsActivity('a &amp; b &lt;b&gt; &#39;quoted&#39; &nbsp;x'),
  ).toBe("a & b <b> 'quoted'  x");
});

test('empty text still produces a paragraph', () => {
  expect(messageContentFromTeamsText('')).toHaveLength(1);
});
