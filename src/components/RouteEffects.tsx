import { useEffect } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

// First match wins, so specific patterns come before general ones.
const PAGE_TITLES: Array<[string, string]> = [
  ['/auth', 'Sign in'],
  ['/dashboard', 'Dashboard'],
  ['/organizations', 'Properties'],
  ['/items/new', 'New item'],
  ['/items/:id/edit', 'Edit item'],
  ['/items/:id', 'Item'],
  ['/items', 'Items'],
  ['/locations', 'Locations'],
  ['/categories', 'Categories'],
  ['/users', 'Users'],
  ['/wishlist', 'Wishlist'],
  ['/labels', 'Labels'],
  ['/report', 'Inventory report'],
  ['/settings', 'Settings'],
  ['/privacy', 'Privacy & data'],
  ['/reset-password', 'Reset password'],
];

export function titleFor(pathname: string): string {
  const match = PAGE_TITLES.find(([pattern]) => matchPath(pattern, pathname));
  return match ? `${match[1]} · Brassworth` : 'Brassworth';
}

/** App-wide reactions to where you are: the tab title, and leaving when the session ends. */
export function RouteEffects() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isSessionExpired } = useAuth();

  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);

  useEffect(() => {
    if (isSessionExpired) navigate('/auth');
  }, [isSessionExpired, navigate]);

  return null;
}
