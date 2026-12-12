import { htmlToText } from './html-to-text.js';

export function markdownToText(markdown: string, maxLength = 20_000): string {
  const plain = markdown
    .slice(0, maxLength * 2)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '$1 ($2)')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '- ')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/`{1,3}/g, '');

  return htmlToText(plain, maxLength);
}
