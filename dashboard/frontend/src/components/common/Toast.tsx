import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  push: (message: string, tone?: ToastTone) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONE = {
  success: { icon: CheckCircle2, cls: 'border-cyber-green/50 text-cyber-green', led: 'bg-cyber-green' },
  error: { icon: AlertTriangle, cls: 'border-cyber-red/60 text-cyber-red', led: 'bg-cyber-red' },
  info: { icon: Info, cls: 'border-cyber-cyan/50 text-cyber-cyan', led: 'bg-cyber-cyan' }
} as const;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
    const handle = timers.current.get(id);
    if (handle) {
      window.clearTimeout(handle);
      timers.current.delete(id);
    }
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = ++idRef.current;
      setItems((prev) => [...prev.slice(-3), { id, tone, message }]);
      const handle = window.setTimeout(() => dismiss(id), tone === 'error' ? 6500 : 3500);
      timers.current.set(id, handle);
    },
    [dismiss]
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((h) => window.clearTimeout(h));
      map.clear();
    };
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      push,
      success: (m) => push(m, 'success'),
      error: (m) => push(m, 'error'),
      info: (m) => push(m, 'info')
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="fixed z-[120] right-3 left-3 sm:left-auto sm:w-[360px] bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-5 flex flex-col gap-2 pointer-events-none"
        aria-live="polite"
        aria-atomic="false"
      >
        {items.map((t) => {
          const { icon: Icon, cls, led } = TONE[t.tone];
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto flex items-start gap-3 px-3.5 py-3 bg-cyber-panel/95 backdrop-blur border rounded animate-toastIn shadow-[0_12px_30px_-10px_rgba(0,0,0,0.9)]',
                cls
              )}
            >
              <span className={cn('mt-1.5 w-1.5 h-1.5 rounded-full flex-none', led)} aria-hidden />
              <Icon className="w-4 h-4 mt-0.5 flex-none" aria-hidden />
              <p className="flex-1 text-xs text-cyber-ink break-words">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-cyber-mu hover:text-cyber-ink -m-1.5 p-1.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
};
