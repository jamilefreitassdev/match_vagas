export interface ExternalSearchLink {
  name: string;
  url: string;
}

const MAX_TERMS_LENGTH = 100;
const LINKEDIN_BRAZIL_GEO_ID = '106057199';

export function buildSearchTerms(parts: Array<string | undefined>): string {
  return parts
    .map((part) => part?.replace(/\s+/g, ' ').trim() ?? '')
    .filter((part) => part.length > 0)
    .join(' ')
    .slice(0, MAX_TERMS_LENGTH)
    .trim();
}

function linkedinUrl(terms: string): string {
  const url = new URL('https://www.linkedin.com/jobs/search/');
  if (terms) url.searchParams.set('keywords', terms);
  url.searchParams.set('location', 'Brasil');
  url.searchParams.set('geoId', LINKEDIN_BRAZIL_GEO_ID);
  return url.toString();
}

function gupyUrl(terms: string): string {
  const url = new URL('https://portal.gupy.io/job-search/');
  if (terms) url.pathname = `/job-search/term=${encodeURIComponent(terms)}`;
  return url.toString();
}

function infojobsUrl(terms: string): string {
  const url = new URL('https://www.infojobs.com.br/empregos.aspx');
  if (terms) url.searchParams.set('palabra', terms);
  return url.toString();
}

export function externalSearchLinks(terms: string): ExternalSearchLink[] {
  return [
    { name: 'LinkedIn', url: linkedinUrl(terms) },
    { name: 'Gupy', url: gupyUrl(terms) },
    { name: 'InfoJobs', url: infojobsUrl(terms) },
  ];
}
