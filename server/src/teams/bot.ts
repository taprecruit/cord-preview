import { teamsAppCredentials } from 'server/src/teams/config.ts';
import { botFrameworkToken } from 'server/src/teams/tokens.ts';

export type TeamsSendResult = {
  id?: string;
  conversationID?: string;
  status: number;
  forbidden: boolean;
};

function serviceUrlBase(serviceUrl: string): string {
  return serviceUrl.replace(/\/$/, '');
}

async function botFetch(
  url: string,
  body: unknown,
  method: 'POST' | 'PUT' | 'DELETE' = 'POST',
): Promise<{ status: number; json: { id?: string; activityId?: string } }> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Comments credentials are not configured');
  }
  const token = await botFrameworkToken(creds);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 403 || response.status === 404) {
    return { status: response.status, json: {} };
  }
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Teams bot request failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
  // Updates and deletes answer with an empty body.
  const raw = await response.text();
  const json = (raw ? JSON.parse(raw) : {}) as {
    id?: string;
    activityId?: string;
  };
  return { status: response.status, json };
}

export async function sendChannelActivity({
  serviceUrl,
  tenantID,
  teamID,
  channelID,
  conversationID,
  activity,
}: {
  serviceUrl: string;
  tenantID: string;
  teamID: string;
  channelID: string;
  conversationID: string | null;
  activity: Record<string, unknown>;
}): Promise<TeamsSendResult> {
  if (conversationID) {
    const { status, json } = await botFetch(
      `${serviceUrlBase(serviceUrl)}/v3/conversations/${encodeURIComponent(
        conversationID,
      )}/activities`,
      activity,
    );
    return {
      id: json.id,
      conversationID,
      status,
      forbidden: status === 403,
    };
  }
  const { status, json } = await botFetch(
    `${serviceUrlBase(serviceUrl)}/v3/conversations`,
    {
      isGroup: true,
      channelData: {
        channel: { id: channelID },
        team: { id: teamID },
        tenant: { id: tenantID },
      },
      activity,
    },
  );
  return {
    id: json.activityId || json.id,
    conversationID: json.id,
    status,
    forbidden: status === 403,
  };
}

export async function sendPersonalActivity({
  serviceUrl,
  conversationID,
  activity,
}: {
  serviceUrl: string;
  conversationID: string;
  activity: Record<string, unknown>;
}): Promise<TeamsSendResult> {
  const { status, json } = await botFetch(
    `${serviceUrlBase(serviceUrl)}/v3/conversations/${encodeURIComponent(
      conversationID,
    )}/activities`,
    activity,
  );
  return {
    id: json.id,
    conversationID,
    status,
    forbidden: status === 403,
  };
}

function activityUrl(
  serviceUrl: string,
  conversationID: string,
  activityID: string,
): string {
  return `${serviceUrlBase(serviceUrl)}/v3/conversations/${encodeURIComponent(
    conversationID,
  )}/activities/${encodeURIComponent(activityID)}`;
}

// Edits a message the bot posted earlier. Returns false when Teams no longer
// has it (deleted there) or refuses the edit.
export async function updateBotActivity({
  serviceUrl,
  conversationID,
  activityID,
  activity,
}: {
  serviceUrl: string;
  conversationID: string;
  activityID: string;
  activity: Record<string, unknown>;
}): Promise<boolean> {
  const { status } = await botFetch(
    activityUrl(serviceUrl, conversationID, activityID),
    { ...activity, id: activityID },
    'PUT',
  );
  return status !== 403 && status !== 404;
}

export async function deleteBotActivity({
  serviceUrl,
  conversationID,
  activityID,
}: {
  serviceUrl: string;
  conversationID: string;
  activityID: string;
}): Promise<boolean> {
  const { status } = await botFetch(
    activityUrl(serviceUrl, conversationID, activityID),
    undefined,
    'DELETE',
  );
  return status !== 403 && status !== 404;
}

// Starts a one-to-one chat between the bot and a person in the tenant. This
// can fail for many reasons (the bot is not installed for them, policy blocks
// it), so callers treat any failure as "cannot DM this person".
export async function createPersonalConversation({
  serviceUrl,
  tenantID,
  aadObjectID,
}: {
  serviceUrl: string;
  tenantID: string;
  aadObjectID: string;
}): Promise<{ conversationID: string } | null> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Comments credentials are not configured');
  }
  const { status, json } = await botFetch(
    `${serviceUrlBase(serviceUrl)}/v3/conversations`,
    {
      isGroup: false,
      bot: { id: creds.appID },
      members: [{ id: aadObjectID }],
      tenantId: tenantID,
      channelData: { tenant: { id: tenantID } },
    },
  );
  if (status === 403 || !json.id) {
    return null;
  }
  return { conversationID: json.id };
}

export async function downloadBotContent(contentUrl: string): Promise<{
  bytes: Buffer;
  mimeType: string;
}> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Comments credentials are not configured');
  }
  const token = await botFrameworkToken(creds);
  const response = await fetch(contentUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Teams file download failed (${response.status})`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const mimeType =
    response.headers.get('content-type')?.split(';')[0] ||
    'application/octet-stream';
  return { bytes, mimeType };
}
