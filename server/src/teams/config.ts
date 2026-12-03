import { TEAMS_DEV_APP_ID, TEAMS_PROD_APP_ID } from 'common/const/Ids.ts';
import env from 'server/src/config/Env.ts';

export type TeamsAppCredentials = {
  appID: string;
  clientID: string;
  clientSecret: string;
};

// Prod uses the prod Entra app. Every other tier uses the dev app so a
// tunnel pointed at a non-prod server talks to the sideloaded bot.
export function teamsAppCredentials(): TeamsAppCredentials | null {
  const prod = env.CORD_TIER === 'prod';
  const appID =
    (prod ? env.TEAMS_PROD_APP_ID : env.TEAMS_DEV_APP_ID) ||
    (prod ? TEAMS_PROD_APP_ID : TEAMS_DEV_APP_ID);
  const clientID =
    (prod ? env.TEAMS_PROD_APP_CLIENT_ID : env.TEAMS_DEV_APP_CLIENT_ID) ||
    appID;
  const clientSecret = prod
    ? env.TEAMS_PROD_APP_CLIENT_SECRET
    : env.TEAMS_DEV_APP_CLIENT_SECRET;
  if (!appID || !clientID || !clientSecret) {
    return null;
  }
  return { appID, clientID, clientSecret };
}

export function teamsCredentialsConfigured(): boolean {
  return teamsAppCredentials() !== null;
}
