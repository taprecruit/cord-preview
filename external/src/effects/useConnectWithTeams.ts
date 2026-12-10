import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client';
import { useAccessTokenQuery } from 'external/src/graphql/operations.ts';
import { API_ORIGIN } from 'common/const/Urls.ts';
import { openPopupWindow } from 'external/src/lib/auth/utils.ts';
import { listenForTeamsOAuthMessages } from 'external/src/lib/auth/oauthMessageHandler.ts';
import { useTeamsExternalOrgID } from 'external/src/effects/useIsTeamsConnected.ts';

type Props = {
  onSuccess: () => void;
  onError: () => void;
};

export function useConnectWithTeams({ onSuccess, onError }: Props) {
  const orgIDToQuery = useTeamsExternalOrgID();
  const { data: accessTokenData } = useAccessTokenQuery({
    variables: { _externalOrgID: orgIDToQuery },
    skip: !orgIDToQuery,
  });
  const token = accessTokenData?.viewer.accessToken;
  const [startFlow, setStartFlow] = useState(false);
  const client = useApolloClient();

  // The callbacks are read through refs so that re-renders with new callback
  // identities neither restart nor tear down an in-flight connection.
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  // The popup reports back asynchronously, long after the effect below has
  // run, so the listener has to outlive that effect. It is removed when the
  // popup reports a result, when a new flow starts, or on unmount.
  const stopListeningRef = useRef<(() => void) | null>(null);
  const stopListening = useCallback(() => {
    stopListeningRef.current?.();
    stopListeningRef.current = null;
  }, []);

  useEffect(() => stopListening, [stopListening]);

  useEffect(() => {
    if (!token || !startFlow) {
      return;
    }
    stopListening();
    const finish = (callback: () => void) => {
      stopListening();
      callback();
    };
    stopListeningRef.current = listenForTeamsOAuthMessages({
      onComplete: () =>
        finish(() => {
          void client.refetchQueries({
            include: ['TeamsConnection', 'TeamsChannels'],
          });
          onSuccessRef.current();
        }),
      onError: () => finish(() => onErrorRef.current()),
      onCancelled: () => finish(() => onErrorRef.current()),
    });
    openPopupWindow(
      `${API_ORIGIN}/auth/teams/linking-confirmation?authToken=${token}`,
    );
    setStartFlow(false);
  }, [client, startFlow, stopListening, token]);

  return useCallback(() => {
    setStartFlow(true);
  }, []);
}
