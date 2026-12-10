type AdaptiveCardAction = {
  type: 'Action.OpenUrl';
  title: string;
  url: string;
};

export function teamsAdaptiveCard(
  text: string,
  imageURLs: string[],
  options: {
    title?: string;
    footer?: string;
    actions?: AdaptiveCardAction[];
  } = {},
) {
  const body: Array<Record<string, unknown>> = [];
  if (options.title) {
    body.push({
      type: 'TextBlock',
      text: options.title,
      weight: 'Bolder',
      wrap: true,
    });
  }
  body.push({ type: 'TextBlock', text: text || ' ', wrap: true });
  for (const url of imageURLs) {
    body.push({ type: 'Image', url, size: 'stretch' });
  }
  if (options.footer) {
    body.push({
      type: 'TextBlock',
      text: options.footer,
      isSubtle: true,
      size: 'Small',
      wrap: true,
    });
  }
  return {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.4',
    body,
    ...(options.actions?.length ? { actions: options.actions } : {}),
  };
}

function cardAttachment(content: Record<string, unknown>) {
  return {
    contentType: 'application/vnd.microsoft.card.adaptive',
    content,
  };
}

export function teamsCardActivity(
  text: string,
  imageURLs: string[],
  options: { replyToId?: string; footer?: string } = {},
): Record<string, unknown> {
  return {
    type: 'message',
    ...(options.replyToId ? { replyToId: options.replyToId } : {}),
    attachments: [
      cardAttachment(
        teamsAdaptiveCard(text, imageURLs, { footer: options.footer }),
      ),
    ],
  };
}

// The direct message sent when someone is mentioned or a thread they follow
// changes. The button takes them to the thread in the app.
export function teamsNotificationActivity({
  title,
  text,
  imageURLs,
  url,
}: {
  title: string;
  text: string;
  imageURLs: string[];
  url: string | null;
}): Record<string, unknown> {
  return {
    type: 'message',
    // Shown in toasts and chat previews, where the card is not rendered.
    summary: title,
    attachments: [
      cardAttachment(
        teamsAdaptiveCard(text, imageURLs, {
          title,
          actions: url
            ? [{ type: 'Action.OpenUrl', title: 'Open in JobNav', url }]
            : [],
        }),
      ),
    ],
  };
}
