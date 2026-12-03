import { JwksClient } from 'jwks-rsa';
import { decode, verify } from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';

import { TEAMS_DEV_APP_ID, TEAMS_PROD_APP_ID } from 'common/const/Ids.ts';
import env from 'server/src/config/Env.ts';
import { anonymousLogger } from 'server/src/logging/Logger.ts';
import { teamsAppCredentials } from 'server/src/teams/config.ts';

const botFrameworkKeys = new JwksClient({
  jwksUri: 'https://login.botframework.com/v1/.well-known/keys',
  cache: true,
});

function audience(): string {
  return (
    teamsAppCredentials()?.appID ||
    (env.CORD_TIER === 'prod' ? TEAMS_PROD_APP_ID : TEAMS_DEV_APP_ID)
  );
}

async function verifyBearer(token: string, aud: string): Promise<void> {
  const decoded = decode(token, { complete: true });
  if (!decoded || typeof decoded === 'string' || !decoded.header.kid) {
    throw new Error('Invalid Teams bot token');
  }
  const key = await botFrameworkKeys.getSigningKey(decoded.header.kid);
  verify(token, key.getPublicKey(), {
    audience: aud,
    issuer: 'https://api.botframework.com',
    algorithms: ['RS256'],
  });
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
        res.status(503).send('JobNav is not configured').end();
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
    if (!development && !teamsAppCredentials()) {
      res.status(503).send('JobNav is not configured').end();
      return;
    }
    try {
      await verifyBearer(match[1], audience());
      next();
    } catch (error) {
      anonymousLogger().exceptionLogger('Teams bot JWT rejected')(error);
      res.status(401).send('Invalid bot token').end();
    }
  };
}
