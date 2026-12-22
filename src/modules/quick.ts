/** Which ＋ tiles come first: the ones you use most around this time of day. Pure. */

export type Usage = Record<string, number[]>;

/** Count one use of a tile at this hour (24 buckets per tile). */
export function recordUse(u: Usage, key: string, hour: number): Usage {
  const row = [...(u[key] ?? Array(24).fill(0))];
  row[hour] = (row[hour] ?? 0) + 1;
  return { ...u, [key]: row };
}

/**
 * Tiles ordered by use near this hour (within two hours either side, weighted double) plus use
 * overall; ties keep the default order, so a new person sees the usual layout.
 */
export function rankTiles(keys: string[], u: Usage, hour: number): string[] {
  const score = (k: string) => {
    const row = u[k] ?? [];
    let near = 0, all = 0;
    row.forEach((n, h) => {
      all += n;
      const d = Math.min(Math.abs(h - hour), 24 - Math.abs(h - hour));
      if (d <= 2) near += n;
    });
    return near * 2 + all * 0.5;
  };
  return keys.map((k, i) => ({ k, i, s: score(k) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.k);
}
