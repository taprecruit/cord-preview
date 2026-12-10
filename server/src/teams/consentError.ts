export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function firstQueryString(value: unknown): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

// Cancel is its own case. consent_required, interaction_required, and any
// other access_denied variant mean an admin still has to approve the app.
export function teamsConsentReason(
  error: string,
  errorSubcode: string | null,
): { message: 'oauth_flow_cancelled' | 'oauth_flow_error'; reason: string } {
  if (errorSubcode === 'cancel') {
    return {
      message: 'oauth_flow_cancelled',
      reason: 'You cancelled connecting JobNav Comments.',
    };
  }
  if (
    error === 'consent_required' ||
    error === 'interaction_required' ||
    error === 'access_denied'
  ) {
    return {
      message: 'oauth_flow_error',
      reason:
        'An admin needs to approve JobNav Comments before it can be connected.',
    };
  }
  return {
    message: 'oauth_flow_error',
    reason: 'Microsoft did not grant consent.',
  };
}

function safeReferer(referer: string | null): string | null {
  if (!referer) {
    return null;
  }
  try {
    const url = new URL(referer);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export type TeamsPopupMessage =
  | 'oauth_flow_complete'
  | 'oauth_flow_error'
  | 'oauth_flow_cancelled';

// The page the Teams OAuth popup ends on. It tells the opener how the flow
// went (only the opener's own origin, taken from the stored referer, can read
// the message), then closes itself. The paragraphs are shown if the popup
// cannot close.
export function teamsPopupPage(input: {
  message: TeamsPopupMessage;
  referer: string | null;
  paragraphs?: string[];
  returnLink?: boolean;
}): string {
  const referer = safeReferer(input.referer);
  const origin = referer ? JSON.stringify(new URL(referer).origin) : 'null';
  const paragraphsHtml = (input.paragraphs ?? [])
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join('');
  const returnHtml =
    input.returnLink && referer
      ? `<p><a href="${escapeHtml(referer)}">Return to the app</a></p>`
      : '';
  return `<!DOCTYPE html><meta charset="utf-8"><script>
        if (window.opener) {
          window.opener.postMessage({service:'teams', message:${JSON.stringify(
            input.message,
          )}}, ${origin});
        }
        window.close();
      </script>${paragraphsHtml}${returnHtml}<p>You can close this window.</p>`;
}

export function teamsConsentFailurePage(input: {
  error: string;
  errorSubcode: string | null;
  errorDescription: string | null;
  referer: string | null;
}): string {
  const { message, reason } = teamsConsentReason(
    input.error,
    input.errorSubcode,
  );
  const description = input.errorDescription?.trim() ?? '';
  return teamsPopupPage({
    message,
    referer: input.referer,
    paragraphs: [
      'JobNav Comments was not connected.',
      reason,
      ...(description ? [description] : []),
    ],
    returnLink: true,
  });
}
