import React, { useState } from 'react';
import { KeyRound, Eye, EyeOff, Copy, Check, Wand2 } from 'lucide-react';
import { Panel } from '../common/Panel.js';
import { useToast } from '../common/Toast.js';
import { ApiClient } from '../../services/apiClient.js';
import { copyText, errMsg } from '../../lib/utils.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+?';

/** Cryptographically random password (rejection sampling → no modulo bias). 28 chars ≈ 170 bits. */
export const generatePassword = (len = 28): string => {
  const limit = 256 - (256 % ALPHABET.length);
  let out = '';
  while (out.length < len) {
    const buf = crypto.getRandomValues(new Uint8Array(len * 2));
    for (const b of buf) {
      if (b < limit && out.length < len) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
};

export const PasswordPanel: React.FC = () => {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const mismatch = confirm !== '' && confirm !== next;
  const tooShort = next !== '' && next.length < 12;
  const canSave = current && next.length >= 12 && next === confirm && !busy;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setBusy(true);
    try {
      await ApiClient.changePassword(current, next);
      toast.success('Password changed. Other sessions were signed out.');
      setCurrent('');
      setNext('');
      setConfirm('');
      setShow(false);
    } catch (err) {
      toast.error(errMsg(err, 'Could not change password'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="OPERATOR PASSWORD" tone="amber" icon={<KeyRound className="w-4 h-4" />}>
      <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs" noValidate>
        <label className="block">
          <span className="cp-label block mb-1">Current password</span>
          <input className="cp-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block">
          <span className="cp-label block mb-1">New password (min 12)</span>
          <input className="cp-input" type={show ? 'text' : 'password'} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} aria-invalid={tooShort} />
        </label>
        <label className="block">
          <span className="cp-label block mb-1">Confirm new password</span>
          <input className="cp-input" type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={mismatch} />
        </label>

        <div className="lg:col-span-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="cp-btn"
            data-tone="cyan"
            onClick={() => {
              const p = generatePassword();
              setNext(p);
              setConfirm(p);
              setShow(true);
              setCopied(false);
            }}
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden /> Generate strong password
          </button>
          <button type="button" className="cp-btn" data-tone="ghost" onClick={() => setShow((s) => !s)} aria-pressed={show}>
            {show ? <EyeOff className="w-3.5 h-3.5" aria-hidden /> : <Eye className="w-3.5 h-3.5" aria-hidden />} {show ? 'Hide' : 'Show'}
          </button>
          <button
            type="button"
            className="cp-btn"
            data-tone="ghost"
            disabled={!next}
            onClick={async () => {
              if (await copyText(next)) {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              } else toast.error('Copy failed — select the text and copy it manually.');
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden /> : <Copy className="w-3.5 h-3.5" aria-hidden />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="submit" className="cp-btn ml-auto" data-tone="amber" data-variant="solid" disabled={!canSave}>
            {busy ? 'Saving…' : 'Change password'}
          </button>
        </div>
        <p className={`lg:col-span-3 text-[11px] ${mismatch || tooShort ? 'text-cyber-red' : 'text-cyber-mu'}`}>
          {mismatch ? 'Passwords do not match.' : tooShort ? 'At least 12 characters.' : 'Stored only as a salted bcrypt hash (cost 12) – never in plain text. Save a generated password in your password manager before submitting. Changing it signs out every other session.'}
        </p>
      </form>
    </Panel>
  );
};
