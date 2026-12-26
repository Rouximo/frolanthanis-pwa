'use strict';
// Dependency-free SVG charts. Every mark carries data-t, shown on tap.
const KINDS = ['research', 'study', 'exercise'];
const fig = (title, body) => `<figure><figcaption>${title}</figcaption><svg viewBox="0 0 300 220" role="img" aria-label="${title}"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hbg" width="6" height="6"/><rect class="hln" width="2" height="6"/></pattern></defs>${body}</svg></figure>`;
const paint = (k, a) => k === 'exercise' ? `${a}="url(#hatch)"` : '';
const text = (x, y, t, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;

function radar(axes) {
  const pt = (i, r) => { const a = i * 2 * Math.PI / 5 - Math.PI / 2; return [150 + r * Math.cos(a), 112 + r * Math.sin(a)]; };
  const poly = (f, cls) => `<polygon class="${cls}" points="${axes.map((x, i) => pt(i, f(x))).join(' ')}"/>`;
  return fig('Balance', [20, 40, 60, 80].map(r => poly(() => r, 'grd')).join('') + poly(x => x[1] * .8, 'area') +
    axes.map(([n, v], i) => { const [x, y] = pt(i, 98), [cx, cy] = pt(i, v * .8);
      return `<g data-t="${n}: ${Math.round(v)}%">${text(x, y + 4, n)}<circle class="research" cx="${cx}" cy="${cy}" r="5"/></g>`; }).join(''));
}
function bars(buckets) {
  const max = Math.max(1, ...buckets.map(b => KINDS.reduce((s, k) => s + b[k], 0))), w = 280 / buckets.length;
  return fig('Minutes over time', buckets.map((b, i) => {
    let y = 190;
    return KINDS.map(k => { const h = b[k] / max * 170; y -= h;
      return `<rect class="${k}" ${paint(k, 'fill')} data-t="${b.label}, ${k}: ${Math.round(b[k])} min" x="${10 + i * w + 3}" y="${y}" width="${w - 6}" height="${h}"/>`; }).join('') +
      text(10 + i * w + w / 2, 208, b.label);
  }).join('') + text(10, 14, `${Math.round(max)} min`, 'start'));
}
function donut(totals, center) {
  const sum = KINDS.reduce((s, k) => s + totals[k], 0), C = 2 * Math.PI * 70;
  let off = 0;
  return fig('Share of time', `<circle class="grd" cx="150" cy="100" r="70"/>` + KINDS.map(k => {
    const len = sum ? totals[k] / sum * C : 0;
    const seg = `<circle class="seg ${k}" ${paint(k, 'stroke')} cx="150" cy="100" r="70" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 150 100)" data-t="${k}: ${Math.round(totals[k])} min (${sum ? Math.round(totals[k] / sum * 100) : 0}%)"/>`;
    off += len; return seg;
  }).join('') + text(150, 104, center) + KINDS.map((k, i) => `<rect class="${k}" ${paint(k, 'fill')} x="${20 + i * 95}" y="199" width="10" height="10"/>` + text(34 + i * 95, 208, k, 'start')).join(''));
}
