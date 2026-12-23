export interface CatalogService {
  id: string;
  group_id?: string;
  name?: string;
  /** AdGuard filter rules (`||youtube.com^`) that make up the service. */
  rules?: string[];
}

/**
 * Panel service toggles → real AdGuard blocked-service ids.
 * AdGuard rejects a whole client update if one id is unknown, so every id must come from its catalog:
 *  - real ids (tiktok, youtube…) pass through
 *  - category ids (gambling, gaming) expand to every service in that AdGuard group
 *  - ids with no AdGuard service (adult, strict, trackers, threats) are dropped; they are enforced through other AdGuard settings or, for reels, a rule per device
 */
export const toAdGuardServices = (ids: string[], catalog: CatalogService[]): string[] => {
  const known = new Set(catalog.map((s) => s.id));
  const out = new Set<string>();
  for (const id of ids) {
    if (known.has(id)) out.add(id);
    else for (const s of catalog) if (s.group_id === id) out.add(s.id);
  }
  return [...out].sort();
};

/** Panel toggles that stand for a whole AdGuard service group. */
const PANEL_GROUPS = ['gambling', 'gaming'];

/** Safe Search on for every engine AdGuard supports; key order matches AdGuard's JSON so equality checks hold. */
export const FORCED_SAFE_SEARCH = { enabled: true, bing: true, duckduckgo: true, ecosia: true, google: true, pixabay: true, yandex: true, youtube: true };

/**
 * Inverse of toAdGuardServices for the global list: AdGuard ids → panel toggles.
 * A group toggle is on when every service of the group is blocked; `switchedOn` are toggles backed by other
 * AdGuard settings (adult = Parental Control, strict = Safe Search, trackers = the ads & trackers filter, threats = Safe Browsing + the threat list) that are currently on.
 */
export const toPanelServices = (ids: string[], catalog: CatalogService[], switchedOn: string[]): string[] => {
  const out = new Set(ids);
  for (const group of PANEL_GROUPS) {
    const members = catalog.filter((s) => s.group_id === group).map((s) => s.id);
    if (members.length && members.every((id) => out.has(id))) {
      for (const id of members) out.delete(id);
      out.add(group);
    }
  }
  for (const id of switchedOn) out.add(id);
  return [...out].sort();
};

/**
 * Instagram serves photos and videos from instagram.<edge>.fna.fbcdn.net, a host the facebook service blocks.
 * A device that blocks Meta but not Instagram or its reels gets this allow rule so Instagram still works.
 */
export const INSTAGRAM_MEDIA_ALLOW = String.raw`@@/^instagram\.[a-z0-9.-]+\.fbcdn\.net$/`;

export const needsInstagramMedia = (adguardServices: string[]): boolean => adguardServices.includes('facebook') && !adguardServices.includes('instagram') && !adguardServices.includes('reels');

/**
 * The device-only "reels" toggle: blocks Instagram's media hosts. Reels share them with post photos, stories and chat media, so those go too.
 * Chat and the app's own data use *.instagram.com, and static.cdninstagram.com serves the website's scripts and styles: both stay open.
 */
export const INSTAGRAM_REELS_BLOCK = String.raw`/^((z-p[0-9]+-)?instagram\.[a-z0-9.-]+\.fbcdn\.net|scontent[a-z0-9-]*\.cdninstagram\.com)$/`;
