import type { JsonObject } from 'common/types/index.ts';
import { AsyncTierJobDefinition } from 'server/src/asyncTier/jobDefinition.ts';
import { handleTeamsActivity } from 'server/src/teams/inbound.ts';
import type { TeamsActivity } from 'server/src/teams/types.ts';

// The bot webhook has to answer Teams quickly, so replies are imported here,
// not inside the request.
export type ImportTeamsActivityData = { activity: JsonObject };

const importTeamsActivityJob = new AsyncTierJobDefinition(
  'importTeamsActivity',
  importTeamsActivity,
);
export default importTeamsActivityJob;

export async function importTeamsActivity(data: ImportTeamsActivityData) {
  await handleTeamsActivity(data.activity as TeamsActivity);
}
