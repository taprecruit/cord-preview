import { gql, useMutation } from '@apollo/client';
import type { UUID } from 'common/types/index.ts';

const ADD_THREAD_TO_TEAMS_CHANNEL = gql`
  mutation AddThreadToTeamsChannel(
    $teamID: String!
    $channelID: String!
    $threadID: String!
  ) {
    addThreadToTeamsChannel(
      teamID: $teamID
      channelID: $channelID
      threadID: $threadID
    ) {
      success
      failureDetails {
        code
        message
      }
    }
  }
`;

export function useShareThreadToTeams(threadID: UUID) {
  const [mutate, result] = useMutation(ADD_THREAD_TO_TEAMS_CHANNEL);
  return {
    sharing: result.loading,
    share: (teamID: string, channelID: string) =>
      mutate({ variables: { teamID, channelID, threadID } }),
  };
}
