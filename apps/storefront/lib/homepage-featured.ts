/** Keeps editorial selections in saved order without changing automatic fallbacks. */
export function resolveFeaturedItems<T>(
  selectedIds: readonly string[],
  available: readonly T[],
  idOf: (item: T) => string,
  fallback: readonly T[],
): readonly T[] {
  if (selectedIds.length === 0) return fallback;
  const byId = new Map(available.map((item) => [idOf(item), item]));
  const seen = new Set<string>();
  const selected = selectedIds.flatMap((id) => {
    const item = byId.get(id);
    if (item === undefined || seen.has(id)) return [];
    seen.add(id);
    return [item];
  });
  return selected.length === 0 ? fallback : selected;
}
