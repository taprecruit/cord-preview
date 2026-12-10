import { useCallback, useState } from 'react';
import { gql, useMutation } from '@apollo/client';
import { useCordTranslation } from '@cord-sdk/react';
import type { UUID } from 'common/types/index.ts';
import { GlobalElementContext } from 'external/src/context/globalElement/GlobalElementContext.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';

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

export function teamsChannelKey(teamID: string, channelID: string) {
  return `${teamID}:${channelID}`;
}

// Shares the thread and tells the user how it went. `sharingKey` identifies
// the channel being shared to, so only that row shows progress.
export function useShareThreadToTeams(threadID: UUID) {
  const { t } = useCordTranslation('thread');
  const [mutate] = useMutation(ADD_THREAD_TO_TEAMS_CHANNEL);
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  const showToastPopup =
    useContextThrowingIfNoProvider(GlobalElementContext)?.showToastPopup;

  const share = useCallback(
    async (teamID: string, channelID: string): Promise<boolean> => {
      setSharingKey(teamsChannelKey(teamID, channelID));
      try {
        const result = await mutate({
          variables: { teamID, channelID, threadID },
        });
        const outcome = result.data?.addThreadToTeamsChannel;
        if (outcome?.success) {
          showToastPopup?.(t('share_to_teams_action_success'));
          return true;
        }
        showToastPopup?.(
          outcome?.failureDetails?.message ??
            t('share_to_teams_action_failure'),
        );
        return false;
      } catch {
        showToastPopup?.(t('share_to_teams_action_failure'));
        return false;
      } finally {
        setSharingKey(null);
      }
    },
    [mutate, showToastPopup, t, threadID],
  );

  return { sharing: sharingKey !== null, sharingKey, share };
}
