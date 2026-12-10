import { useCordTranslation } from '@cord-sdk/react';
import { MenuItem2 } from 'external/src/components/ui2/MenuItem2.tsx';
import { Icon2 } from 'external/src/components/ui2/icons/Icon2.tsx';
import type { UUID } from 'common/types/index.ts';
import { useTeamsChannels } from 'external/src/effects/useTeamsChannels.ts';
import {
  teamsChannelKey,
  useShareThreadToTeams,
} from 'external/src/effects/useShareThreadToTeams.ts';

type Props = {
  threadID: UUID;
  onClose: () => void;
  onBackButtonClick: () => void;
};

export function TeamsChannelSelect2({
  threadID,
  onClose,
  onBackButtonClick,
}: Props) {
  const { t } = useCordTranslation('thread');
  const { channels, loading } = useTeamsChannels();
  const { share, sharing, sharingKey } = useShareThreadToTeams(threadID);
  const installed = channels.filter((channel) => channel.added);

  return (
    <div>
      <MenuItem2
        label={t('teams_back_action')}
        leftItem={<Icon2 name="CaretLeft" size="large" />}
        onClick={(event) => {
          event.stopPropagation();
          onBackButtonClick();
        }}
      />
      {loading && <MenuItem2 label={t('teams_channels_loading')} />}
      {!loading && installed.length === 0 && (
        <MenuItem2 label={t('teams_channels_empty')} />
      )}
      {installed.map((channel) => {
        const key = teamsChannelKey(channel.teamID, channel.channelID);
        return (
          <MenuItem2
            key={key}
            label={sharingKey === key ? t('teams_sharing') : channel.name}
            leftItem={<Icon2 name="ChatText" size="large" />}
            disabled={sharing}
            onClick={(event) => {
              event.stopPropagation();
              void share(channel.teamID, channel.channelID).finally(onClose);
            }}
          />
        );
      })}
    </div>
  );
}
