import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { logoutUser } from '../../lib/auth.api';
import { useAuthStore } from '../../store/auth.store';

interface TopbarProps {
  /** Page title shown in the topbar (e.g. "Dashboard", "Products"). */
  title: string;
}

export function Topbar({ title }: TopbarProps): JSX.Element {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [menuOpen]);

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      // Ignore API error — still log out locally
    } finally {
      logout();
      navigate('/login', { replace: true });
    }
  }

  const initials = user
    ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()
    : '??';

  const fullName = user ? `${user.firstName} ${user.lastName}` : '';

  return (
    <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0">
      {/* Page title */}
      <h1 className="text-base font-semibold text-gray-900">{title}</h1>

      {/* Right side: user menu */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-100 transition-colors duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          aria-expanded={menuOpen}
          aria-haspopup="true"
        >
          {/* Avatar */}
          <span className="w-7 h-7 rounded-full bg-primary-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
            {initials}
          </span>
          <span className="text-sm font-medium text-gray-700 hidden sm:block truncate max-w-[160px]">
            {fullName}
          </span>
          <svg
            className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {/* Dropdown */}
        {menuOpen && (
          <div className="absolute right-0 mt-1 w-56 rounded-lg bg-white shadow-lg ring-1 ring-gray-200 z-50 overflow-hidden">
            {/* User info */}
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="text-xs text-gray-500">Signed in as</p>
              <p className="text-sm font-medium text-gray-900 truncate">{user?.email}</p>
              {user && (
                <span className="inline-flex items-center mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-primary-50 text-primary-700">
                  {user.role}
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="py-1">
              <button
                type="button"
                className="flex items-center w-full gap-2.5 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                onClick={() => {
                  setMenuOpen(false);
                  // Profile page added in a future step
                }}
              >
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                </svg>
                Profile settings
              </button>

              <button
                type="button"
                className="flex items-center w-full gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                onClick={() => void handleLogout()}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                </svg>
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
