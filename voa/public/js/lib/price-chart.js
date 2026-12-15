// Price history chart geometry + inline SVG (pure, no DOM, no library).
// Input: SerpApi price_insights.price_history = [[unixSeconds, price], ...].
// The caller (timeline.js) adds the hover crosshair/tooltip using `points`.

const DAY = 86400;

/** Clean, sort and de-duplicate history points. */
export function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const seen = new Map();
  for (const p of history) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    seen.set(p[0], p[1]);
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]);
}

/** Summary numbers for the text alternative. */
export function historyStats(history) {
  const h = cleanHistory(history);
  if (!h.length) return null;
  const prices = h.map(p => p[1]);
  const first = h[0], last = h.at(-1);
  const min = Math.min(...prices), max = Math.max(...prices);
  return {
    count: h.length,
    days: Math.max(1, Math.round((last[0] - first[0]) / DAY)),
    first: first[1], last: last[1], min, max,
    minAt: h.find(p => p[1] === min)[0],
    changePct: first[1] ? (last[1] - first[1]) / first[1] * 100 : 0,
  };
}

/** "Nice" rounded ticks for the y axis. */
export function niceTicks(min, max, count = 4) {
  if (!(max > min)) { const pad = Math.max(1, Math.abs(min) * 0.1); min -= pad; max += pad; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}

const escAttr = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Build the chart.
 * @param {Array} history  [[unixSec, price], ...]
 * @param {{range?:[number,number], width?:number, height?:number, fmtPrice:(n)=>string, fmtDate:(unixSec)=>string, title?:string}} opts
 * @returns {{svg:string, points:{x:number,y:number,t:number,v:number}[], box:{left:number,right:number,top:number,bottom:number,width:number,height:number}}|null}
 */
export function priceChart(history, { range = null, width = 640, height = 220, fmtPrice = String, fmtDate = String, title = '' } = {}) {
  const h = cleanHistory(history);
  if (h.length < 2) return null;
  const box = { left: 64, right: width - 12, top: 14, bottom: height - 28, width, height };
  const vals = h.map(p => p[1]).concat(range || []);
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals));
  const yMin = ticks[0], yMax = ticks.at(-1);
  const t0 = h[0][0], t1 = h.at(-1)[0];
  const x = t => box.left + (t1 === t0 ? 0 : (t - t0) / (t1 - t0)) * (box.right - box.left);
  const y = v => box.bottom - (v - yMin) / (yMax - yMin || 1) * (box.bottom - box.top);
  const points = h.map(([t, v]) => ({ x: +x(t).toFixed(1), y: +y(v).toFixed(1), t, v }));
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  const area = `${line} L${points.at(-1).x} ${box.bottom} L${points[0].x} ${box.bottom} Z`;
  const last = points.at(-1);
  const minP = points.reduce((m, p) => (p.v < m.v ? p : m), points[0]);
  const band = range && range[1] >= range[0]
    ? `<rect class="pc-band" x="${box.left}" y="${y(range[1]).toFixed(1)}" width="${box.right - box.left}" height="${Math.max(1, y(range[0]) - y(range[1])).toFixed(1)}"/>
       <text class="pc-band-label" x="${box.right - 4}" y="${(y(range[1]) + 12).toFixed(1)}" text-anchor="end">faixa típica</text>`
    : '';
  const grid = ticks.map(v => `<line class="pc-grid" x1="${box.left}" x2="${box.right}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>
    <text class="pc-axis" x="${box.left - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${escAttr(fmtPrice(v))}</text>`).join('');
  const mid = points[Math.floor(points.length / 2)];
  const xlabels = [[points[0], 'start'], [mid, 'middle'], [last, 'end']]
    .map(([p, a]) => `<text class="pc-axis" x="${p.x}" y="${height - 8}" text-anchor="${a}">${escAttr(fmtDate(p.t))}</text>`).join('');
  const svg = `<svg class="price-chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escAttr(title)}" focusable="false">
  ${band}${grid}
  <path class="pc-area" d="${area}"/>
  <path class="pc-line" d="${line}"/>
  <circle class="pc-min" cx="${minP.x}" cy="${minP.y}" r="4"/>
  <circle class="pc-last" cx="${last.x}" cy="${last.y}" r="5"/>
  ${xlabels}
  <g class="pc-hover" visibility="hidden"><line class="pc-cross" x1="0" x2="0" y1="${box.top}" y2="${box.bottom}"/><circle class="pc-dot" r="5" cx="0" cy="0"/></g>
  <rect class="pc-hit" x="${box.left}" y="${box.top}" width="${box.right - box.left}" height="${box.bottom - box.top}" fill="transparent"/>
</svg>`;
  return { svg, points, box };
}

/** Nearest point to an x coordinate (in viewBox units). */
export function nearestPoint(points, xv) {
  let best = points[0];
  for (const p of points) if (Math.abs(p.x - xv) < Math.abs(best.x - xv)) best = p;
  return best;
}
