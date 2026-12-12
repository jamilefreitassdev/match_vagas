import { describeJob, safeExternalUrl } from './format';

describe('safeExternalUrl', () => {
  it.each([
    ['https://example.com/vaga', 'https://example.com/vaga'],
    ['http://example.com', 'http://example.com/'],
    ['javascript:alert(1)', null],
    ['data:text/html,<script>', null],
    ['não é url', null],
  ])('%s → %s', (input, expected) => {
    expect(safeExternalUrl(input)).toBe(expected);
  });
});

describe('describeJob', () => {
  it('não repete "Remoto" quando a localização já diz isso', () => {
    expect(describeJob({ company: 'Acme', location: 'Remoto', remote: true, seniority: 'mid' })).toBe(
      'Acme · Remoto · Pleno',
    );
    expect(describeJob({ company: 'Acme', location: 'Recife', remote: true, seniority: null })).toBe(
      'Acme · Recife · Remoto',
    );
  });
});
