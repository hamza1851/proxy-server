import React, { useRef, useState } from 'react';
import { ShieldAlert, KeyRound, Terminal, ChevronRight, Lock, Eye, EyeOff } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { MatrixCanvas } from '../common/MatrixCanvas.js';
import { CrtOverlay } from '../common/CrtOverlay.js';
import { errMsg } from '../../lib/utils.js';

const BOOT = ['> link: secure channel established', '> awaiting operator credentials…'];

export const LoginView: React.FC = () => {
  const { login, playBeep } = useDashboard();
  const [username, setUsername] = useState<string>('admin');
  const [password, setPassword] = useState<string>('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const pwRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    playBeep(900, 0.05);

    try {
      const res = await login(username.trim(), password);
      if (!res.success) {
        setError(res.error || 'Authentication denied. Verify operator ID and access key.');
        setShakeKey((k) => k + 1);
        setPassword('');
        pwRef.current?.focus();
      }
    } catch (err) {
      setError(errMsg(err, 'Access denied: invalid credentials'));
      setShakeKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen min-h-[100dvh] flex items-center justify-center p-4 bg-cyber-bg overflow-hidden">
      <MatrixCanvas />
      <CrtOverlay />

      <main className="relative z-10 w-full max-w-md">
        <div className="cp-panel p-6 sm:p-8 shadow-[0_0_60px_-10px_rgba(61,255,162,0.25)]">
          <div className="text-center mb-6">
            <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-full bg-cyber-green/10 border border-cyber-green/40 text-cyber-green mb-4">
              <span className="absolute inset-0 rounded-full border border-cyber-green/40 animate-ping" aria-hidden />
              <ShieldAlert className="w-8 h-8 relative" aria-hidden />
            </div>
            <h1 className="font-hud font-bold text-2xl tracking-[0.18em] text-white animate-glitch">
              CYBER<span className="text-cyber-green">PROXY</span>
            </h1>
            <p className="text-[11px] text-cyber-mu mt-1.5 flex items-center justify-center gap-1.5 tracking-[0.14em]">
              <Lock className="w-3 h-3" aria-hidden /> OPERATOR ACCESS LEVEL 0 REQUIRED
            </p>
          </div>

          <div className="mb-5 text-[11px] text-cyber-green/80 space-y-0.5" aria-hidden>
            {BOOT.map((l) => (
              <div key={l}>{l}</div>
            ))}
          </div>

          {error && (
            <div key={shakeKey} role="alert" className="mb-4 p-3 bg-cyber-red/10 border border-cyber-red/60 rounded-sm text-xs text-cyber-red flex items-start gap-2 animate-shake">
              <ShieldAlert className="w-4 h-4 flex-none mt-px" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="op-user" className="cp-label flex items-center gap-1.5 mb-1.5">
                <Terminal className="w-3.5 h-3.5 text-cyber-cyan" aria-hidden /> Operator ID
              </label>
              <input
                id="op-user"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="cp-input !min-h-11 tracking-wider"
              />
            </div>

            <div>
              <label htmlFor="op-pass" className="cp-label flex items-center gap-1.5 mb-1.5">
                <KeyRound className="w-3.5 h-3.5 text-cyber-green" aria-hidden /> Access key
              </label>
              <div className="relative">
                <input
                  id="op-pass"
                  ref={pwRef}
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                  className="cp-input !min-h-11 tracking-wider pr-11"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-0 top-0 h-full w-11 flex items-center justify-center text-cyber-mu hover:text-white"
                  aria-label={showPw ? 'Hide access key' : 'Show access key'}
                  aria-pressed={showPw}
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting || !password} className="cp-btn w-full !min-h-12 mt-2" data-variant="solid">
              {submitting ? 'Authenticating…' : (
                <>
                  Initialize terminal link <ChevronRight className="w-4 h-4" aria-hidden />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 pt-4 border-t border-cyber-line text-center text-[10px] text-cyber-dim">
            Credentials are set in <code className="text-cyber-cyan">.env</code> (PANEL_ADMIN_USER / PANEL_ADMIN_PASSWORD)
          </p>
        </div>
      </main>
    </div>
  );
};
