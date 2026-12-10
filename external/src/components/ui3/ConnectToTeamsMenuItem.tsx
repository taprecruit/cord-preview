import type { MouseEvent } from 'react';
import { useCallback, useState } from 'react';
import type { Editor } from 'slate';
import { useCordTranslation } from '@cord-sdk/react';
import { useLogger } from 'external/src/logging/useLogger.ts';
import { useConnectWithTeams } from 'external/src/effects/useConnectWithTeams.ts';
import { EditorCommands } from 'external/src/editor/commands.ts';
import { Button } from 'external/src/components/ui3/Button.tsx';
import { Separator } from 'external/src/components/ui3/Separator.tsx';

type PromptStatus = 'begin' | 'in-progress';

type Props = {
  editor: Editor;
  hidden?: boolean;
};

export function ConnectToTeamsMenuItem({ editor, hidden }: Props) {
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
          <Separator />
          <Button
            buttonType="primary"
            icon="ChatText"
            size="medium"
            buttonAction="connect-teams"
            onClick={handleOnConnect}
          >
            {t('connect_to_teams_action')}
          </Button>
        </>
      );
    case 'in-progress':
      return (
        <>
          <Separator />
          <Button
            buttonType="primary"
            buttonAction="disabled-connect-teams"
            icon="ChatText"
            size="medium"
            onClick={handleOnConnect}
            disabled={true}
          >
            {t('connect_to_teams_action')}
          </Button>
        </>
      );
  }
}

export const newConnectToTeamsMenuItem = {
  NewComp: ConnectToTeamsMenuItem,
  configKey: 'connectToTeams',
} as const;
