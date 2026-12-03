import { gql, useQuery } from '@apollo/client';

const TEAMS_CHANNELS = gql`
  query TeamsChannels {
    teamsChannels {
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
  const { data, loading } = useQuery(TEAMS_CHANNELS);
  const channels = (data?.teamsChannels ?? []) as TeamsChannel[];
  return { channels, loading };
}
