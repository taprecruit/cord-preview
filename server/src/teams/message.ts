import { MessageNodeType } from '@cord-sdk/types';
import type { MessageContent, MessageNode } from '@cord-sdk/types';

import type { TeamsActivity } from 'server/src/teams/types.ts';

function textFromNode(node: MessageNode): string {
  if ('text' in node && typeof node.text === 'string') {
    return node.text;
  }
  if ('children' in node && Array.isArray(node.children)) {
    return node.children.map((child) => textFromNode(child)).join('');
  }
  return '';
}

export function plainTextFromMessageContent(content: MessageContent): string {
  return content
    .map((node) => textFromNode(node))
    .join('\n')
    .trim();
}

export function messageContentFromTeamsText(text: string): MessageContent {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  return (lines.length > 0 ? lines : [' ']).map((line) => ({
    type: MessageNodeType.PARAGRAPH,
    children: [{ text: line }],
  }));
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const name = String(entity);
    if (name.startsWith('#')) {
      const code =
        name[1].toLowerCase() === 'x'
          ? parseInt(name.slice(2), 16)
          : parseInt(name.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? match;
  });
}

// Teams sends message text as a small HTML fragment. This turns it into plain
// text: paragraphs and line breaks stay line breaks, @mentions stay as
// "@Name", other markup is dropped and entities are decoded. Mentions of the
// bot itself are removed, since they are only how the reply reached us.
export function plainTextFromTeamsActivity(
  text: string | undefined,
  entities: TeamsActivity['entities'] = [],
  botAppID?: string,
): string {
  let html = text ?? '';
  if (botAppID) {
    for (const entity of entities) {
      if (
        entity.type === 'mention' &&
        entity.text &&
        entity.mentioned?.id?.endsWith(botAppID)
      ) {
        html = html.split(entity.text).join('');
      }
    }
  }
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<at\b[^>]*>(.*?)<\/at>/gis, (_, name: string) => {
        const plain = name.replace(/<[^>]+>/g, '').trim();
        return plain ? `@${plain}` : '';
      })
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
