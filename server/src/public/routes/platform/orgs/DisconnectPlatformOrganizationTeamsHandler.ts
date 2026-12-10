import type { Request, Response } from 'express';

import { AuthProviderType } from 'server/src/auth/index.ts';
import { OrgEntity } from 'server/src/entity/org/OrgEntity.ts';
import {
  ApiCallerError,
  forwardHandlerExceptionsToNext,
} from 'server/src/public/routes/platform/util.ts';
import { validateExternalID } from 'server/src/public/routes/platform/types.ts';
import { disconnectTeams } from 'server/src/teams/link.ts';

async function disconnectOrganizationTeamsHandler(req: Request, res: Response) {
  const platformApplicationID = req.appID;
  if (!platformApplicationID) {
    throw new ApiCallerError('invalid_access_token');
  }

  const externalID = req.params.orgID;
  validateExternalID(externalID, 'orgID');

  const org = await OrgEntity.findOne({
    where: {
      externalID,
      externalProvider: AuthProviderType.PLATFORM,
      platformApplicationID,
    },
  });
  if (!org) {
    throw new ApiCallerError('group_not_found');
  }
  if (!(await disconnectTeams(org.id))) {
    throw new ApiCallerError('teams_not_connected');
  }

  return res.status(200).json({
    success: true,
    message: `✅ You successfully disconnected Teams from group ${externalID}`,
  });
}

export default forwardHandlerExceptionsToNext(
  disconnectOrganizationTeamsHandler,
);
