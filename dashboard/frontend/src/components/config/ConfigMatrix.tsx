import React, { useState } from 'react';
import { Sliders, Search, Plus, Edit2, Trash2, Copy, Check, Eye, EyeOff, Lock, ShieldAlert } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { Modal } from '../common/Modal.js';
import { useToast } from '../common/Toast.js';
import { SystemConfigItem } from '../../types/index.js';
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
  const [adding, setAdding] = useState(false);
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
      actions={
        <button
          type="button"
          className="cp-btn"
          data-tone="cyan"
          onClick={() => {
            playBeep(900, 0.05);
            setAdding(true);
          }}
        >
          <Plus className="w-4 h-4" aria-hidden /> Add directive
        </button>
      }
      bodyClassName="space-y-4"
    >
      <p className="text-xs text-cyber-mu -mt-1">Runtime directives persisted in MongoDB. They drive client endpoints, WireGuard profiles and core filtering.</p>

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
                    <td className="text-cyber-mu text-[11px] leading-relaxed max-w-md">{item.description || 'No documentation provided.'}</td>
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
                {actions(item)}
              </li>
            ))}
          </ul>
        </>
      )}

      {adding && <DirectiveModal mode="add" item={null} existingKeys={systemConfigs.map((c) => c.key)} onClose={() => setAdding(false)} />}
      {editing && <DirectiveModal mode="edit" item={editing} existingKeys={[]} onClose={() => setEditing(null)} />}
      {deleting && <DeleteModal directiveKey={deleting} onClose={() => setDeleting(null)} />}
    </Panel>
  );
};
