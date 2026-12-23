import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, Clock, ShieldAlert } from 'lucide-react';
import { Modal } from '../common/Modal.js';

interface PurgeConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  targetName: string;
  timeframeLabel: string;
  isTotalWipe: boolean;
  isExecuting: boolean;
  recordEstimate?: number;
}

const GATE_WORD = 'PURGE';

export const PurgeConfirmModal: React.FC<PurgeConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  targetName,
  timeframeLabel,
  isTotalWipe,
  isExecuting,
  recordEstimate
}) => {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!isOpen) setTyped('');
  }, [isOpen]);

  // A complete wipe is irreversible – make the operator type the word.
  const gated = isTotalWipe && typed.trim().toUpperCase() !== GATE_WORD;

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      locked={isExecuting}
      tone="red"
      title="Confirm telemetry purge"
      icon={<ShieldAlert className="w-4 h-4 animate-led" aria-hidden />}
      footer={
        <>
          <button type="button" className="cp-btn" data-tone="ghost" onClick={onClose} disabled={isExecuting}>
            Abort
          </button>
          <button type="button" className="cp-btn" data-tone="red" data-variant="solid" onClick={() => void onConfirm()} disabled={isExecuting || gated}>
            {isExecuting ? (
              <>
                <Clock className="w-3.5 h-3.5 animate-spin" aria-hidden /> Purging…
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden /> Confirm &amp; drop data
              </>
            )}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <dl className="p-3 bg-black/30 rounded-sm border border-cyber-line space-y-2">
          <div className="flex justify-between gap-4">
            <dt className="text-cyber-mu flex-none">Target scope</dt>
            <dd className="text-white font-bold text-right break-words min-w-0">{targetName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-cyber-mu flex-none">Horizon</dt>
            <dd className="text-cyber-cyan font-bold text-right min-w-0">{timeframeLabel}</dd>
          </div>
          {recordEstimate !== undefined && (
            <div className="flex justify-between gap-4">
              <dt className="text-cyber-mu flex-none">Panel records in target</dt>
              <dd className="text-cyber-amber font-bold tabular">{recordEstimate.toLocaleString()}</dd>
            </div>
          )}
        </dl>

        <div role="alert" className="p-3 bg-cyber-red/10 border border-cyber-red/50 rounded-sm flex items-start gap-3 text-cyber-red leading-relaxed">
          <AlertTriangle className="w-5 h-5 flex-none mt-0.5" aria-hidden />
          <div>
            <p className="font-bold mb-1">{isTotalWipe ? 'IRREVERSIBLE COMPLETE DATA PURGE' : 'PERMANENT RETENTION EXPIRY CLEANUP'}</p>
            <p className="text-cyber-ink/80">Permanently drops matching DNS query logs from the panel&apos;s database and from AdGuard Home&apos;s own log. This cannot be rolled back.</p>
          </div>
        </div>

        {isTotalWipe && (
          <div>
            <label htmlFor="purge-gate" className="cp-label block mb-1.5">
              Type <span className="text-cyber-red">{GATE_WORD}</span> to unlock
            </label>
            <input
              id="purge-gate"
              data-autofocus
              className="cp-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={isExecuting}
              placeholder={GATE_WORD}
            />
          </div>
        )}
      </div>
    </Modal>
  );
};
