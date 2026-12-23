import { CatalogService } from './serviceMap.js';

export interface Tally {
  count: number;
  blocked: number;
}

/** Slot start (epoch ms) → domain → lookups. */
export type ActivitySlots = Map<number, Map<string, Tally>>;

/** Half an hour, so the browser can group slots into local hours and days in timezones like +5:30. */
export const SLOT_MS = 30 * 60 * 1000;
const TOP_PER_CATEGORY = 10;

export interface ActivityTarget {
  name: string;
  kind: 'app' | 'site';
  category: string;
}

export interface ActivitySummary {
  total: number;
  blocked: number;
  timeline: ({ start: number } & Tally)[];
  categories: ({ id: string } & Tally)[];
  items: (ActivityTarget & Tally)[];
}

/** Lookups made by phones and apps on their own, not by someone visiting a site. */
const BACKGROUND: Record<'ads' | 'system', string[]> = {
  ads: [
    '2mdn.net', 'adjust.com', 'adsmoloco.com', 'amazon-adsystem.com', 'app-measurement.com', 'appcenter.ms', 'applovin.com', 'appsflyer.com', 'appsflyersdk.com',
    'branch.io', 'chartboost.com', 'clarity.ms', 'clevertap-prod.com', 'crashlytics.com', 'criteo.com', 'criteo.net', 'doubleclick.net', 'fyber.com',
    'google-analytics.com', 'googleadservices.com', 'googlesyndication.com', 'googletagmanager.com', 'googletagservices.com', 'i18n-pglstatp.com',
    'inmobi.com', 'inmobicdn.net', 'inner-active.mobi', 'liftoff.io', 'mixpanel.com', 'moengage.com', 'moloco.com', 'mtgglobals.com', 'newrelic.com',
    'pangle.io', 'pubnative.net', 'rayjump.com', 'sentry.io', 'statsigapi.net', 'unity3d.com', 'vervegroupinc.net', 'vungle.com'
  ],
  system: [
    '3gppnetwork.org', 'allawnos.com', 'amazonaws.com', 'android.clients.google.com', 'android.com', 'apple.com', 'bixbyllm.com', 'clients.google.com',
    'cloudfront.net', 'dbankcloud.com', 'fastly-edge.com', 'googleapis.com', 'googleusercontent.com', 'gstatic.com', 'gvt1-cn.com', 'gvt1.com', 'gvt2.com',
    'heytapdl.com', 'heytapimg.com', 'heytapmobile.com', 'icloud.com', 'mtalk.google.com', 'ntp.org', 'samsung.com', 'samsungapis.com', 'samsungapps.com',
    'samsungcloud.com', 'samsungiotcloud.com', 'samsungosp.com', 'tizen.org'
  ]
};

/** Common apps AdGuard's catalog does not list. */
const EXTRA_APPS: { name: string; category: string; domains: string[] }[] = [
  { name: 'Flipkart', category: 'shopping', domains: ['flipkart.com', 'flipkart.net', 'flixcart.com'] },
  { name: 'Meesho', category: 'shopping', domains: ['meesho.com', 'meeshoapi.com'] },
  { name: 'BigBasket', category: 'shopping', domains: ['bigbasket.com'] },
  { name: 'Zomato', category: 'food', domains: ['zomato.com'] },
  { name: 'Swiggy', category: 'food', domains: ['swiggy.com', 'swiggy.in'] },
  { name: 'Paytm', category: 'finance', domains: ['paytm.com', 'paytm.in', 'paytmbank.com'] },
  { name: 'PhonePe', category: 'finance', domains: ['phonepe.com'] },
  { name: 'Groww', category: 'finance', domains: ['groww.in', 'growwinfra.in'] },
  { name: 'Truecaller', category: 'messenger', domains: ['truecaller.com', 'truecallerstatic.com'] }
];

/** AdGuard groups that are infrastructure rather than something a person opens. */
const SYSTEM_GROUPS = ['cdn', 'software'];

// shortcut: covers co.uk / com.au / co.in style suffixes only; use the Public Suffix List if other registries get grouped wrongly
const registrableDomain = (host: string): string => {
  const labels = host.split('.');
  const twoPartSuffix = labels.length > 2 && labels[labels.length - 1].length === 2 && /^(ac|co|com|edu|gov|net|nic|org)$/.test(labels[labels.length - 2]);
  return labels.slice(twoPartSuffix ? -3 : -2).join('.');
};

export const buildClassifier = (catalog: CatalogService[]): ((domain: string) => ActivityTarget) => {
  const known = new Map<string, Partial<ActivityTarget> & { category: string }>();
  for (const s of catalog) {
    const system = SYSTEM_GROUPS.includes(s.group_id || '');
    for (const rule of s.rules || []) {
      const domain = /^\|\|([a-z0-9.-]+)\^?$/.exec(rule)?.[1];
      if (domain) known.set(domain, system ? { category: 'system' } : { name: s.name || s.id, category: s.group_id || 'web' });
    }
  }
  for (const app of EXTRA_APPS) for (const d of app.domains) known.set(d, app);
  for (const [category, domains] of Object.entries(BACKGROUND)) for (const d of domains) known.set(d, { category });

  return (domain) => {
    const labels = domain.toLowerCase().split('.');
    for (let i = 0; i < labels.length; i++) {
      const hit = known.get(labels.slice(i).join('.'));
      if (hit) return { name: hit.name || registrableDomain(domain), kind: hit.name ? 'app' : 'site', category: hit.category };
    }
    return { name: registrableDomain(domain), kind: 'site', category: 'web' };
  };
};

const add = (to: Tally, from: Tally): void => {
  to.count += from.count;
  to.blocked += from.blocked;
};

const byCount = (a: Tally, b: Tally): number => b.count - a.count;

export const summarizeActivity = (slots: ActivitySlots, since: number, classify: (domain: string) => ActivityTarget): ActivitySummary => {
  const domains = new Map<string, Tally>();
  const timeline: ActivitySummary['timeline'] = [];
  for (const [start, slot] of slots) {
    if (start < since) continue;
    const point = { start, count: 0, blocked: 0 };
    for (const [domain, tally] of slot) {
      add(point, tally);
      const sum = domains.get(domain) || { count: 0, blocked: 0 };
      add(sum, tally);
      domains.set(domain, sum);
    }
    timeline.push(point);
  }

  const overall: Tally = { count: 0, blocked: 0 };
  const categories = new Map<string, { id: string } & Tally>();
  const items = new Map<string, ActivityTarget & Tally>();
  for (const [domain, tally] of domains) {
    const target = classify(domain);
    const category = categories.get(target.category) || { id: target.category, count: 0, blocked: 0 };
    const key = `${target.category}|${target.kind}|${target.name}`;
    const item = items.get(key) || { ...target, count: 0, blocked: 0 };
    for (const sum of [overall, category, item]) add(sum, tally);
    categories.set(target.category, category);
    items.set(key, item);
  }

  const listed = new Map<string, number>();
  const topItems = [...items.values()].sort(byCount).filter((item) => {
    const list = `${item.category}|${item.kind}`;
    const n = (listed.get(list) || 0) + 1;
    listed.set(list, n);
    return n <= TOP_PER_CATEGORY;
  });

  return {
    total: overall.count,
    blocked: overall.blocked,
    timeline: timeline.sort((a, b) => a.start - b.start),
    categories: [...categories.values()].sort(byCount),
    items: topItems
  };
};
