import * as cookie from 'cookie';
import type { NextFunction, Request, Response } from 'express';
import { nanoid } from 'nanoid';

import { getSessionFromAuthHeader } from 'server/src/auth/session.ts';
import { assertViewerHasIdentity } from 'server/src/auth/index.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { signTeamsOAuthState, teamsAuthorizeURL } from 'server/src/teams/oauth.ts';

export default async function TeamsLinkingConfirmationHandler(
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (!teamsAppCredentials()) {
    res
      .status(503)
      .type('html')
      .send('<p>JobNav is not configured.</p>')
      .end();
    return;
  }
  const { authToken } = req.query;
  if (typeof authToken !== 'string' || !authToken) {
    res.status(400).send('Bad request: Missing authToken parameter').end();
    return;
  }
  let session;
  try {
    session = await getSessionFromAuthHeader(`Bearer ${authToken}`, null);
  } catch {
    res.status(400).send('Bad request: Invalid authToken').end();
    return;
  }
  const referer = req.headers.referer;
  if (!referer) {
    res.status(400).send('Bad request: Missing referer header').end();
    return;
  }
  const { userID, orgID } = assertViewerHasIdentity(session.viewer);
  const nonce =
    cookie.parseCookie(req.headers.cookie || '')['teams_nonce'] || nanoid();
  const state = signTeamsOAuthState({
    userID,
    orgID,
    platformApplicationID: session.viewer.platformApplicationID ?? null,
    nonce,
    referer,
    purpose: 'teams_link',
  });
  res.cookie('teams_nonce', nonce, {
    secure: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60,
  });
  res.redirect(teamsAuthorizeURL(state));
}
