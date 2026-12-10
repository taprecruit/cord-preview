export type TeamsAuthData = {
  tenant_id: string;
  refresh_token: string;
};

export type TeamsActivity = {
  type?: string;
  id?: string;
  text?: string;
  serviceUrl?: string;
  replyToId?: string;
  from?: {
    id?: string;
    name?: string;
    aadObjectId?: string;
  };
  conversation?: {
    id?: string;
    conversationType?: string;
    tenantId?: string;
  };
  channelData?: {
    tenant?: { id?: string };
    team?: { id?: string; name?: string };
    channel?: { id?: string; name?: string };
    eventType?: string;
  };
  action?: string;
  entities?: Array<{
    type?: string;
    text?: string;
    mentioned?: { id?: string; name?: string };
  }>;
  attachments?: Array<{
    contentType?: string;
    contentUrl?: string;
    name?: string;
  }>;
};

export type TeamsOAuthState = {
  userID: string;
  orgID: string;
  platformApplicationID: string | null;
  nonce: string;
  referer: string;
  purpose: 'teams_link';
};
