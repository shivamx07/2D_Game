import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

interface AuthPageProps {
  mode: 'login' | 'register';
  queryString: string;
  onNavigate: (path: string) => void;
}

const AUTH_IMAGE = '/src/assets/images/route_rajasthan_heritage_1795440935974.jpg';

export function AuthPage({ mode, queryString, onNavigate }: AuthPageProps) {
  const { login, register } = useAuth();
  const nextParam = new URLSearchParams(queryString).get('next');
  const safeNext = nextParam && nextParam.startsWith('/') ? nextParam : null;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const authenticatedUser =
        mode === 'register'
          ? await register({
              fullName: fullName.trim(),
              email: email.trim(),
              password,
              confirmPassword,
            })
          : await login(email.trim(), password);

      if (safeNext) {
        onNavigate(safeNext);
      } else if (authenticatedUser.role === 'admin') {
        onNavigate('/admin');
      } else {
        onNavigate('/my-travels');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to complete request.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchModePath = () => {
    const base = mode === 'login' ? '/register' : '/login';
    return safeNext ? `${base}?next=${encodeURIComponent(safeNext)}` : base;
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 sm:py-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-stretch">
        {/* Left editorial column */}
        <div className="lg:col-span-6 flex flex-col justify-between">
          <div>
            <h1 className="font-serif text-[40px] sm:text-[52px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238] [text-wrap:balance]">
              Make room for <span className="text-[#C87566]">the journey.</span>
            </h1>
            <p className="mt-5 text-[16px] leading-[1.65] text-[#77736F] max-w-md">
              Every trip begins with a little room to explore. Create your account and make every
              journey easier.
            </p>
          </div>

          <div className="mt-10 overflow-hidden rounded-lg border border-[#D9D4CB] bg-[#EBE8E1]">
            {!imgFailed ? (
              <img
                src={AUTH_IMAGE}
                alt="Sunlit sandstone arches along a Rajasthan heritage corridor"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full aspect-[4/3] object-cover"
              />
            ) : (
              <div className="w-full aspect-[4/3] bg-[#172238] text-[#F7F5F0] flex items-center justify-center font-serif text-xl">
                wayfare
              </div>
            )}
          </div>
        </div>

        {/* Right form surface */}
        <div className="lg:col-span-6 flex items-center">
          <div className="w-full bg-white border border-[#D9D4CB] rounded-lg p-7 sm:p-10">
            <h2 className="font-serif text-[30px] sm:text-[34px] font-medium text-[#172238]">
              {mode === 'register' ? 'Create your account' : 'Good to see you.'}
            </h2>
            <p className="mt-2 text-[14px] text-[#77736F]">
              {mode === 'register'
                ? 'Register as a passenger to pick seats, store e-tickets, and manage bookings.'
                : 'Sign in with your Wayfare email and password to continue.'}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-6 p-3.5 rounded-md border border-[#C87566] bg-[#C87566]/8 text-[13px] text-[#172238]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Sharma"
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[13px] font-medium text-[#172238] mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[13px] font-medium text-[#172238] mb-1.5"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                  className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 bg-[#C87566] hover:bg-[#b56455] disabled:opacity-60 text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer"
              >
                {submitting
                  ? mode === 'register'
                    ? 'Creating account…'
                    : 'Signing in…'
                  : mode === 'register'
                    ? 'Create account'
                    : 'Sign in'}
              </button>
            </form>

            <div className="mt-7 pt-6 border-t border-[#D9D4CB] text-[14px] text-[#77736F] flex items-center justify-between flex-wrap gap-2">
              <span>
                {mode === 'register' ? 'Already have an account?' : 'New to Wayfare?'}
              </span>
              <a
                href={switchModePath()}
                onClick={(e) => {
                  e.preventDefault();
                  setError(null);
                  onNavigate(switchModePath());
                }}
                className="font-medium text-[#172238] hover:text-[#C87566] underline underline-offset-4 transition-colors"
              >
                {mode === 'register' ? 'Sign in instead' : 'Create an account'}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
