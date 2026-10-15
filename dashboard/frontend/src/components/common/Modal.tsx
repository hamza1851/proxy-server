import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils.js';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ReactNode;
  tone?: 'green' | 'cyan' | 'red' | 'amber';
  /** Prevent closing via backdrop / Esc while an action is in flight. */
  locked?: boolean;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

let scrollLocks = 0;

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  icon,
  tone = 'cyan',
  locked = false,
  maxWidth = 'max-w-lg',
  children,
  footer
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Scroll lock (ref-counted so stacked modals don't fight)
  useEffect(() => {
    if (!open) return;
    scrollLocks += 1;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      scrollLocks -= 1;
      if (scrollLocks <= 0) {
        scrollLocks = 0;
        document.body.style.overflow = prev;
      }
    };
  }, [open]);

  // Focus management + Esc + focus trap
  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('[data-autofocus]') || panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first || panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
        if (nodes.length === 0) {
          e.preventDefault();
          return;
        }
        const firstEl = nodes[0];
        const lastEl = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      lastFocus.current?.focus?.();
    };
  }, [open, locked]);

  if (!open) return null;

  const toneCls = {
    green: 'text-cyber-green border-cyber-green/40',
    cyan: 'text-cyber-cyan border-cyber-cyan/40',
    red: 'text-cyber-red border-cyber-red/50',
    amber: 'text-cyber-amber border-cyber-amber/40'
  }[tone];

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
        onClick={() => !locked && onClose()}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-tone={tone === 'green' ? undefined : tone}
        className={cn(
          'cp-panel relative w-full animate-sheetIn flex flex-col outline-none',
          'max-h-[92dvh] sm:max-h-[88dvh] rounded-b-none sm:rounded-b border-b-0 sm:border-b',
          maxWidth
        )}
      >
        <div className="cp-panel-head !flex-nowrap">
          <h2 id={titleId} className={cn('cp-panel-title min-w-0 flex-1', toneCls.split(' ')[0])}>
            {icon}
            <span className="min-w-0 break-words">{title}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={locked}
            aria-label="Close dialog"
            className="cp-btn !min-h-9 !min-w-9 !px-0"
            data-tone="ghost"
            data-size="icon"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto cp-scroll-y flex-1">{children}</div>
        {footer && (
          <div className="px-4 sm:px-5 py-3 border-t border-cyber-line flex flex-col-reverse sm:flex-row sm:justify-end gap-2 cp-safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
