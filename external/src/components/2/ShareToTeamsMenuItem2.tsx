import { useMemo } from 'react';
import { useCordTranslation } from '@cord-sdk/react';
import { MenuItem2 } from 'external/src/components/ui2/MenuItem2.tsx';
import { Icon2 } from 'external/src/components/ui2/icons/Icon2.tsx';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { ThreadsContext2 } from 'external/src/context/threads2/ThreadsContext2.tsx';
import { useConnectWithTeams } from 'external/src/effects/useConnectWithTeams.ts';
import { useIsTeamsConnected } from 'external/src/effects/useIsTeamsConnected.ts';

type Props = {
  showTeamsChannelSelectMenu: () => void;
};

export function ShareToTeamsMenuItem2({ showTeamsChannelSelectMenu }: Props) {
  const { t } = useCordTranslation('thread');
  const { location } = useContextThrowingIfNoProvider(ThreadsContext2);
  const { available, teamsReady } = useIsTeamsConnected();
  const connect = useConnectWithTeams({
    onSuccess: showTeamsChannelSelectMenu,
    onError: () => undefined,
  });

  return useMemo(() => {
    if (!available || location === 'inbox') {
      return null;
    }
    if (!teamsReady) {
      return (
        <MenuItem2
          label={t('connect_teams_action')}
          leftItem={<Icon2 name="Teams" size="large" />}
          onClick={(event) => {
            event.stopPropagation();
            connect();
          }}
        />
      );
    }
    return (
      <MenuItem2
        label={t('share_to_teams_action')}
        leftItem={<Icon2 name="Teams" size="large" />}
        onClick={(event) => {
          event.stopPropagation();
          showTeamsChannelSelectMenu();
        }}
      />
    );
  }, [available, connect, location, showTeamsChannelSelectMenu, t, teamsReady]);
}
