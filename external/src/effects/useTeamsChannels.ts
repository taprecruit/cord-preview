import { gql, useQuery } from '@apollo/client';
import { useTeamsExternalOrgID } from 'external/src/effects/useIsTeamsConnected.ts';

const TEAMS_CHANNELS = gql`
  query TeamsChannels($_externalOrgID: String) {
    teamsChannels(_externalOrgID: $_externalOrgID) {
      teamID
      channelID
      name
      added
    }
  }
`;

export type TeamsChannel = {
  teamID: string;
  channelID: string;
  name: string;
  added: boolean;
};

export function useTeamsChannels() {
  const externalOrgID = useTeamsExternalOrgID();
  const { data, loading } = useQuery(TEAMS_CHANNELS, {
    variables: { _externalOrgID: externalOrgID },
    skip: !externalOrgID,
  });
  const channels = (data?.teamsChannels ?? []) as TeamsChannel[];
  return { channels, loading };
}
