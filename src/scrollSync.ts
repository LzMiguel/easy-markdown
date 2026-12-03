// Scroll sync by source line: anchors pair a source line with the preview's pixel offset of the block
// that starts there. Interpolating between anchors keeps the panes aligned even when blocks differ in height.

export type Anchor = { line: number; top: number };

/** Keep anchors sorted and monotonic in both line and top (nested blocks can break the order). */
export function cleanAnchors(raw: Anchor[], maxLine: number, maxTop: number): Anchor[] {
  const out: Anchor[] = [{ line: 0, top: 0 }];
  for (const a of [...raw].sort((x, y) => x.line - y.line || x.top - y.top)) {
    const last = out[out.length - 1];
    if (a.line > last.line && a.top > last.top) out.push(a);
  }
  const last = out[out.length - 1];
  if (maxLine > last.line && maxTop > last.top) out.push({ line: maxLine, top: maxTop });
  return out;
}

/** Map a value on one axis to the other, linearly between the surrounding anchors. */
export function interpolate(anchors: Anchor[], value: number, from: 'line' | 'top'): number {
  const to = from === 'line' ? 'top' : 'line';
  if (anchors.length === 0) return 0;
  let i = 0;
  while (i < anchors.length - 1 && anchors[i + 1][from] <= value) i++;
  const a = anchors[i];
  const b = anchors[i + 1];
  if (!b) return a[to];
  const t = (value - a[from]) / (b[from] - a[from]);
  return a[to] + t * (b[to] - a[to]);
}
