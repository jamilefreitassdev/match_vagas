import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          MatchVagas
        </NavLink>
        <nav>
          <NavLink to="/" end>
            Vagas
          </NavLink>
          {user && <NavLink to="/compatibilidade">Para você</NavLink>}
          {user && <NavLink to="/curriculo">Currículo</NavLink>}
          {user && <NavLink to="/seguranca">Segurança</NavLink>}
        </nav>
        <div className="session">
          {user ? (
            <>
              <span className="muted">{user.name}</span>
              <button type="button" className="link" onClick={handleLogout}>
                Sair
              </button>
            </>
          ) : (
            <>
              <NavLink to="/entrar">Entrar</NavLink>
              <NavLink to="/cadastro" className="button small">
                Criar conta
              </NavLink>
            </>
          )}
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
