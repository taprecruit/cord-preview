import { gql, useQuery } from '@apollo/client';
import { ConfigurationContext } from 'external/src/context/config/ConfigurationContext.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';

const TEAMS_CONNECTION = gql`
  query TeamsConnection {
    teamsConnection {
      connected
    }
  }
`;

export function useIsTeamsConnected() {
  const { enableTeams } = useContextThrowingIfNoProvider(ConfigurationContext);
  const { data } = useQuery(TEAMS_CONNECTION, { skip: !enableTeams });
  return {
    connected: enableTeams && !!data?.teamsConnection?.connected,
  };
}
