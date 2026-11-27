import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../context/AuthContext';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  const handleSignOut = async () => {
    setMobileOpen(false);
    await logout();
    onNavigate('/');
  };

  const isActive = (path: string) => {
    if (path === '/') return currentPath === '/' || currentPath.startsWith('/search');
    return currentPath.startsWith(path);
  };

  return (
    <header className="no-print sticky top-0 z-40 bg-[#F7F5F0]/95 backdrop-blur-sm border-b border-[#D9D4CB]">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="/"
          onClick={(e) => handleLink(e, '/')}
          aria-label="wayfare home"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C87566] rounded-sm"
        >
          <Logo />
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-8 text-[14px] font-medium">
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className={`whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 ${
              isActive('/')
                ? 'text-[#172238] border-b border-[#C87566]'
                : 'text-[#77736F] hover:text-[#172238]'
            }`}
          >
            Plan a journey
          </a>
          <a
            href="/my-travels"
            onClick={(e) => handleLink(e, '/my-travels')}
            className={`whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 ${
              isActive('/my-travels')
                ? 'text-[#172238] border-b border-[#C87566]'
                : 'text-[#77736F] hover:text-[#172238]'
            }`}
          >
            My travels
          </a>
          {user?.role === 'admin' && (
            <a
              href="/admin"
              onClick={(e) => handleLink(e, '/admin')}
              className={`whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 ${
                isActive('/admin')
                  ? 'text-[#172238] border-b border-[#C87566]'
                  : 'text-[#77736F] hover:text-[#172238]'
              }`}
            >
              Admin console
            </a>
          )}
          {!user && (
            <a
              href="/login"
              onClick={(e) => handleLink(e, '/login')}
              className={`whitespace-nowrap shrink-0 transition-colors duration-150 pb-0.5 ${
                isActive('/login')
                  ? 'text-[#172238] border-b border-[#C87566]'
                  : 'text-[#77736F] hover:text-[#172238]'
              }`}
            >
              Sign in
            </a>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="hidden md:flex items-center gap-5 shrink-0">
          {user ? (
            <>
              <span className="text-[13px] text-[#77736F] max-w-[160px] truncate">
                {user.fullName}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-[13px] font-medium text-[#172238] border border-[#D9D4CB] bg-white hover:border-[#172238] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign out
              </button>
            </>
          ) : (
            <a
              href="/register"
              onClick={(e) => handleLink(e, '/register')}
              className="px-4 py-2 text-[13px] font-medium text-white bg-[#C87566] hover:bg-[#b56455] rounded-md transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Create account
            </a>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          className="md:hidden p-2.5 text-[#172238] rounded-md hover:bg-[#D9D4CB]/40 transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#D9D4CB] bg-[#F7F5F0] px-5 py-5">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="py-2 text-[15px] font-medium text-[#172238]"
            >
              Plan a journey
            </a>
            <a
              href="/my-travels"
              onClick={(e) => handleLink(e, '/my-travels')}
              className="py-2 text-[15px] font-medium text-[#172238]"
            >
              My travels
            </a>
            {user?.role === 'admin' && (
              <a
                href="/admin"
                onClick={(e) => handleLink(e, '/admin')}
                className="py-2 text-[15px] font-medium text-[#172238]"
              >
                Admin console
              </a>
            )}
            <div className="border-t border-[#D9D4CB] pt-3 mt-1 flex flex-col gap-3">
              {user ? (
                <>
                  <span className="text-[13px] text-[#77736F]">Signed in as {user.fullName}</span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full py-2.5 text-[14px] font-medium text-[#172238] border border-[#D9D4CB] bg-white rounded-md"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <a
                    href="/login"
                    onClick={(e) => handleLink(e, '/login')}
                    className="py-2 text-[15px] font-medium text-[#172238]"
                  >
                    Sign in
                  </a>
                  <a
                    href="/register"
                    onClick={(e) => handleLink(e, '/register')}
                    className="w-full py-2.5 text-center text-[14px] font-medium text-white bg-[#C87566] rounded-md"
                  >
                    Create account
                  </a>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
