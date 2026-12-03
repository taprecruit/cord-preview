import type { NotificationChannels, UUID } from 'common/types/index.ts';

export const defaultNotificationPreference: NotificationChannels = {
  slack: true,
  email: true,
  teams: true,
};

export const getNotificationChannels = (
  notificationChannelPreference: NotificationChannels | undefined,
  targetUserID: UUID,
  targetHasEmail: boolean,
  isTargetConnectedToSlack: boolean,
  isTargetConnectedToTeams = false,
) => {
  let notificationChannels: NotificationChannels =
    notificationChannelPreference ?? defaultNotificationPreference;

  notificationChannels = {
    slack: notificationChannels.slack && isTargetConnectedToSlack,
    email: notificationChannels.email && targetHasEmail,
    // Stored preferences written before Teams existed omit this field.
    teams:
      (notificationChannels.teams ?? true) && isTargetConnectedToTeams,
  };

  return notificationChannels;
};
