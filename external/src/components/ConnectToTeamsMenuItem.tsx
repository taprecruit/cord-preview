import type { MouseEvent } from 'react';
import { useCallback, useState } from 'react';
import type { Editor } from 'slate';
import { useCordTranslation } from '@cord-sdk/react';
import { useLogger } from 'external/src/logging/useLogger.ts';
import { useConnectWithTeams } from 'external/src/effects/useConnectWithTeams.ts';
import { EditorCommands } from 'external/src/editor/commands.ts';
import { Button2 } from 'external/src/components/ui2/Button2.tsx';
import { Separator2 } from 'external/src/components/ui2/Separator2.tsx';
import { withNewCSSComponentMaybe } from 'external/src/components/ui3/withNewComponent.tsx';
import { newConnectToTeamsMenuItem } from 'external/src/components/ui3/ConnectToTeamsMenuItem.tsx';

type PromptStatus = 'begin' | 'in-progress';

type Props = {
  editor: Editor;
  hidden?: boolean;
};

export const ConnectToTeamsMenuItem = withNewCSSComponentMaybe(
  newConnectToTeamsMenuItem,
  function ConnectToTeamsMenuItem({ editor, hidden }: Props) {
    const { t } = useCordTranslation('composer');
    const [promptStatus, setPromptStatus] = useState<PromptStatus>('begin');
    const { logEvent } = useLogger();

    const onSuccess = useCallback(() => {
      EditorCommands.focusAndMoveCursorToEndOfText(editor);
    }, [editor]);

    const onError = useCallback(() => {
      setPromptStatus('begin');
    }, []);

    const connectToTeamsFlow = useConnectWithTeams({ onSuccess, onError });

    const handleOnConnect = useCallback(
      (e: MouseEvent) => {
        e.stopPropagation();
        logEvent('click-mention-list-connect-teams');
        setPromptStatus('in-progress');
        connectToTeamsFlow();
      },
      [logEvent, connectToTeamsFlow],
    );

    if (hidden) {
      return null;
    }

    switch (promptStatus) {
      case 'begin':
        return (
          <>
            <Separator2 />
            <Button2
              buttonType="primary"
              icon="ChatText"
              size="medium"
              isFullWidth={true}
              onClick={handleOnConnect}
            >
              {t('connect_to_teams_action')}
            </Button2>
          </>
        );
      case 'in-progress':
        return (
          <>
            <Separator2 />
            <Button2
              buttonType="primary"
              icon="ChatText"
              size="medium"
              onClick={handleOnConnect}
              disabled={true}
              isFullWidth={true}
            >
              {t('connect_to_teams_action')}
            </Button2>
          </>
        );
    }
  },
);
