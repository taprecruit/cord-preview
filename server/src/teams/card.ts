export function teamsAdaptiveCard(text: string, imageURLs: string[]) {
  const body: Array<Record<string, unknown>> = [
    { type: 'TextBlock', text: text || ' ', wrap: true },
  ];
  for (const url of imageURLs) {
    body.push({ type: 'Image', url, size: 'stretch' });
  }
  return {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.4',
    body,
  };
}

export function teamsCardActivity(
  text: string,
  imageURLs: string[],
  replyToId?: string,
): Record<string, unknown> {
  return {
    type: 'message',
    ...(replyToId ? { replyToId } : {}),
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        content: teamsAdaptiveCard(text, imageURLs),
      },
    ],
  };
}
