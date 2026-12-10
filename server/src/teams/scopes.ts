export const TEAMS_DELEGATED_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'User.Read',
  // Directory list for @-mentions. Delegated; some tenants' consent policies
  // require an admin to approve it. Not a Teams license and not a manifest RSC
  // permission.
  'User.ReadBasic.All',
  'Team.ReadBasic.All',
  'Channel.ReadBasic.All',
].join(' ');
