import * as cookie from 'cookie';
import type { NextFunction, Request, Response } from 'express';

import { Viewer } from 'server/src/auth/index.ts';
import { OrgMutator } from 'server/src/entity/org/OrgMutator.ts';
import {
  exchangeTeamsAuthCode,
  readTeamsOAuthState,
} from 'server/src/teams/oauth.ts';
import {
  fetchGraphMe,
  fetchGraphOrganization,
} from 'server/src/teams/graph.ts';
import {
  linkPlatformUserToTeamsUser,
  upsertTeamsUser,
} from 'server/src/teams/users.ts';

function finish(res: Response, referer: string, message: string) {
  let origin = 'null';
  try {
    origin = JSON.stringify(new URL(referer).origin);
  } catch {
    origin = 'null';
  }
  res
    .type('html')
    .send(
      `<!DOCTYPE html><meta charset="utf-8"><script>
        if (window.opener) {
          window.opener.postMessage({service:'teams', message:${JSON.stringify(
            message,
          )}}, ${origin});
        }
        window.close();
      </script><p>You can close this window.</p>`,
    )
    .end();
}

export default async function TeamsAuthRedirectHandler(
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const code = req.query.code;
  const stateToken = req.query.state;
  if (typeof code !== 'string' || typeof stateToken !== 'string') {
    res.status(400).send('Missing Teams OAuth code').end();
    return;
  }
  let state;
  try {
    state = readTeamsOAuthState(stateToken);
  } catch {
    res.status(400).send('Invalid Teams OAuth state').end();
    return;
  }
  const nonce = cookie.parseCookie(req.headers.cookie || '')['teams_nonce'];
  if (!nonce || nonce !== state.nonce) {
    finish(res, state.referer, 'oauth_flow_error');
    return;
  }
  try {
    const tokens = await exchangeTeamsAuthCode(code);
    const [me, organization] = await Promise.all([
      fetchGraphMe(tokens.accessToken),
      fetchGraphOrganization(tokens.accessToken),
    ]);
    const teamsOrg = await new OrgMutator(
      Viewer.createServiceViewer(),
    ).findOrCreateTeamsOrg({
      name: organization.displayName,
      domain: organization.domain,
      externalID: organization.id,
      externalAuthData: {
        tenant_id: organization.id,
        refresh_token: tokens.refreshToken,
      },
      state: 'active',
    });
    const teamsUser = await upsertTeamsUser({
      teamsOrgID: teamsOrg.id,
      externalID: me.id,
      name: me.displayName,
      email: me.email,
    });
    await linkPlatformUserToTeamsUser({
      sourceUserID: state.userID,
      sourceOrgID: state.orgID,
      teamsUserID: teamsUser.id,
      teamsOrgID: teamsOrg.id,
    });
    finish(res, state.referer, 'oauth_flow_complete');
  } catch {
    finish(res, state.referer, 'oauth_flow_error');
  }
}
