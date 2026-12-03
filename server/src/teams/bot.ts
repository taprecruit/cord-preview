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
): Promise<{ status: number; json: { id?: string; activityId?: string } }> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Teams credentials are not configured');
  }
  const token = await botFrameworkToken(creds);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (response.status === 403) {
    return { status: 403, json: {} };
  }
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Teams bot request failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
  const json = (await response.json()) as { id?: string; activityId?: string };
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

export async function downloadBotContent(contentUrl: string): Promise<{
  bytes: Buffer;
  mimeType: string;
}> {
  const creds = teamsAppCredentials();
  if (!creds) {
    throw new Error('JobNav Teams credentials are not configured');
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
