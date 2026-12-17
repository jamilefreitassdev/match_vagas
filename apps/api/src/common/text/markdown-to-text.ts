import { htmlToText } from './html-to-text.js';

export function markdownToText(markdown: string, maxLength = 20_000): string {
  const plain = markdown
    .slice(0, maxLength * 2)
    .replace(/<!--[\s\S]{0,2000}?-->/g, '')
    .replace(/!\[[^\]\n]{0,300}\]\([^)\s]{0,2048}\)/g, '')
    .replace(/\[([^\]\n]{1,300})\]\(([^)\s]{1,2048})\)/g, '$1 ($2)')
    .replace(/^ {0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^ {0,3}>[ \t]?/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+\[[ xX]\][ \t]+/gm, '- ')
    .replace(/\*\*|__|`{1,3}/g, '');

  return htmlToText(plain, maxLength);
}
