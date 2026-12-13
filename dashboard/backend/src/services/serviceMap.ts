export interface CatalogService {
  id: string;
  group_id?: string;
}

/**
 * Panel service toggles → real AdGuard blocked-service ids.
 * AdGuard rejects a whole client update if one id is unknown, so every id must come from its catalog:
 *  - real ids (tiktok, youtube…) pass through
 *  - category ids (gambling, gaming) expand to every service in that AdGuard group
 *  - ids with no AdGuard service (adult, trackers) are dropped; adult is enforced via Parental Control instead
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
