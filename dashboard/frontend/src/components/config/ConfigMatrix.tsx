import React, { useEffect, useState } from 'react';
import { Sliders, Search, Plus, Edit2, Trash2, Copy, Check, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { Modal } from '../common/Modal.js';
import { useToast } from '../common/Toast.js';
import { SystemConfigItem, IntegrationStatus } from '../../types/index.js';
import { PasswordPanel } from './PasswordPanel.js';
import { ApiClient } from '../../services/apiClient.js';
import { copyText, cn } from '../../lib/utils.js';

type Category = SystemConfigItem['category'];
type CategoryFilter = 'ALL' | Category;

const CATEGORIES: Category[] = ['Network', 'WireGuard', 'DNS', 'Security', 'System', 'General'];
const FILTERS: CategoryFilter[] = ['ALL', ...CATEGORIES];
const KEY_RE = /^[A-Z][A-Z0-9_]{1,63}$/;
const MASK = '••••••••••••';

/* ------------------------------------------------------------------ */
/* Add / Edit directive modal                                           */
/* ------------------------------------------------------------------ */
interface DirectiveModalProps {
  mode: 'add' | 'edit';
  item: SystemConfigItem | null;
  existingKeys: string[];
  onClose: () => void;
}

const DirectiveModal: React.FC<DirectiveModalProps> = ({ mode, item, existingKeys, onClose }) => {
  const { saveConfig } = useDashboard();
  const [key, setKey] = useState(item?.key ?? '');
  const [value, setValue] = useState(item?.value ?? '');
  const [category, setCategory] = useState<Category>(item?.category ?? 'General');
  const [description, setDescription] = useState(item?.description ?? '');
  const [isSecret, setIsSecret] = useState(Boolean(item?.isSecret));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isEdit = mode === 'edit';
  const locked = Boolean(item?.isSystem);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanKey = (isEdit ? item!.key : key.trim().toUpperCase());
    if (!isEdit) {
      if (!KEY_RE.test(cleanKey)) {
        setError('Key must be UPPER_SNAKE_CASE (letters, digits, underscores; starts with a letter).');
        return;
      }
      if (existingKeys.includes(cleanKey)) {
        setError(`${cleanKey} already exists — edit the existing directive instead.`);
        return;
      }
    }

    setSaving(true);
    try {
      await saveConfig({
        key: cleanKey,
        value,
        category,
        description: description.trim() || item?.description || 'Operator custom directive',
        isSecret
      });
      onClose(); // saveConfig throws on failure, so we only get here on success
    } catch {
      // error toast already shown by context; keep the dialog open so nothing is lost
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      title={isEdit ? `Modify directive // ${item!.key}` : 'New runtime directive'}
      icon={isEdit ? <Edit2 className="w-4 h-4" aria-hidden /> : <Plus className="w-4 h-4" aria-hidden />}
      footer={
        <>
          <button type="button" className="cp-btn" data-tone="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="directive-form" className="cp-btn" data-tone="cyan" data-variant="solid" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Apply directive' : 'Commit directive'}
          </button>
        </>
      }
    >
      <form id="directive-form" onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div role="alert" className="p-2.5 bg-cyber-red/10 border border-cyber-red/50 rounded-sm text-cyber-red flex items-start gap-2 text-[11px]">
            <ShieldAlert className="w-4 h-4 flex-none mt-px" aria-hidden /> <span>{error}</span>
          </div>
        )}

        {isEdit ? (
          <div>
            <span className="cp-label block mb-1.5">What it does</span>
            <div className="p-2.5 rounded-sm bg-black/30 border border-cyber-line text-cyber-ink/90 text-[11px] leading-relaxed">{item!.description || '—'}</div>
          </div>
        ) : (
          <div>
            <label htmlFor="dir-key" className="cp-label block mb-1.5">
              Directive key
            </label>
            <input
              id="dir-key"
              data-autofocus
              className="cp-input uppercase"
              placeholder="SECONDARY_DNS_SERVER"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(error)}
            />
          </div>
        )}

        <div>
          <label htmlFor="dir-value" className="cp-label block mb-1.5">
            Value
          </label>
          <input
            id="dir-value"
            data-autofocus={isEdit ? true : undefined}
            className="cp-input"
            type={isSecret ? 'password' : 'text'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Enter configuration value…"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        <div>
          <label htmlFor="dir-cat" className="cp-label block mb-1.5">
            Category
          </label>
          <select id="dir-cat" className="cp-input" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {!locked && (
          <div>
            <label htmlFor="dir-desc" className="cp-label block mb-1.5">
              Explanation
            </label>
            <textarea id="dir-desc" rows={2} className="cp-input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this configures, impact, syntax…" />
          </div>
        )}

        {!isEdit && (
          <label className="flex items-center gap-3 min-h-10 cursor-pointer text-[11px] text-cyber-mu">
            <input type="checkbox" checked={isSecret} onChange={(e) => setIsSecret(e.target.checked)} className="w-4 h-4 accent-[#3dffa2]" />
            <Lock className="w-3 h-3 text-cyber-green" aria-hidden /> Sensitive — mask the value in the table
          </label>
        )}
      </form>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* Delete confirmation                                                  */
/* ------------------------------------------------------------------ */
const DeleteModal: React.FC<{ directiveKey: string; onClose: () => void }> = ({ directiveKey, onClose }) => {
  const { deleteConfig } = useDashboard();
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      tone="red"
      title="Delete directive"
      icon={<Trash2 className="w-4 h-4" aria-hidden />}
      footer={
        <>
          <button type="button" className="cp-btn" data-tone="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="cp-btn"
            data-tone="red"
            data-variant="solid"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await deleteConfig(directiveKey);
              setBusy(false);
              onClose();
            }}
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </>
      }
    >
      <p className="text-xs text-cyber-ink/90">
        Permanently remove <span className="text-cyber-red font-bold break-all">{directiveKey}</span>? Anything reading it will fall back to its default.
      </p>
    </Modal>
  );
};

/* ------------------------------------------------------------------ */
/* Guide + live integration checklist                                  */
/* ------------------------------------------------------------------ */
const Guide: React.FC<{ text?: string }> = ({ text }) =>
  text ? (
    <details className="mt-1.5 group">
      <summary className="cursor-pointer text-cyber-cyan text-[11px] select-none list-none flex items-center gap-1">
        <span aria-hidden>▸</span> How to get / set this
      </summary>
      <p className="mt-1 p-2 rounded-sm bg-black/30 border border-cyber-line text-cyber-ink/90 leading-relaxed">{text}</p>
    </details>
  ) : null;

interface Check {
  ok: boolean;
  title: string;
  detail: string;
  guide: string;
}

const IntegrationChecklist: React.FC = () => {
  const [st, setSt] = useState<IntegrationStatus | null>(null);
  const [err, setErr] = useState(false);
  const load = () =>
    ApiClient.getConfigStatus()
      .then((s) => {
        setSt(s);
        setErr(false);
      })
      .catch(() => setErr(true));
  useEffect(() => {
    load();
    const t = window.setInterval(load, 15000);
    return () => window.clearInterval(t);
  }, []);

  if (err) return <p className="text-xs text-cyber-red">Could not read integration status.</p>;
  if (!st) return null;

  const issue = st.adguard.issue;
  const checks: Check[] = [
    {
      ok: st.adguard.ok,
      title: 'AdGuard Home',
      detail: st.adguard.ok ? 'Connected – stats, blocking and clients are live' : issue === 'auth' ? 'Login rejected' : issue === 'setup' ? 'Not set up yet' : 'Unreachable',
      guide:
        'The panel logs in to AdGuard with ADGUARD_USER / ADGUARD_PASS from the .env file next to docker-compose.yml. Choose any username and a long password there, then run `docker compose up -d god-panel` — the panel completes AdGuard\'s first-run wizard with those credentials automatically. If you already set AdGuard up by hand, put the same username/password you created in its wizard (web UI on port 8080) into .env instead.'
    },
    {
      ok: st.wireguard.ok,
      title: 'WireGuard devices',
      detail: st.wireguard.ok ? `${st.wireguard.peers} device(s) found` : 'No devices found',
      guide:
        'Go to Device Ops → "Add device" and give it a name. There is no limit on devices. Then open the QR button in the header to onboard the phone with the WireGuard app. (Devices live in wg-easy; this panel creates them through its API.)'
    },
    {
      ok: st.wgAdmin.ok,
      title: 'Device management',
      detail: st.wgAdmin.ok ? 'Panel can add / remove devices' : 'WG_ADMIN_PASSWORD missing',
      guide: 'Put the plain password you chose for wg-easy in .env as WG_ADMIN_PASSWORD (its bcrypt hash goes in WG_ADMIN_PASSWORD_HASH – setup.sh does both) and restart: docker compose up -d god-panel.'
    },
    {
      ok: st.https.ok,
      title: 'HTTPS (encrypted panel traffic)',
      detail: st.https.ok ? 'This session is encrypted (TLS)' : 'This session is NOT encrypted',
      guide: 'Best: use your own subdomain with a trusted certificate. 1) Add a DNS A record (e.g. proxy.yourdomain.com → server IP) in Cloudflare (free; move your domain\'s nameservers there if needed). 2) Create a Cloudflare API token (My Profile → API Tokens → Create → "Edit zone DNS" template, limited to your zone). 3) In .env set PANEL_DOMAIN=proxy.yourdomain.com, PANEL_TLS_MODE=dns, CLOUDFLARE_API_TOKEN=<token>, then run docker compose up -d --build caddy. No open port 80/443 needed. Without a domain Caddy uses a self-signed certificate: import caddy-data/caddy/pki/authorities/local/root.crt once on each device, otherwise clicking through the browser warning would let a man-in-the-middle swap the certificate.'
    },
    {
      ok: st.vpsIp.ok,
      title: 'Server public IP',
      detail: st.vpsIp.ok ? st.vpsIp.value : 'Not set',
      guide: 'Set VPS_PUBLIC_IP below (and in .env). Find it with `curl -4 ifconfig.me` on the server or in your VPS provider dashboard.'
    },
    {
      ok: st.database.ok,
      title: 'Database (MongoDB)',
      detail: st.database.ok ? 'Connected' : 'Not connected – using local files',
      guide:
        'The bundled mongodb container is used by default (MONGODB_URI in .env can stay empty). For MongoDB Atlas instead: create a free cluster at cloud.mongodb.com → Connect → Drivers → copy the connection string, replace <password>, and set MONGODB_URI in .env. Global custom block domains require the database.'
    },
    {
      ok: st.enforcement.ok,
      title: 'Rule enforcement',
      detail: st.enforcement.ok ? 'Devices, curfews and custom domains are pushed to AdGuard' : 'Disabled (ENFORCE_RULES=false)',
      guide: 'Per-device blocks, bypass, curfew and custom domains only take effect when ENFORCE_RULES is true (default). Remove ENFORCE_RULES=false from .env.'
    },
    {
      ok: st.blockPage.ok,
      title: 'Block screen',
      detail: st.blockPage.ok ? `Blocked sites resolve to ${st.blockPage.ip}` : 'Off – blocked sites just fail to load',
      guide: 'Controlled by BLOCK_PAGE_ENABLED / BLOCK_PAGE_IP below. Only plain http:// sites can show the screen; https:// sites show a certificate warning (still blocked).'
    }
  ];

  return (
    <ul className="grid grid-cols-1 lg:grid-cols-2 gap-2.5" aria-label="Integration status">
      {checks.map((c) => (
        <li key={c.title} className="p-2.5 rounded-sm border border-cyber-line bg-cyber-card/50 text-xs">
          <div className="flex items-center gap-2">
            <span className="cp-led" data-tone={c.ok ? 'green' : 'red'} aria-hidden />
            <span className="font-hud font-bold tracking-wider text-white">{c.title}</span>
            <span className={c.ok ? 'text-cyber-green' : 'text-cyber-red'}>{c.detail}</span>
          </div>
          {!c.ok && <Guide text={c.guide} />}
          {c.ok && <details className="mt-1.5"><summary className="cursor-pointer text-cyber-mu text-[11px] select-none">Setup notes</summary><p className="mt-1 text-cyber-mu leading-relaxed">{c.guide}</p></details>}
        </li>
      ))}
    </ul>
  );
};

/* ------------------------------------------------------------------ */
/* Main                                                                  */
/* ------------------------------------------------------------------ */
export const ConfigMatrix: React.FC = () => {
  const { systemConfigs, playBeep } = useDashboard();
  const toast = useToast();

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<SystemConfigItem | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const q = searchTerm.trim().toLowerCase();
  // never search inside secret values – otherwise typing narrows the list and leaks them
  const filtered = systemConfigs.filter((item) => {
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    if (!q) return true;
    return item.key.toLowerCase().includes(q) || Boolean(item.description?.toLowerCase().includes(q)) || (!item.isSecret && Boolean(item.value?.toLowerCase().includes(q)));
  });

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedKey(key);
      playBeep(900, 0.04);
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 2000);
    } else {
      toast.error('Copy failed — select the value and copy manually.');
    }
  };

  const valueCell = (item: SystemConfigItem) => {
    const show = !item.isSecret || revealed[item.key];
    return (
      <div className="flex items-center gap-1 min-w-0">
        <span className="truncate text-cyber-ink bg-black/30 px-2 py-1 rounded-sm border border-cyber-line flex-1 min-w-0">
          {item.value ? (show ? item.value : MASK) : <span className="text-cyber-dim italic">[UNCONFIGURED]</span>}
        </span>
        {item.isSecret && (
          <button
            type="button"
            onClick={() => setRevealed((p) => ({ ...p, [item.key]: !p[item.key] }))}
            className="p-2 -m-0.5 text-cyber-mu hover:text-white"
            aria-label={`${revealed[item.key] ? 'Hide' : 'Reveal'} ${item.key}`}
            aria-pressed={Boolean(revealed[item.key])}
          >
            {revealed[item.key] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        )}
        {item.value && (
          <button type="button" onClick={() => handleCopy(item.value, item.key)} className="p-2 -m-0.5 text-cyber-mu hover:text-cyber-green" aria-label={`Copy ${item.key}`}>
            {copiedKey === item.key ? <Check className="w-3.5 h-3.5 text-cyber-green" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>
    );
  };

  const actions = (item: SystemConfigItem) => (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        className="cp-btn"
        data-tone="ghost"
        data-size="sm"
        onClick={() => {
          playBeep(850, 0.04);
          setEditing(item);
        }}
        aria-label={`Edit ${item.key}`}
      >
        <Edit2 className="w-3 h-3" aria-hidden /> Edit
      </button>
      {!item.isSystem && (
        <button type="button" className="cp-btn" data-tone="red" data-size="sm" onClick={() => setDeleting(item.key)} aria-label={`Delete ${item.key}`}>
          <Trash2 className="w-3 h-3" aria-hidden />
        </button>
      )}
    </div>
  );

  return (
    <Panel
      title="SYSTEM CONFIG MATRIX"
      icon={<Sliders className="w-4 h-4" />}
      tone="cyan"
      bodyClassName="space-y-4"
    >
      <p className="text-xs text-cyber-mu -mt-1">Every setting below is read by the proxy. Expand a row's guide for where to get the value.</p>

      <PasswordPanel />
      <IntegrationChecklist />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div role="tablist" aria-label="Category filter" className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1 lg:flex-wrap lg:overflow-visible">
          {FILTERS.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={categoryFilter === cat}
              onClick={() => {
                playBeep(800, 0.03);
                setCategoryFilter(cat);
              }}
              className={cn(
                'flex-none text-[10px] font-hud font-bold tracking-[0.12em] px-3 min-h-9 rounded-sm border transition-all',
                categoryFilter === cat ? 'bg-cyber-cyan/15 border-cyber-cyan text-cyber-cyan shadow-[0_0_10px_rgba(77,225,255,0.25)]' : 'bg-black/30 border-cyber-line text-cyber-mu hover:text-white hover:border-cyber-border'
              )}
            >
              {cat.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyber-mu pointer-events-none" aria-hidden />
          <input type="search" placeholder="Search key, description, value…" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="cp-input !pl-9" aria-label="Search directives" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-center py-10 text-cyber-mu text-xs">No configuration directives matching search or category.</p>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto border border-cyber-line rounded-sm">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>Directive</th>
                  <th>Category</th>
                  <th>Value</th>
                  <th>Explanation</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.key}>
                    <td className="whitespace-nowrap">
                      <span className="font-hud font-bold text-cyber-cyan tracking-wider">{item.key}</span>
                      {item.isSystem && (
                        <span className="cp-tag ml-2" title="Core system directive">
                          Core
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="cp-tag" data-tone="cyan">
                        {item.category}
                      </span>
                    </td>
                    <td className="max-w-[300px]">{valueCell(item)}</td>
                    <td className="text-cyber-mu text-[11px] leading-relaxed max-w-md">
                      {item.description || 'No documentation provided.'}
                      <Guide text={item.guide} />
                    </td>
                    <td className="whitespace-nowrap">{actions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="md:hidden space-y-2.5">
            {filtered.map((item) => (
              <li key={item.key} className="p-3 rounded-sm border border-cyber-line bg-cyber-card/50 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-hud font-bold text-cyber-cyan tracking-wider text-[13px] break-all">{item.key}</span>
                  <span className="flex gap-1 flex-none">
                    {item.isSystem && <span className="cp-tag">Core</span>}
                    <span className="cp-tag" data-tone="cyan">
                      {item.category}
                    </span>
                  </span>
                </div>
                {valueCell(item)}
                <p className="text-[11px] text-cyber-mu leading-relaxed">{item.description || 'No documentation provided.'}</p>
                <Guide text={item.guide} />
                {actions(item)}
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && <DirectiveModal mode="edit" item={editing} existingKeys={[]} onClose={() => setEditing(null)} />}
      {deleting && <DeleteModal directiveKey={deleting} onClose={() => setDeleting(null)} />}
    </Panel>
  );
};
