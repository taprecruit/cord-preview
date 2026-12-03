import { useCallback, useContext, useEffect, useState } from 'react';
import { useAccessTokenQuery } from 'external/src/graphql/operations.ts';
import { API_ORIGIN } from 'common/const/Urls.ts';
import { openPopupWindow } from 'external/src/lib/auth/utils.ts';
import { listenForTeamsOAuthMessages } from 'external/src/lib/auth/oauthMessageHandler.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { OrganizationContext } from 'external/src/context/organization/OrganizationContext.tsx';
import { ConfigurationContext } from 'external/src/context/config/ConfigurationContext.ts';
import { Thread2Context } from 'external/src/context/thread2/Thread2Context.ts';
import { NO_PROVIDER_DEFINED } from 'external/src/common/const.ts';

type Props = {
  onSuccess: () => void;
  onError: () => void;
};

export function useConnectWithTeams({ onSuccess, onError }: Props) {
  const { enableTeams } = useContextThrowingIfNoProvider(ConfigurationContext);
  const orgContext = useContextThrowingIfNoProvider(OrganizationContext);
  const threadContext = useContext(Thread2Context);
  const threadExternalOrgID =
    threadContext !== NO_PROVIDER_DEFINED
      ? threadContext.thread?.externalOrgID
      : undefined;
  const orgIDToQuery =
    threadExternalOrgID ?? orgContext.organization?.externalID;
  const { data: accessTokenData } = useAccessTokenQuery({
    variables: { _externalOrgID: orgIDToQuery },
    skip: !orgIDToQuery || !enableTeams,
  });
  const token = accessTokenData?.viewer.accessToken;
  const [startFlow, setStartFlow] = useState(false);

  useEffect(() => {
    if (!token || !startFlow) {
      return;
    }
    const stopListening = listenForTeamsOAuthMessages({
      onComplete: onSuccess,
      onError,
      onCancelled: onError,
    });
    openPopupWindow(
      `${API_ORIGIN}/auth/teams/linking-confirmation?authToken=${token}`,
    );
    setStartFlow(false);
    return stopListening;
  }, [onError, onSuccess, startFlow, token]);

  return useCallback(() => {
    setStartFlow(true);
  }, []);
}
