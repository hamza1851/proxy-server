import React, { useState, useRef, useEffect } from 'react';
import { Terminal, X, CornerDownLeft } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { SERVICE_IDS } from '../../lib/services.js';
import { errMsg } from '../../lib/utils.js';

interface CliTerminalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BANNER = ['CYBER-COMMAND PROXY SHELL v2.5 initialized.', 'Type "help" to display operational directives.'];

export const CliTerminal: React.FC<CliTerminalProps> = ({ isOpen, onClose }) => {
  const { devices, telemetry, blockedServices, toggleKillswitch, toggleDeviceBypass, freezeDevice, toggleUniversalService, refreshAll, playBeep } =
    useDashboard();

  const [input, setInput] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>(BANNER);
  const cmdHistory = useRef<string[]>([]);
  const cursor = useRef<number>(-1);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ block: 'nearest' });
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [history, isOpen]);

  if (!isOpen) return null;

  /** Accepts a device id, exact name, or unique name prefix (case-insensitive). */
  const findDevice = (q: string) => {
    const needle = q.toLowerCase();
    return (
      devices.find((d) => d.id.toLowerCase() === needle) ||
      devices.find((d) => d.name.toLowerCase() === needle) ||
      devices.find((d) => d.ip === q)
    );
  };

  const run = async (raw: string): Promise<string[]> => {
    const parts = raw.split(/\s+/).filter(Boolean);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);
    const out: string[] = [];

    switch (command) {
      case 'help':
        out.push(
          'Directives:',
          '  help                         - List available commands',
          '  status                       - Show killswitch / global block state',
          '  killswitch                   - Toggle global DNS emergency killswitch',
          '  devices                      - Display configured proxy clients',
          '  bypass <device> [0|1]        - Toggle carrier bypass for target',
          '  freeze <device> <mins>       - Enforce curfew lockdown (0 = release)',
          '  block <service_id>           - Toggle universal block (tiktok, instagram, ...)',
          '  services                     - List valid service ids',
          '  refresh                      - Sync telemetry state from proxy core',
          '  clear                        - Clear terminal buffer',
          '<device> may be an id, IP or exact name. ↑/↓ recalls history.'
        );
        break;

      case 'status':
        out.push(
          `  killswitch : ${telemetry?.emergencyKillswitch ? 'ENGAGED' : 'standby'}`,
          `  global blocks (${blockedServices.length}): ${blockedServices.join(', ') || 'none'}`,
          `  data source: ${telemetry?.dataSource === 'offline' ? 'OFFLINE (AdGuard unreachable)' : 'live'}`
        );
        break;

      case 'killswitch':
        await toggleKillswitch();
        out.push('>> Master Killswitch toggle sent.');
        break;

      case 'devices':
        if (devices.length === 0) out.push('No devices registered.');
        devices.forEach((d) => {
          out.push(`  [${d.id}] ${d.name} | IP: ${d.ip} | Bypass: ${d.bypassed ? 'ON' : 'OFF'} | Curfew: ${d.curfew?.active ? 'LOCKED' : 'PASS'}`);
        });
        break;

      case 'services':
        out.push(`  ${SERVICE_IDS.join(', ')}`);
        break;

      case 'bypass': {
        if (args.length < 1) {
          out.push('Usage: bypass <device> [0|1]');
          break;
        }
        const dev = findDevice(args[0]);
        if (!dev) {
          out.push(`Device [${args[0]}] not recognized.`);
          break;
        }
        const flag = args[1];
        if (flag !== undefined && flag !== '0' && flag !== '1') {
          out.push('Flag must be 0 or 1.');
          break;
        }
        const next = flag !== undefined ? flag === '1' : !dev.bypassed;
        await toggleDeviceBypass(dev.id, next);
        out.push(`>> [${dev.name}] bypass → ${next ? 'CARRIER DIRECT' : 'PROXY SHIELD'}`);
        break;
      }

      case 'freeze': {
        if (args.length < 2) {
          out.push('Usage: freeze <device> <minutes>');
          break;
        }
        const dev = findDevice(args[0]);
        const mins = Number(args[1]);
        if (!dev) out.push(`Device [${args[0]}] not recognized.`);
        else if (!Number.isInteger(mins) || mins < 0 || mins > 1440) out.push('Minutes must be an integer between 0 and 1440.');
        else {
          await freezeDevice(dev.id, mins);
          out.push(mins === 0 ? `>> Lockdown released on [${dev.name}].` : `>> Lockdown active on [${dev.name}] for ${mins} minutes.`);
        }
        break;
      }

      case 'block': {
        if (args.length < 1) {
          out.push('Usage: block <service_id>   (see "services")');
          break;
        }
        const id = args[0].toLowerCase();
        if (!SERVICE_IDS.includes(id)) {
          out.push(`Unknown service "${id}". Valid: ${SERVICE_IDS.join(', ')}`);
          break;
        }
        const wasBlocked = blockedServices.includes(id);
        await toggleUniversalService(id);
        out.push(`>> [${id}] ${wasBlocked ? 'released' : 'blocked'} globally.`);
        break;
      }

      case 'refresh':
        await refreshAll();
        out.push('>> Core telemetry re-synced.');
        break;

      default:
        out.push(`Command unrecognized: "${command}". Enter "help" for syntax.`);
    }
    return out;
  };

  const handleCommand = async (cmdStr: string) => {
    const raw = cmdStr.trim();
    if (!raw || busy) return;

    playBeep(1100, 0.04);
    cmdHistory.current = [...cmdHistory.current.filter((c) => c !== raw), raw].slice(-50);
    cursor.current = -1;
    setInput('');

    if (raw.toLowerCase() === 'clear') {
      setHistory([]);
      return;
    }

    setHistory((h) => [...h, `$ ${raw}`]);
    setBusy(true);
    try {
      const lines = await run(raw);
      setHistory((h) => [...h, ...lines]);
    } catch (err) {
      setHistory((h) => [...h, `!! ${errMsg(err)}`]);
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hist = cmdHistory.current;
    if (e.key === 'ArrowUp' && hist.length) {
      e.preventDefault();
      cursor.current = cursor.current < 0 ? hist.length - 1 : Math.max(0, cursor.current - 1);
      setInput(hist[cursor.current]);
    } else if (e.key === 'ArrowDown' && hist.length) {
      e.preventDefault();
      if (cursor.current < 0) return;
      cursor.current += 1;
      if (cursor.current >= hist.length) {
        cursor.current = -1;
        setInput('');
      } else setInput(hist[cursor.current]);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <section aria-label="Operator command shell" className="border-b border-cyber-line bg-black/90 backdrop-blur text-xs relative z-30 animate-fadeIn">
      <div className="max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-8 py-3">
        <div className="flex items-center justify-between pb-2 border-b border-cyber-line">
          <div className="flex items-center gap-2 text-cyber-green font-hud font-bold tracking-[0.14em] text-[11px] min-w-0">
            <Terminal className="w-4 h-4 flex-none" aria-hidden />
            <span className="truncate">OPERATOR SHELL // ROOT</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close command shell" className="text-cyber-mu hover:text-white p-2 -m-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="h-40 sm:h-48 overflow-y-auto cp-scroll-y py-2 space-y-0.5 text-cyber-ink/90 break-words" role="log" aria-live="polite">
          {history.map((line, idx) => (
            <div
              key={idx}
              className={
                line.startsWith('$')
                  ? 'text-cyber-cyan font-bold'
                  : line.startsWith('>>')
                  ? 'text-cyber-green'
                  : line.startsWith('!!')
                  ? 'text-cyber-red'
                  : 'whitespace-pre-wrap'
              }
            >
              {line}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCommand(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-cyber-line"
        >
          <label htmlFor="cli-input" className="text-cyber-green font-bold whitespace-nowrap hidden xs:inline">
            root@cyberproxy:~#
          </label>
          <span className="text-cyber-green font-bold xs:hidden" aria-hidden>
            $
          </span>
          <input
            id="cli-input"
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={busy ? 'executing…' : 'help, status, killswitch, devices…'}
            disabled={busy}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            className="flex-1 min-w-0 bg-transparent text-cyber-cyan outline-none border-none placeholder:text-cyber-dim text-[16px] md:text-xs min-h-10"
          />
          <button type="submit" disabled={busy} aria-label="Run command" className="text-cyber-mu hover:text-cyber-cyan p-2 -m-2">
            <CornerDownLeft className="w-4 h-4" />
          </button>
        </form>
      </div>
    </section>
  );
};
