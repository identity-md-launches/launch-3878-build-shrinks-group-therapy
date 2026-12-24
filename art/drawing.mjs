// All paths in a 512-unit panel. Positive stroke widths give each cutout an ink keyline.
export const K = '#090714', W = '#FFFFFF', L = '#F2ECFF', V = '#7132F5', A = '#A78BFA',
  C = '#22D3EE', M = '#9E70FF', D = '#36166C', P = '#FF81B9', O = '#FF911E';

const paint = (fill, w, color) => `fill="${fill}" stroke="${w ? color : "none"}" stroke-width="${w}"`;
export const path = (d, fill = K, w = 6, color = K) =>
  `<path d="${d}" ${paint(fill, w, color)}/>`;
export const flat = (d, color = K) => path(d, color, 0);
export const line = (d, w = 3, color = K) => path(d, 'none', w, color);
export const oval = (x, y, rx, ry, fill = W, w = 5, color = K) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${paint(fill, w, color)}/>`;
export const dot = (x, y, r, fill = K, w = 0, color = K) => oval(x, y, r, r, fill, w, color);
export const box = (x, y, width, height, r, fill, w = 5, color = K) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" ${paint(fill, w, color)}/>`;
export const group = (transform, children) => `<g transform="${transform}">${children}</g>`;
export const at = (x, y, content, angle = 0, scale = 1) =>
  group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`, content);
export const layer = (name, content) => `<g id="${name}">${content}</g>\n`;
export const pair = content => content + group('scale(-1 1)', content);
export const star = (x, y, s, color = W, angle = 0) => at(x, y,
  path('M0 -24 Q2 -4 18 0 Q2 3 0 24 Q-3 3 -18 0 Q-3 -4 0 -24Z', color, 3), angle, s);
export const gleam = (x, y, w = 1) => at(x, y,
  flat('M0 -14 Q1 -1 10 0 Q1 1 0 14 Q-2 1 -10 0 Q-1 -1 0 -14Z', W), 10, w);
export const hatch = (x, y, angle = 0, color = K) => at(x, y,
  line('M0 0l-5 11 M7 -1l-6 14 M14 0l-4 10', 2.5, color), angle);

export function svg(children, width = 512, height = 512, pixels = width) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${pixels}" height="${pixels * height / width}" stroke-linecap="round" stroke-linejoin="round">
${children}</svg>\n`;
}

// Hand-lettered, shared with the site and collection banner.
export function logo() {
  const s = 'M69 11Q31 -5 14 16Q-3 38 31 54Q46 62 34 68Q23 72 6 57L1 82Q39 104 61 78Q79 53 42 37Q28 28 40 25Q48 22 62 33Z';
  const letters = [s,'M8 4H33L28 36L46 32L51 3L76 2L64 88H39L43 56L25 59L21 89H-3Z',
    'M9 4Q76 -5 65 34Q62 49 46 54L67 87L38 91L22 56L18 88H-3ZM30 24L27 41Q40 39 41 29Q41 22 30 24Z',
    'M9 3H35L23 89H-3Z','M9 3L34 2L46 43L51 3H74L62 89H39L26 48L21 89H-3Z',
    'M9 3H35L30 36L54 1L81 4L47 45L72 85L42 91L26 57L22 89H-3Z',s];
  const draw = (w, shadow) => letters.map((d, i) =>
    at([8,78,156,226,265,342,418][i],shadow, path(d, i >= 3 && i <= 5 ? C : W, w), [0,-2,0,1,0,1,0][i])
  ).join('');
  return group('skewX(-4)', draw(10,7) + draw(10,0) + draw(2,0));
}
