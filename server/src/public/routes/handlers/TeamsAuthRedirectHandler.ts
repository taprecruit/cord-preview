import * as cookie from 'cookie';
import type { NextFunction, Request, Response } from 'express';

import { Viewer } from 'server/src/auth/index.ts';
import { OrgMutator } from 'server/src/entity/org/OrgMutator.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import submitAsync from 'server/src/asyncTier/submitAsync.ts';
import {
  firstQueryString,
  teamsConsentFailurePage,
  teamsPopupPage,
} from 'server/src/teams/consentError.ts';
import type { TeamsPopupMessage } from 'server/src/teams/consentError.ts';
import { canLinkToTenant, saveTeamsLink } from 'server/src/teams/link.ts';
import {
  exchangeTeamsAuthCode,
  readTeamsOAuthState,
} from 'server/src/teams/oauth.ts';
import { TEAMS_DELEGATED_SCOPES } from 'server/src/teams/scopes.ts';
import {
  fetchGraphMe,
  fetchGraphOrganization,
  TeamsGraphError,
} from 'server/src/teams/graph.ts';
import {
  linkPlatformUserToTeamsUser,
  upsertTeamsUser,
} from 'server/src/teams/users.ts';

function finish(
  res: Response,
  referer: string,
  message: TeamsPopupMessage,
  paragraphs?: string[],
) {
  res.type('html').send(teamsPopupPage({ message, referer, paragraphs })).end();
}

export default async function TeamsAuthRedirectHandler(
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const code = firstQueryString(req.query.code);
  const error = firstQueryString(req.query.error);
  const stateToken = firstQueryString(req.query.state);
  if (error) {
    const errorSubcode = firstQueryString(req.query.error_subcode);
    const errorDescription = firstQueryString(req.query.error_description);
    anonymousLogger().warn('Teams consent was not granted', {
      error,
      ...(errorSubcode ? { errorSubcode } : {}),
    });
    let referer: string | null = null;
    if (stateToken) {
      try {
        referer = readTeamsOAuthState(stateToken).referer;
      } catch {
        referer = null;
      }
    }
    res
      .status(200)
      .type('html')
      .send(
        teamsConsentFailurePage({
          error,
          errorSubcode,
          errorDescription,
          referer,
        }),
      )
      .end();
    return;
  }
  if (!code || !stateToken) {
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
    if (!(await canLinkToTenant(state.orgID, organization.id))) {
      finish(res, state.referer, 'oauth_flow_error', [
        'This group is already connected to a different Microsoft tenant.',
        'Disconnect Teams in settings before connecting another tenant.',
      ]);
      return;
    }
    const teamsOrg = await new OrgMutator(
      Viewer.createServiceViewer(),
    ).findOrCreateTeamsOrg({
      name: organization.displayName,
      domain: organization.domain,
      externalID: organization.id,
      state: 'active',
    });
    await saveTeamsLink({
      sourceOrgID: state.orgID,
      teamsOrgID: teamsOrg.id,
      connectedByUserID: state.userID,
      refreshToken: tokens.refreshToken,
      scopes: tokens.scope || TEAMS_DELEGATED_SCOPES,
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
    try {
      await submitAsync('syncTeamsDirectoryUsers', { orgID: teamsOrg.id });
    } catch {
      anonymousLogger().warn('Teams directory sync was not queued', {
        failure: 'queue',
      });
    }
    finish(res, state.referer, 'oauth_flow_complete');
  } catch (linkError) {
    if (linkError instanceof TeamsGraphError) {
      anonymousLogger().warn('Teams linking failed', {
        graphPath: linkError.path,
        graphStatus: linkError.status,
        graphErrorCode: linkError.graphErrorCode,
      });
    } else {
      anonymousLogger().warn('Teams linking failed', { failure: 'not_graph' });
    }
    finish(res, state.referer, 'oauth_flow_error');
  }
}
