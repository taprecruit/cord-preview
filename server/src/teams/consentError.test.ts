import {
  teamsConsentFailurePage,
  teamsConsentReason,
} from 'server/src/teams/consentError.ts';

test('cancel subcode is a cancelled connection', () => {
  expect(teamsConsentReason('access_denied', 'cancel').message).toBe(
    'oauth_flow_cancelled',
  );
  const html = teamsConsentFailurePage({
    error: 'access_denied',
    errorSubcode: 'cancel',
    errorDescription: 'AADSTS65004: User declined <consent>',
    referer: 'https://app.example.com/jobs?q=1',
  });
  expect(html).toContain('JobNav Comments was not connected.');
  expect(html).toContain('You cancelled connecting JobNav Comments.');
  expect(html).toContain('AADSTS65004: User declined &lt;consent&gt;');
  expect(html).not.toContain('<consent>');
  expect(html).toContain('oauth_flow_cancelled');
  expect(html).toContain('href="https://app.example.com/jobs?q=1"');
  expect(html).toContain('window.close()');
  expect(html).toContain('You can close this window.');
});

test('consent errors ask for admin approval', () => {
  for (const error of [
    'consent_required',
    'interaction_required',
    'access_denied',
  ]) {
    const html = teamsConsentFailurePage({
      error,
      errorSubcode: null,
      errorDescription: null,
      referer: null,
    });
    expect(html).toContain(
      'An admin needs to approve JobNav Comments before it can be connected.',
    );
    expect(html).toContain('oauth_flow_error');
    expect(html).not.toContain('Return to the app');
  }
});

test('a non-http referer is not linked', () => {
  const html = teamsConsentFailurePage({
    error: 'server_error',
    errorSubcode: null,
    errorDescription: 'try again',
    referer: 'javascript:alert(1)',
  });
  expect(html).toContain('Microsoft did not grant consent.');
  expect(html).toContain('try again');
  expect(html).not.toContain('javascript:');
  expect(html).not.toContain('Return to the app');
});
