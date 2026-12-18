import { externalSearchLinks } from '../lib/externalSearch';

interface ExternalSearchLinksProps {
  terms: string;
}

export function ExternalSearchLinks({ terms }: ExternalSearchLinksProps) {
  return (
    <section className="external-search" aria-labelledby="external-search-title">
      <h2 id="external-search-title">Buscar também em</h2>
      <p className="muted">
        {terms
          ? `Abre a busca por “${terms}” em outro site, numa nova aba.`
          : 'Abre outro site numa nova aba.'}
      </p>
      <ul>
        {externalSearchLinks(terms).map((link) => (
          <li key={link.name}>
            <a href={link.url} target="_blank" rel="noopener noreferrer">
              {link.name}
              <span className="visually-hidden"> (site externo, abre em nova aba)</span>
              <span aria-hidden="true"> ↗</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
