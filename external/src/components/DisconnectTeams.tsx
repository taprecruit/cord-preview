/* eslint-disable i18next/no-literal-string */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createUseStyles } from 'react-jss';
import cx from 'classnames';
import { gql, useMutation } from '@apollo/client';

import { useLogger } from 'external/src/logging/useLogger.ts';
import { SOMETHING_WENT_WRONG_TEXT } from 'common/const/Strings.ts';
import { GlobalElementContext } from 'external/src/context/globalElement/GlobalElementContext.ts';
import { ApplicationContext } from 'external/src/context/embed/ApplicationContext.tsx';
import { ContentBox2 } from 'external/src/components/ui2/ContentBox2.tsx';
import { BasicButtonWithUnderline2 } from 'external/src/components/ui2/BasicButtonWithUnderline2.tsx';
import { Button2 } from 'external/src/components/ui2/Button2.tsx';
import { SettingsSection2 } from 'external/src/components/ui2/SettingsSection2.tsx';
import { cssVar } from 'common/ui/cssVariables.ts';
import { useContextThrowingIfNoProvider } from 'external/src/effects/useContextThrowingIfNoProvider.ts';
import { useTeamsExternalOrgID } from 'external/src/effects/useIsTeamsConnected.ts';

const DISCONNECT_TEAMS = gql`
  mutation DisconnectTeamsMutation($_externalOrgID: String) {
    disconnectTeams(_externalOrgID: $_externalOrgID) {
      success
    }
  }
`;

const useStyles = createUseStyles({
  alertColor: {
    borderColor: cssVar('color-alert'),
    padding: 0,
  },
  finalStep: {
    backgroundColor: cssVar('color-base-strong'),
    borderBottomLeftRadius: cssVar('space-3xs'),
    borderBottomRightRadius: cssVar('space-3xs'),
  },
  padding: {
    padding: cssVar('space-m'),
  },
  fullWidth: {
    width: '100%',
  },
});

export function DisconnectTeams() {
  const [showFinalStep, setShowFinalStep] = useState(false);
  const classes = useStyles();
  const { logEvent } = useLogger();
  const finalStepRef = useRef<HTMLDivElement>(null);
  const externalOrgID = useTeamsExternalOrgID();
  const [disconnectTeams] = useMutation(DISCONNECT_TEAMS, {
    refetchQueries: ['TeamsConnection', 'TeamsChannels'],
  });
  const showToastPopup =
    useContextThrowingIfNoProvider(GlobalElementContext)?.showToastPopup;
  const applicationName =
    useContextThrowingIfNoProvider(ApplicationContext)?.applicationName ?? '';

  useEffect(() => {
    if (showFinalStep) {
      finalStepRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [showFinalStep]);

  const handleDisconnect = useCallback(async () => {
    logEvent('click-settings-final-step-disconnect-teams');
    try {
      const result = await disconnectTeams({
        variables: { _externalOrgID: externalOrgID },
      });
      if (result.data?.disconnectTeams.success) {
        logEvent('disconnect-service', { service: 'teams' });
        showToastPopup?.('Teams has been disconnected');
      } else {
        showToastPopup?.(SOMETHING_WENT_WRONG_TEXT);
      }
    } catch {
      showToastPopup?.(SOMETHING_WENT_WRONG_TEXT);
    }
    setShowFinalStep(false);
  }, [logEvent, disconnectTeams, externalOrgID, showToastPopup]);

  const onFirstStepClick = useCallback(() => {
    setShowFinalStep(true);
    logEvent('click-settings-first-step-disconnect-teams');
  }, [logEvent]);

  const onCancel = useCallback(() => {
    logEvent('click-settings-cancel-final-step-disconnect-teams');
    setShowFinalStep(false);
  }, [logEvent]);

  return (
    <ContentBox2 borderRadius="medium" className={classes.alertColor}>
      <SettingsSection2
        title="Disconnect Teams"
        subtext={`This will remove Teams for everyone in this ${applicationName} account.
          Threads shared to Teams will stop syncing, and it will no longer be
          possible to mention people from Teams.`}
        subtextFontStyle="body"
        className={classes.padding}
      >
        <BasicButtonWithUnderline2
          label="Disconnect Teams"
          labelColor={!showFinalStep ? 'alert' : 'content-secondary'}
          disabled={showFinalStep}
          onClick={onFirstStepClick}
          labelFontStyle="body"
          className={classes.fullWidth}
        />
      </SettingsSection2>
      {showFinalStep && (
        <SettingsSection2
          forwardRef={finalStepRef}
          className={cx(classes.finalStep, classes.padding)}
          title="Are you sure?"
          subtext={`Confirm you understand that this will disconnect Teams for everyone
          using this ${applicationName} account.`}
          subtextFontStyle="body"
        >
          <Button2
            size="medium"
            buttonType="primary"
            onClick={handleDisconnect}
            isFullWidth={true}
            cssVariablesOverride={{
              backgroundColor: 'color-alert',
              backgroundColorHover: 'color-alert',
              colorHover: 'color-base',
            }}
          >
            Disconnect Teams
          </Button2>
          <BasicButtonWithUnderline2
            label="No, cancel"
            labelFontStyle="body"
            onClick={onCancel}
          />
        </SettingsSection2>
      )}
    </ContentBox2>
  );
}
