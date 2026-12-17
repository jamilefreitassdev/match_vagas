import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const TOKEN_PATTERN = /^[A-Za-z0-9_.-]{1,100}$/;

export function useTokenFromUrl(): string | null {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [token] = useState(() => {
    const value = searchParams.get('token');
    return value !== null && TOKEN_PATTERN.test(value) ? value : null;
  });

  useEffect(() => {
    if (searchParams.has('token')) void navigate(pathname, { replace: true });
  }, [navigate, pathname, searchParams]);

  return token;
}
