import { JwksClient } from 'jwks-rsa';
import { decode, verify } from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';

import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { teamsAppCredentials, teamsEnvAppID } from 'server/src/teams/config.ts';

const botFrameworkKeys = new JwksClient({
  jwksUri: 'https://login.botframework.com/v1/.well-known/keys',
  cache: true,
});

function audience(): string | null {
  return teamsEnvAppID();
}

// Allow for a little drift between our clock and Microsoft's when checking
// the token's expiry and not-before times.
const CLOCK_TOLERANCE_SECONDS = 300;

function normalizeServiceUrl(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

// The bot connector puts the service URL it will accept replies on into the
// token. An activity naming any other URL could not have come from it, and
// we would otherwise send our bot token to wherever the activity points.
function serviceUrlMatchesToken(
  claim: unknown,
  activityServiceUrl: unknown,
): boolean {
  if (activityServiceUrl === undefined || activityServiceUrl === null) {
    return true;
  }
  return (
    typeof claim === 'string' &&
    typeof activityServiceUrl === 'string' &&
    normalizeServiceUrl(claim) === normalizeServiceUrl(activityServiceUrl)
  );
}

async function verifyBearer(
  token: string,
  aud: string,
  activityServiceUrl: unknown,
): Promise<void> {
  const decoded = decode(token, { complete: true });
  if (!decoded || typeof decoded === 'string' || !decoded.header.kid) {
    throw new Error('Invalid Teams bot token');
  }
  const key = await botFrameworkKeys.getSigningKey(decoded.header.kid);
  const payload = verify(token, key.getPublicKey(), {
    audience: aud,
    issuer: 'https://api.botframework.com',
    algorithms: ['RS256'],
    clockTolerance: CLOCK_TOLERANCE_SECONDS,
  });
  const claim =
    typeof payload === 'string'
      ? undefined
      : (payload.serviceurl ?? payload.serviceUrl);
  if (!serviceUrlMatchesToken(claim, activityServiceUrl)) {
    throw new Error('Teams bot token does not match the activity service URL');
  }
}

export function verifyTeamsBotMiddleware() {
  return async function (req: Request, res: Response, next: NextFunction) {
    const header = req.header('authorization');
    const development = process.env.NODE_ENV === 'development';
    if (!header) {
      if (development) {
        anonymousLogger().warn(
          'Received Teams activity in development, skipping JWT check',
        );
        next();
        return;
      }
      if (!teamsAppCredentials()) {
        res.status(503).send('JobNav Comments is not configured').end();
        return;
      }
      res.status(401).send('Missing Authorization').end();
      return;
    }
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      res.status(401).send('Invalid Authorization').end();
      return;
    }
    const aud = audience();
    if (!development && !teamsAppCredentials()) {
      res.status(503).send('JobNav Comments is not configured').end();
      return;
    }
    if (!aud) {
      res.status(503).send('JobNav Comments is not configured').end();
      return;
    }
    try {
      await verifyBearer(
        match[1],
        aud,
        (req.body as { serviceUrl?: unknown } | undefined)?.serviceUrl,
      );
      next();
    } catch (error) {
      anonymousLogger().exceptionLogger('Teams bot JWT rejected')(error);
      res.status(401).send('Invalid bot token').end();
    }
  };
}
