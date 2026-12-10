import { useCallback } from 'react';
import { useCordTranslation } from '@cord-sdk/react';

import { MenuItem } from 'external/src/components/ui3/MenuItem.tsx';
import { Icon } from 'external/src/components/ui3/icons/Icon.tsx';
import { ThreadsContext2 } from 'external/src/context/threads2/ThreadsContext2.tsx';
import { useConnectWithTeams } from 'external/src/effects/useConnectWithTeams.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { useIsTeamsConnected } from 'external/src/effects/useIsTeamsConnected.ts';
import { useLogger } from 'external/src/logging/useLogger.ts';

type Props = {
  showTeamsChannelSelectMenu: () => void;
};

export function ShareToTeamsMenuItem({ showTeamsChannelSelectMenu }: Props) {
  const { t } = useCordTranslation('thread');
  const { logEvent } = useLogger();
  const { location } = useContextThrowingIfNoProvider(ThreadsContext2);
  const { available, teamsReady } = useIsTeamsConnected();
  const connect = useConnectWithTeams({
    onSuccess: showTeamsChannelSelectMenu,
    onError: () => undefined,
  });

  const onConnect = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      logEvent('click-thread-menu-connect-teams-prompt');
      connect();
    },
    [connect, logEvent],
  );

  if (!available || location === 'inbox') {
    return null;
  }
  if (!teamsReady) {
    return (
      <MenuItem
        menuItemAction="thread-share-via-teams-not-connected"
        label={t('connect_teams_action')}
        leftItem={<Icon name="Teams" size="large" />}
        onClick={onConnect}
      />
    );
  }
  return (
    <MenuItem
      menuItemAction="thread-share-via-teams"
      label={t('share_to_teams_action')}
      leftItem={<Icon name="Teams" size="large" />}
      onClick={(event) => {
        event.stopPropagation();
        logEvent('click-thread-menu-share-to-teams');
        showTeamsChannelSelectMenu();
      }}
    />
  );
}
