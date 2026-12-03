import { MenuItem2 } from 'external/src/components/ui2/MenuItem2.tsx';
import { Icon2 } from 'external/src/components/ui2/icons/Icon2.tsx';
import type { UUID } from 'common/types/index.ts';
import { useTeamsChannels } from 'external/src/effects/useTeamsChannels.ts';
import { useShareThreadToTeams } from 'external/src/effects/useShareThreadToTeams.ts';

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
  const { channels, loading } = useTeamsChannels();
  const { share, sharing } = useShareThreadToTeams(threadID);
  const installed = channels.filter((channel) => channel.added);

  return (
    <div>
      <MenuItem2
        label="Back"
        leftItem={<Icon2 name="CaretLeft" size="large" />}
        onClick={(event) => {
          event.stopPropagation();
          onBackButtonClick();
        }}
      />
      {loading && <MenuItem2 label="Loading channels" />}
      {!loading && installed.length === 0 && (
        <MenuItem2 label="Install JobNav in a team to share" />
      )}
      {installed.map((channel) => (
        <MenuItem2
          key={`${channel.teamID}:${channel.channelID}`}
          label={sharing ? 'Sharing…' : channel.name}
          leftItem={<Icon2 name="ChatText" size="large" />}
          onClick={(event) => {
            event.stopPropagation();
            void share(channel.teamID, channel.channelID).finally(onClose);
          }}
        />
      ))}
    </div>
  );
}
