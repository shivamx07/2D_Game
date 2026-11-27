import React from 'react';
import { Logo } from './Logo';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const handleLink = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="no-print bg-[#172238] text-white mt-auto">
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/15">
          <div className="md:col-span-5">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="inline-block mb-4"
              aria-label="wayfare home"
            >
              <Logo inverted />
            </a>
            <p className="text-[14px] leading-relaxed text-[#D9D4CB] max-w-sm">
              Thoughtful intercity coach travel across India. Clear fares, reserved seats, and
              unhurried departures designed around how people actually move.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-sans text-[13px] font-medium text-white mb-4">Travellers</h3>
            <ul className="space-y-2.5 text-[14px] text-[#D9D4CB]">
              <li>
                <a
                  href="/"
                  onClick={(e) => handleLink(e, '/')}
                  className="hover:text-white transition-colors"
                >
                  Plan a journey
                </a>
              </li>
              <li>
                <a
                  href="/my-travels"
                  onClick={(e) => handleLink(e, '/my-travels')}
                  className="hover:text-white transition-colors"
                >
                  My travels
                </a>
              </li>
              <li>
                <a
                  href="/login"
                  onClick={(e) => handleLink(e, '/login')}
                  className="hover:text-white transition-colors"
                >
                  Sign in
                </a>
              </li>
              <li>
                <a
                  href="/register"
                  onClick={(e) => handleLink(e, '/register')}
                  className="hover:text-white transition-colors"
                >
                  Create account
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-sans text-[13px] font-medium text-white mb-4">Operations</h3>
            <ul className="space-y-2.5 text-[14px] text-[#D9D4CB]">
              <li>
                <a
                  href="/admin"
                  onClick={(e) => handleLink(e, '/admin')}
                  className="hover:text-white transition-colors"
                >
                  Administrator portal
                </a>
              </li>
              <li>
                <span className="text-[#D9D4CB]/80">
                  Fare classes: Non-AC (1.00×) · AC Executive (1.12×) · Sleeper (1.28×)
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[#D9D4CB]/80">
          <p>© {new Date().getFullYear()} WAYFARE Travel Services. All rights reserved.</p>
          <p>Prices shown in Indian Rupees (INR).</p>
        </div>
      </div>
    </footer>
  );
}
