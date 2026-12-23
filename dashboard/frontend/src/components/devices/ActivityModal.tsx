import React, { useEffect, useMemo, useState } from 'react';
import { AppWindow, ChartColumn, Globe } from 'lucide-react';
import { ApiClient } from '../../services/apiClient.js';
import { Modal } from '../common/Modal.js';
import { Panel } from '../common/Panel.js';
import { StatCard } from '../common/StatCard.js';
import { ActivityItem, ActivityTally, Device, DeviceActivity } from '../../types/index.js';
import { cn, errMsg, formatNumber, timeAgo } from '../../lib/utils.js';

type Range = 'day' | 'week';

const RANGES: { id: Range; label: string }[] = [
  { id: 'day', label: 'Last 24 hours' },
  { id: 'week', label: 'Last 7 days' }
];

const CATEGORY_LABELS: Record<string, string> = {
  ads: 'Ads & trackers',
  ai: 'AI assistants',
  dating: 'Dating',
  finance: 'Finance',
  food: 'Food delivery',
  gambling: 'Gambling',
  gaming: 'Gaming',
  hosting: 'File sharing',
  messenger: 'Messaging & calls',
  privacy: 'VPN & privacy',
  shopping: 'Shopping',
  social_network: 'Social media',
  streaming: 'Video & music',
  system: 'Phone & system',
  web: 'Other websites'
};
const categoryLabel = (id: string): string => CATEGORY_LABELS[id] || id.replace(/_/g, ' ');

/** Mostly automatic traffic: listed as categories, but kept out of the overall "most visited" lists. */
const BACKGROUND_CATEGORIES = ['ads', 'system'];
const TOP_ITEMS = 10;

/** Chart fills, darker than the HUD accents so they pass the contrast and colour-blind checks on the panel surface. */
const ALLOWED = '#1f9fc0';
const BLOCKED = '#e0405c';

interface Bucket extends ActivityTally {
  start: Date;
}

/** Local hours (24) or local calendar days (7), oldest first; the last one is still running. */
const emptyBuckets = (range: Range): Bucket[] => {
  const now = new Date();
  return Array.from({ length: range === 'day' ? 24 : 7 }, (_, i) => ({
    start:
      range === 'day'
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - 23 + i)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i),
    count: 0,
    blocked: 0
  }));
};

const fillBuckets = (range: Range, timeline: DeviceActivity['timeline']): Bucket[] => {
  const buckets = emptyBuckets(range);
  for (const point of timeline) {
    const bucket = buckets.filter((b) => b.start.getTime() <= point.start).pop();
    if (!bucket) continue;
    bucket.count += point.count;
    bucket.blocked += point.blocked;
  }
  return buckets;
};

const bucketLabel = (range: Range, start: Date): string =>
  start.toLocaleString(undefined, range === 'day' ? { hour: 'numeric' } : { weekday: 'short', day: 'numeric' });

/** Round axis maximum: 1, 2 or 5 times a power of ten. */
const niceMax = (max: number): number => {
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  return ([1, 2, 5, 10].find((m) => m * power >= max) || 10) * power;
};

const ActivityChart: React.FC<{ range: Range; buckets: Bucket[] }> = ({ range, buckets }) => {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...buckets.map((b) => b.count)));
  const labelEvery = range === 'day' ? 4 : 1;
  const shown = active === null ? null : buckets[active];

  return (
    <>
      <div className="flex flex-wrap gap-4 text-[11px] text-cyber-mu mb-4">
        {[['Allowed', ALLOWED], ['Blocked', BLOCKED]].map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} aria-hidden /> {label}
          </span>
        ))}
      </div>
      <div className="flex gap-2 text-[10px] text-cyber-mu tabular">
        <div className="h-[calc(10rem+15px)] -my-[7.5px] leading-[15px] flex flex-col justify-between text-right" aria-hidden>
          <span>{formatNumber(max)}</span>
          <span>{formatNumber(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative flex-1 min-w-0">
          <div className="absolute inset-x-0 top-0 h-40 flex flex-col justify-between pointer-events-none" aria-hidden>
            {[0, 1, 2].map((line) => <span key={line} className="border-t border-cyber-line" />)}
          </div>
          <div className="relative flex" onMouseLeave={() => setActive(null)}>
            {buckets.map((b, i) => (
              <div key={b.start.getTime()} className="flex-1 min-w-0">
                <div
                  role="img"
                  tabIndex={0}
                  aria-label={`${bucketLabel(range, b.start)}: ${b.count - b.blocked} allowed, ${b.blocked} blocked`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className={cn('h-40 px-px flex flex-col items-center justify-end gap-0.5 transition-opacity', active !== null && active !== i && 'opacity-50')}
                >
                  {b.blocked > 0 && <span className="w-full max-w-6 rounded-t" style={{ height: `${(b.blocked / max) * 100}%`, background: BLOCKED }} />}
                  {b.count > b.blocked && (
                    <span className={cn('w-full max-w-6', b.blocked === 0 && 'rounded-t')} style={{ height: `${((b.count - b.blocked) / max) * 100}%`, background: ALLOWED }} />
                  )}
                </div>
                <div className="h-5 pt-1.5 text-center whitespace-nowrap" aria-hidden>{i % labelEvery === 0 && (range === 'day' ? bucketLabel(range, b.start) : b.start.toLocaleString(undefined, { weekday: 'short' }))}</div>
              </div>
            ))}
          </div>
          {shown && active !== null && (
            <div
              className="absolute top-0 z-10 pointer-events-none bg-cyber-deep border border-cyber-border rounded-sm px-2.5 py-1.5 text-[11px] whitespace-nowrap"
              style={active < buckets.length / 2 ? { left: `${((active + 1) / buckets.length) * 100}%` } : { right: `${(1 - active / buckets.length) * 100}%` }}
              aria-hidden
            >
              <div className="text-cyber-mu mb-0.5">{bucketLabel(range, shown.start)}</div>
              <div><span className="text-white font-bold">{formatNumber(shown.count - shown.blocked)}</span> allowed</div>
              <div><span className="text-white font-bold">{formatNumber(shown.blocked)}</span> blocked</div>
            </div>
          )}
        </div>
      </div>
      <details className="mt-2 text-[11px] text-cyber-mu">
        <summary className="cursor-pointer w-fit">View as table</summary>
        <table className="cp-table mt-2">
          <thead><tr><th scope="col">Time</th><th scope="col">Allowed</th><th scope="col">Blocked</th></tr></thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.start.getTime()}><td>{bucketLabel(range, b.start)}</td><td className="tabular">{formatNumber(b.count - b.blocked)}</td><td className="tabular">{formatNumber(b.blocked)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
};

const BarRow: React.FC<{ label: string; tally: ActivityTally; max: number }> = ({ label, tally, max }) => (
  <>
    <span className="flex justify-between gap-3 text-xs mb-1">
      <span className="truncate text-cyber-ink" title={label}>{label}</span>
      <span className="flex-none tabular text-white">
        {tally.blocked > 0 && <span className="text-cyber-mu mr-2">{tally.blocked === tally.count ? 'all blocked' : `${formatNumber(tally.blocked)} blocked`}</span>}
        {formatNumber(tally.count)}
      </span>
    </span>
    <span className="flex gap-0.5 h-1.5" aria-hidden>
      {tally.count > tally.blocked && <span className={cn(tally.blocked === 0 && 'rounded-r')} style={{ width: `${((tally.count - tally.blocked) / max) * 100}%`, background: ALLOWED }} />}
      {tally.blocked > 0 && <span className="rounded-r" style={{ width: `${(tally.blocked / max) * 100}%`, background: BLOCKED }} />}
    </span>
  </>
);

const TopList: React.FC<{ title: string; icon: React.ReactNode; items: ActivityItem[]; empty: string }> = ({ title, icon, items, empty }) => (
  <Panel title={title} icon={icon} tone="cyan">
    {items.length === 0 ? (
      <p className="text-xs text-cyber-mu py-4 text-center">{empty}</p>
    ) : (
      <ol className="space-y-3">
        {items.map((item) => <li key={`${item.category}|${item.name}`}><BarRow label={item.name} tally={item} max={items[0].count} /></li>)}
      </ol>
    )}
  </Panel>
);

export const ActivityModal: React.FC<{ device: Device; onClose: () => void }> = ({ device, onClose }) => {
  const [range, setRange] = useState<Range>('day');
  const [category, setCategory] = useState<string | null>(null);
  /** Kept with its range, so the old chart stays correct while the next range loads. */
  const [loaded, setLoaded] = useState<{ range: Range; activity: DeviceActivity } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stale = false;
    setError('');
    ApiClient.getDeviceActivity(device.id, emptyBuckets(range)[0].start)
      .then((activity) => !stale && setLoaded({ range, activity }))
      .catch((err) => !stale && setError(errMsg(err, 'Could not load activity')));
    return () => {
      stale = true;
    };
  }, [device.id, range, attempt]);

  const buckets = useMemo(() => loaded && fillBuckets(loaded.range, loaded.activity.timeline), [loaded]);
  const loading = loaded?.range !== range && !error;
  // after a failed load, the other range's numbers must not stand in for this one
  const activity = loaded?.range === range || loading ? loaded?.activity : undefined;
  // a category picked in one range may not exist in the other
  const selected = activity?.categories.some((c) => c.id === category) ? category : null;
  const top = (kind: ActivityItem['kind']): ActivityItem[] =>
    (activity?.items || []).filter((i) => i.kind === kind && (selected ? i.category === selected : !BACKGROUND_CATEGORIES.includes(i.category))).slice(0, TOP_ITEMS);
  const topApp = activity?.items.find((i) => i.kind === 'app');
  const suffix = selected ? ` · ${categoryLabel(selected)}` : '';

  return (
    <Modal open onClose={onClose} title={`Internet activity: ${device.name}`} icon={<ChartColumn className="w-4 h-4" aria-hidden />} maxWidth="max-w-5xl">
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Time range">
        {RANGES.map((r) => (
          <button key={r.id} type="button" className="cp-btn" data-size="sm" data-tone={range === r.id ? 'cyan' : 'ghost'} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-cyber-red mb-4">
          {error}
          <button type="button" className="cp-btn" data-size="sm" data-tone="ghost" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}
      {!activity && !error && <p role="status" className="text-xs text-cyber-mu py-16 text-center">Loading activity… The first load after a restart can take about 10 seconds.</p>}

      {loaded && activity && buckets && (
        <div className={cn('space-y-4 transition-opacity', loading && 'opacity-50')} aria-busy={loading}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Lookups" value={formatNumber(activity.total)} />
            <StatCard label="Blocked" value={formatNumber(activity.blocked)} subValue={activity.total ? `${Math.round((activity.blocked / activity.total) * 100)}% of lookups` : undefined} variant="danger" />
            <StatCard label="Top app" value={topApp?.name || '—'} subValue={topApp && `${formatNumber(topApp.count)} lookups`} />
            <StatCard label="Last activity" value={timeAgo(activity.lastSeen)} subValue={activity.lastSeen ? new Date(activity.lastSeen).toLocaleString() : 'Nothing in the last 7 days'} />
          </div>

          {activity.total === 0 ? (
            <p className="text-xs text-cyber-mu py-10 text-center">No internet activity from {device.name} in this period.</p>
          ) : (
            <>
              <Panel title="Activity over time" tone="cyan"><ActivityChart range={loaded.range} buckets={buckets} /></Panel>

              <Panel
                title="Categories"
                tone="cyan"
                actions={selected && <button type="button" className="cp-btn" data-size="sm" data-tone="ghost" onClick={() => setCategory(null)}>Show all</button>}
              >
                <p className="text-[11px] text-cyber-mu mb-3 -mt-1">Pick a category to filter the lists below.</p>
                <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1">
                  {activity.categories.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-pressed={selected === c.id}
                        onClick={() => setCategory(selected === c.id ? null : c.id)}
                        className={cn('block w-full text-left p-2 rounded-sm border', selected === c.id ? 'border-cyber-cyan bg-cyber-raise' : 'border-transparent hover:bg-cyber-raise')}
                      >
                        <BarRow label={categoryLabel(c.id)} tally={c} max={activity.categories[0].count} />
                      </button>
                    </li>
                  ))}
                </ul>
              </Panel>

              <div className="grid lg:grid-cols-2 gap-4">
                <TopList title={`Top apps${suffix}`} icon={<AppWindow className="w-4 h-4" />} items={top('app')} empty="No known apps here." />
                <TopList title={`Top websites${suffix}`} icon={<Globe className="w-4 h-4" />} items={top('site')} empty="No other websites here." />
              </div>
            </>
          )}
          <p className="text-[11px] text-cyber-mu">
            Counts are DNS lookups, not visits or screen time: apps also look up addresses in the background. Ads and phone system traffic are left out of the top lists unless you pick their category.
          </p>
        </div>
      )}
    </Modal>
  );
};
