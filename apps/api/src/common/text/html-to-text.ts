import { decodeHTML } from 'entities';
import sanitizeHtml from 'sanitize-html';

const BLOCK_TAGS =
  /<(p|div|br|li|ul|ol|h[1-6]|tr|section|article|header|footer)\b[^<>]{0,500}>/gi;

export function htmlToText(html: string, maxLength = 20_000): string {
  const withBreaks = html
    .slice(0, maxLength * 4)
    .replaceAll('\0', '')
    .replace(BLOCK_TAGS, '\n');
  const stripped = sanitizeHtml(withBreaks, {
    allowedTags: [],
    allowedAttributes: {},
    nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript'],
  });

  return decodeHTML(stripped)
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}
