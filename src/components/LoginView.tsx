import React, { useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { api, setStoredToken } from '../services/api';
import type { UserRecord } from '../types/library';

interface LoginViewProps {
  onSuccess: (user: UserRecord, redirectPath: string) => void;
  onGoToSignUp: () => void;
  sessionNotice?: string | null;
}

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess, onGoToSignUp, sessionNotice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim()) {
      setError('Please enter your username, email, or registration number.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password);
      setStoredToken(res.token);
      onSuccess(res.user, res.redirectPath);
    } catch (err) {
      setError((err as Error).message || 'Sign in failed. Please verify your credentials and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col justify-between">
      <div className="h-1.5 w-full bg-[#0A1931] relative">
        <div className="h-full w-28 bg-[#C8102E]" />
      </div>

      <main className="relative flex-1 flex items-center justify-center px-4 py-12 bg-[url('https://ik.imagekit.io/Muffins/image%20(7).png?updatedAt=1793090973637')] bg-cover bg-center bg-no-repeat before:content-[''] before:absolute before:inset-0 before:bg-[#0A1931]/55 before:backdrop-blur-[1px]">
        <div className="relative z-10 w-full max-w-md bg-white border border-[#DCE1E8] rounded-sm shadow-xl overflow-hidden">
          <div className="bg-[#0A1931] px-7 py-6 text-white border-b border-[#183B65] flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-[#081B4B] ring-1 ring-white/25 shrink-0">
              <img
                src="/assets/aistudio/image_7429e820.png"
                alt="University of Central Punjab Crest"
                className="w-full h-full object-cover scale-[1.16]"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#C8102E] leading-snug">
                UNIVERSITY OF CENTRAL PUNJAB · PUNJAB GROUP OF COLLEGES
              </p>
              <p className="text-[11px] font-medium tracking-wider uppercase text-slate-300 mt-0.5">
                BAHAWALPUR CAMPUS
              </p>
              <div className="h-px w-10 bg-white/25 my-2.5" />
              <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                UCP–PGC LIBRARY SERVICES PORTAL
              </h1>
            </div>
          </div>

          <div className="p-8 space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-[#0A1931]">Sign in to your institutional account.</h2>
            </div>

            {sessionNotice && !error && (
              <div
                role="status"
                className="border border-[#183B65]/25 bg-[#183B65]/5 text-[#0A1931] text-xs px-3.5 py-2.5 rounded-sm"
              >
                {sessionNotice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="border border-[#C8102E]/30 bg-[#C8102E]/5 text-[#9B0C23] text-xs px-3.5 py-2.5 rounded-sm"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-username" className="block text-xs font-medium text-[#1E293B]">
                  Username, Email, or Registration Number
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B] focus:outline-none focus:border-[#183B65] focus:ring-2 focus:ring-[#183B65]/15"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-[#1E293B]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#737D8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B] focus:outline-none focus:border-[#183B65] focus:ring-2 focus:ring-[#183B65]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737D8A] hover:text-[#0A1931]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#0A1931] hover:bg-[#183B65] disabled:opacity-60 text-white text-sm font-medium rounded-sm transition-colors cursor-pointer"
              >
                {submitting ? 'Authenticating...' : 'Secure Sign In'}
              </button>
            </form>

            <div className="text-center">
              <button
                type="button"
                onClick={onGoToSignUp}
                className="text-xs font-medium text-[#183B65] hover:text-[#0A1931] underline cursor-pointer"
              >
                New UCP or PGC member? Sign Up
              </button>
            </div>

            <div className="border-t border-[#EEF1F5] pt-4 text-center">
              <p className="text-[11px] font-medium text-[#737D8A]">
                Authorized Users Only | UCP–PGC Library Services Portal
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
