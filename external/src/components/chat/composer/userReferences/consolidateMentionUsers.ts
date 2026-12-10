// The mention menu paints this many rows. react-window does not mount the
// rest until they scroll into view, so anyone past this index is invisible
// when the menu opens.
export const MENTION_MENU_VISIBLE_ROWS = 5;

export type MentionListUser = {
  id: string;
  canBeNotifiedOnSlack: boolean;
  canBeNotifiedOnTeams: boolean;
  linkedUserID?: string | null;
  slackUserWithMatchingEmail?: string | null;
  teamsUserWithMatchingEmail?: string | null;
};

export function mentionIconForUser(
  user: Pick<MentionListUser, 'canBeNotifiedOnSlack' | 'canBeNotifiedOnTeams'>,
): 'Slack' | 'Teams' | undefined {
  if (user.canBeNotifiedOnSlack) {
    return 'Slack';
  }
  if (user.canBeNotifiedOnTeams) {
    return 'Teams';
  }
  return undefined;
}

// Directory users go first. A linked Slack org is often null (this deployment
// is Teams-only), and appending Teams users after the platform org pushed
// them past the five painted rows, so the menu showed neither the people nor
// the Teams icon. Platform users stay next. Slack users stay last, which is
// the previous order when the Teams list is empty.
export function consolidateMentionUsers<T extends MentionListUser>({
  platformUsers,
  slackUsers,
  teamsUsers,
  excludedUserIDs,
  limit,
}: {
  platformUsers: readonly T[];
  slackUsers: readonly T[];
  teamsUsers: readonly T[];
  excludedUserIDs: readonly string[];
  limit: number;
}): T[] {
  const excluded = new Set(excludedUserIDs);
  // Hide a linked profile only when a loaded platform user points at it.
  // Email-only Teams matches are not in that set, so those directory users stay.
  const hiddenLinkedIds = new Set<string>();
  for (const platformUser of platformUsers) {
    if (platformUser.linkedUserID) {
      hiddenLinkedIds.add(platformUser.linkedUserID);
    }
    if (platformUser.slackUserWithMatchingEmail) {
      hiddenLinkedIds.add(platformUser.slackUserWithMatchingEmail);
    }
    if (platformUser.teamsUserWithMatchingEmail) {
      hiddenLinkedIds.add(platformUser.teamsUserWithMatchingEmail);
    }
  }

  const visible = (user: T) =>
    !excluded.has(user.id) && !hiddenLinkedIds.has(user.id);

  return [
    ...teamsUsers.filter(visible),
    ...platformUsers.filter((user) => !excluded.has(user.id)),
    ...slackUsers.filter(visible),
  ].slice(0, limit);
}
