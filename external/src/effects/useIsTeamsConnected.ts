import { useContext } from 'react';
import { gql, useQuery } from '@apollo/client';
import { OrganizationContext } from 'external/src/context/organization/OrganizationContext.tsx';
import { Thread2Context } from 'external/src/context/thread2/Thread2Context.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { NO_PROVIDER_DEFINED } from 'external/src/common/const.ts';

const TEAMS_CONNECTION = gql`
  query TeamsConnection($_externalOrgID: String) {
    teamsConnection(_externalOrgID: $_externalOrgID) {
      available
      connected
      needsReconnect
    }
  }
`;

// The group that Teams actions apply to: the thread's group when we are inside
// a thread (the unified inbox can show threads from other groups), otherwise
// the group of the surrounding organization context.
export function useTeamsExternalOrgID(): string | undefined {
  const orgContext = useContextThrowingIfNoProvider(OrganizationContext);
  const threadContext = useContext(Thread2Context);
  const threadExternalOrgID =
    threadContext !== NO_PROVIDER_DEFINED
      ? threadContext.thread?.externalOrgID
      : undefined;
  return threadExternalOrgID ?? orgContext.organization?.externalID;
}

export function useIsTeamsConnected() {
  const externalOrgID = useTeamsExternalOrgID();
  const { data } = useQuery(TEAMS_CONNECTION, {
    variables: { _externalOrgID: externalOrgID },
    skip: !externalOrgID,
  });
  // `available` is false until the server confirms this deployment has Teams
  // credentials, so no Teams UI flashes up while loading.
  const available = !!data?.teamsConnection?.available;
  const connected = available && !!data?.teamsConnection?.connected;
  const needsReconnect = connected && !!data?.teamsConnection?.needsReconnect;
  return {
    available,
    connected,
    needsReconnect,
    // Hide Connect Teams only when the stored grant covers the current scopes.
    teamsReady: connected && !needsReconnect,
  };
}
