import env from 'server/src/config/Env.ts';

export type TeamsAppCredentials = {
  // The Entra application (client) id. It is also the bot id, the JWT audience
  // and the OAuth client_id; there is no separate client id variable.
  appID: string;
  clientSecret: string;
};

function credentialProblem(
  value: string | undefined,
): 'missing' | 'unresolved-placeholder' | null {
  if (value === undefined) {
    return 'missing';
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return 'missing';
  }
  // A value that still contains !!SECRET! was not substituted. A missing
  // JSON field becomes an empty string instead, which is reported as missing.
  if (trimmed.includes('!!SECRET!')) {
    return 'unresolved-placeholder';
  }
  return null;
}

function present(value: string | undefined): string | null {
  if (credentialProblem(value)) {
    return null;
  }
  return value!.trim();
}

export type TeamsCredentialGap = {
  // Env var names only. Never the values.
  missing: string[];
};

// Each deployment's config sets these. cord-test's config/staging and
// production's config/prod carry their own Entra app. The process does
// not choose between them.
const TEAMS_CREDENTIAL_FIELDS: Array<[string, () => string | undefined]> = [
  ['TEAMS_APP_ID', () => env.TEAMS_APP_ID],
  ['TEAMS_APP_CLIENT_SECRET', () => env.TEAMS_APP_CLIENT_SECRET],
];

export function teamsCredentialGaps(): TeamsCredentialGap {
  const missing = TEAMS_CREDENTIAL_FIELDS.flatMap(([name, read]) => {
    const problem = credentialProblem(read());
    if (!problem) {
      return [];
    }
    return [
      problem === 'unresolved-placeholder'
        ? `${name} (unresolved placeholder)`
        : name,
    ];
  });
  return { missing };
}

// App id and secret each come only from env. A missing one
// means Teams is not configured; the server still boots.
export function teamsEnvAppID(): string | null {
  return present(env.TEAMS_APP_ID);
}

export function teamsAppCredentials(): TeamsAppCredentials | null {
  const appID = teamsEnvAppID();
  const clientSecret = present(env.TEAMS_APP_CLIENT_SECRET);
  if (!appID || !clientSecret) {
    return null;
  }
  return { appID, clientSecret };
}

export function teamsCredentialsConfigured(): boolean {
  return teamsAppCredentials() !== null;
}
