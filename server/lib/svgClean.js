// Cleans a traced symbol: image models sometimes add stray bits (a spoon in a corner, a couple of lines, specks).
// Potrace returns one path of absolute subpaths ("M … Z M … Z"). We find the main cluster (the large shapes),
// keep every subpath whose centre sits inside it (holes and inner details included), drop the rest, and tighten
// the viewBox to what is left so the symbol is centred.

const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

function box(sub) {
  const n = (sub.match(NUM) || []).map(Number);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, twice = 0;
  for (let i = 0; i + 1 < n.length; i += 2) {
    x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]); y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]);
    const j = (i + 2) % (n.length - (n.length % 2)); // shoelace over the points (control points included): close enough to the filled area
    twice += n[i] * n[j + 1] - n[j] * n[i + 1];
  }
  // Filled area, not box area: a thin diagonal stroke (a stray spoon) has a big box but a small area.
  return { x0, y0, x1, y1, area: Math.abs(twice) / 2, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

export function cleanSymbolPath(d, viewBox = '0 0 1024 1024') {
  const subs = String(d).split(/(?=M)/).map((s) => s.trim()).filter(Boolean);
  if (subs.length < 2) return { d, viewBox, removed: 0 };
  if (/[mclqstahvz]/.test(String(d))) return { d, viewBox, removed: 0 }; // relative commands: leave untouched
  const [, , vw = 1024, vh = 1024] = String(viewBox).split(/[\s,]+/).map(Number);
  const boxes = subs.map(box);
  const largest = Math.max(...boxes.map((b) => b.area));
  const big = boxes.filter((b) => b.area >= largest * 0.2);
  const pad = Math.max(vw, vh) * 0.04;
  const main = { x0: Math.min(...big.map((b) => b.x0)) - pad, y0: Math.min(...big.map((b) => b.y0)) - pad, x1: Math.max(...big.map((b) => b.x1)) + pad, y1: Math.max(...big.map((b) => b.y1)) + pad };
  const keep = subs.filter((_, i) => { const b = boxes[i]; return b.cx >= main.x0 && b.cx <= main.x1 && b.cy >= main.y0 && b.cy <= main.y1; });
  const kept = boxes.filter((_, i) => keep.includes(subs[i]));
  const x0 = Math.min(...kept.map((b) => b.x0)), y0 = Math.min(...kept.map((b) => b.y0));
  const x1 = Math.max(...kept.map((b) => b.x1)), y1 = Math.max(...kept.map((b) => b.y1));
  const side = Math.max(x1 - x0, y1 - y0) * 1.12;
  const vx = (x0 + x1) / 2 - side / 2, vy = (y0 + y1) / 2 - side / 2;
  const r = (v) => Math.round(v * 10) / 10;
  return { d: keep.join(' '), viewBox: `${r(vx)} ${r(vy)} ${r(side)} ${r(side)}`, removed: subs.length - keep.length };
}
