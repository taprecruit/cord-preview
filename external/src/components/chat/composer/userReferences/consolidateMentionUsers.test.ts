import { MAX_NAME_FILTERED_AUTOCOMPLETE_ORG_USERS } from 'common/const/Api.ts';
import {
  consolidateMentionUsers,
  MENTION_MENU_VISIBLE_ROWS,
  mentionIconForUser,
  type MentionListUser,
} from 'external/src/components/chat/composer/userReferences/consolidateMentionUsers.ts';

// The cord-test autocomplete payload: 19 platform users, Slack unlinked,
// 5 Teams directory users. Platform rows carry no Slack or Teams link.
const TEAMS_NAMES = [
  'Dennis Pobelov',
  'Amit Bhatia',
  'Dennis Test',
  'Shikha Christie',
  'Maryam Jahanshahi',
] as const;

function platformUser(
  index: number,
): MentionListUser & { displayName: string } {
  return {
    id: `platform-${index}`,
    displayName: `Platform ${index}`,
    canBeNotifiedOnSlack: false,
    canBeNotifiedOnTeams: false,
    linkedUserID: null,
    slackUserWithMatchingEmail: null,
    teamsUserWithMatchingEmail: null,
  };
}

function teamsUser(name: string): MentionListUser & { displayName: string } {
  return {
    id: `teams-${name}`,
    displayName: name,
    canBeNotifiedOnSlack: false,
    canBeNotifiedOnTeams: true,
  };
}

const platformUsers = Array.from({ length: 19 }, (_, index) =>
  platformUser(index),
);
const teamsUsers = TEAMS_NAMES.map((name) => teamsUser(name));

describe('consolidateMentionUsers', () => {
  it('shows the Teams directory in the first painted rows when Slack is unlinked', () => {
    const users = consolidateMentionUsers({
      platformUsers,
      slackUsers: [],
      teamsUsers,
      excludedUserIDs: [],
      limit: MAX_NAME_FILTERED_AUTOCOMPLETE_ORG_USERS * 3,
    });

    const painted = users.slice(0, MENTION_MENU_VISIBLE_ROWS);
    expect(painted.map((user) => user.displayName)).toEqual([...TEAMS_NAMES]);
    expect(painted.map((user) => mentionIconForUser(user))).toEqual([
      'Teams',
      'Teams',
      'Teams',
      'Teams',
      'Teams',
    ]);
    expect(users).toHaveLength(24);
    expect(
      users.slice(MENTION_MENU_VISIBLE_ROWS).map((user) => user.id),
    ).toEqual(platformUsers.map((user) => user.id));
    for (const platform of platformUsers) {
      expect(mentionIconForUser(platform)).toBeUndefined();
    }
  });

  it('hides only an explicitly linked Teams user', () => {
    const linkedId = teamsUsers[0].id;
    const users = consolidateMentionUsers({
      platformUsers: [
        {
          ...platformUsers[0],
          teamsUserWithMatchingEmail: linkedId,
        },
        ...platformUsers.slice(1),
      ],
      slackUsers: [],
      teamsUsers,
      excludedUserIDs: [],
      limit: 60,
    });

    expect(users.map((user) => user.id)).not.toContain(linkedId);
    expect(users.slice(0, 4).map((user) => user.displayName)).toEqual(
      TEAMS_NAMES.slice(1),
    );
    expect(users).toHaveLength(23);
  });

  it('keeps Slack users after the platform list when there is no Teams org', () => {
    const slackUser: MentionListUser & { displayName: string } = {
      id: 'slack-1',
      displayName: 'Slack Person',
      canBeNotifiedOnSlack: true,
      canBeNotifiedOnTeams: false,
    };
    const users = consolidateMentionUsers({
      platformUsers,
      slackUsers: [slackUser],
      teamsUsers: [],
      excludedUserIDs: [],
      limit: 60,
    });

    expect(users[0].id).toBe(platformUsers[0].id);
    expect(users[users.length - 1]).toBe(slackUser);
    expect(mentionIconForUser(slackUser)).toBe('Slack');
  });
});
