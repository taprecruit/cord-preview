import { useCordTranslation } from '@cord-sdk/react';

import type { UUID } from 'common/types/index.ts';
import { Menu } from 'external/src/components/ui3/Menu.tsx';
import { MenuItem } from 'external/src/components/ui3/MenuItem.tsx';
import { MenuNavigationItem } from 'external/src/components/ui3/MenuNavigationItem.tsx';
import { Separator } from 'external/src/components/ui3/Separator.tsx';
import { Icon } from 'external/src/components/ui3/icons/Icon.tsx';
import {
  teamsChannelKey,
  useShareThreadToTeams,
} from 'external/src/effects/useShareThreadToTeams.ts';
import { useTeamsChannels } from 'external/src/effects/useTeamsChannels.ts';

type Props = {
  onBackButtonClick: () => void;
  threadID: UUID;
  onClose: () => void;
};

export function TeamsChannelsMenu({
  onBackButtonClick,
  threadID,
  onClose,
}: Props) {
  const { t } = useCordTranslation('thread');
  const { channels, loading } = useTeamsChannels();
  const { share, sharing, sharingKey } = useShareThreadToTeams(threadID);
  const installed = channels.filter((channel) => channel.added);

  return (
    <Menu>
      <MenuNavigationItem
        label={t('share_to_teams_action')}
        onClick={onBackButtonClick}
      />
      <Separator />
      {loading && (
        <MenuItem
          menuItemAction="thread-share-to-teams-loading"
          label={t('teams_channels_loading')}
          disabled
        />
      )}
      {!loading && installed.length === 0 && (
        <MenuItem
          menuItemAction="thread-share-to-teams-no-channels"
          label={t('teams_channels_empty')}
          disabled
        />
      )}
      {installed.map((channel) => {
        const key = teamsChannelKey(channel.teamID, channel.channelID);
        return (
          <MenuItem
            key={key}
            menuItemAction={`thread-share-to-teams-channel-${channel.name}`}
            leftItem={<Icon name="Hash" />}
            label={sharingKey === key ? t('teams_sharing') : channel.name}
            disabled={sharing}
            onClick={(event) => {
              event.stopPropagation();
              void share(channel.teamID, channel.channelID).finally(onClose);
            }}
          />
        );
      })}
    </Menu>
  );
}
