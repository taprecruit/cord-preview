import { graphPathFromNextLink } from 'server/src/teams/graphPath.ts';

test('keeps a Graph nextLink on graph.microsoft.com', () => {
  expect(
    graphPathFromNextLink(
      'https://graph.microsoft.com/v1.0/users?$skiptoken=abc&$select=id',
    ),
  ).toBe('/users?$skiptoken=abc&$select=id');
});

test('drops a nextLink that is not Graph', () => {
  expect(graphPathFromNextLink('https://evil.example/users')).toBeNull();
  expect(graphPathFromNextLink(undefined)).toBeNull();
});
