import { MessageNodeType } from '@cord-sdk/types';
import type { MessageContent, MessageNode } from '@cord-sdk/types';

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
  return content.map((node) => textFromNode(node)).join('\n').trim();
}

export function messageContentFromTeamsText(text: string): MessageContent {
  return [
    {
      type: MessageNodeType.PARAGRAPH,
      children: [{ text }],
    },
  ];
}

export function plainTextFromTeamsActivity(text: string | undefined): string {
  return (text ?? '')
    .replace(/<at\b[^>]*>.*?<\/at>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}
