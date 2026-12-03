import { useMemo } from 'react';
import { MenuItem2 } from 'external/src/components/ui2/MenuItem2.tsx';
import { Icon2 } from 'external/src/components/ui2/icons/Icon2.tsx';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { ConfigurationContext } from 'external/src/context/config/ConfigurationContext.ts';
import { ThreadsContext2 } from 'external/src/context/threads2/ThreadsContext2.tsx';
import { useConnectWithTeams } from 'external/src/effects/useConnectWithTeams.ts';

type Props = {
  showTeamsChannelSelectMenu: () => void;
  isTeamsConnected?: boolean;
};

export function ShareToTeamsMenuItem2({
  showTeamsChannelSelectMenu,
  isTeamsConnected,
}: Props) {
  const { enableTeams } = useContextThrowingIfNoProvider(ConfigurationContext);
  const { location } = useContextThrowingIfNoProvider(ThreadsContext2);
  const connect = useConnectWithTeams({
    onSuccess: showTeamsChannelSelectMenu,
    onError: () => undefined,
  });

  return useMemo(() => {
    if (!enableTeams || location === 'inbox') {
      return null;
    }
    if (!isTeamsConnected) {
      return (
        <MenuItem2
          label="Connect JobNav"
          leftItem={<Icon2 name="ChatText" size="large" />}
          onClick={(event) => {
            event.stopPropagation();
            connect();
          }}
        />
      );
    }
    return (
      <MenuItem2
        label="Share to Teams"
        leftItem={<Icon2 name="ChatText" size="large" />}
        onClick={(event) => {
          event.stopPropagation();
          showTeamsChannelSelectMenu();
        }}
      />
    );
  }, [
    connect,
    enableTeams,
    isTeamsConnected,
    location,
    showTeamsChannelSelectMenu,
  ]);
}
