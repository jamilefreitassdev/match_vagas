import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="card empty">
      <h1>Página não encontrada</h1>
      <Link to="/">Voltar para as vagas</Link>
    </section>
  );
}
