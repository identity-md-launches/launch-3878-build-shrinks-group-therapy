import { readFileSync } from 'node:fs';
import { initWasm, Resvg } from './vendor/resvg/index.mjs';
import { svg, at, box, K, logo } from './drawing.mjs';
import { scene, clothes } from './studio.mjs';
import { portrait } from './faces.mjs';
import { signature, balloon } from './props.mjs';

await initWasm(readFileSync(new URL('./vendor/resvg/index_bg.wasm',import.meta.url)));

export function render(t) {
  return svg(scene(t)+clothes(t)+portrait(t)+signature(t)+balloon(t),512,512,1024);
}

export function png(source,width) {
  const picture = new Resvg(source, width ? {fitTo:{mode:'width',value:width}} : {});
  try {
    const result = picture.render();
    try { return result.asPng(); } finally { result.free(); }
  } finally { picture.free(); }
}

// Place independent SVG panels. Each screen pattern must have its own ID.
export function sheet(panels, columns, size, overlay = '') {
  const width = columns*size, height = Math.ceil(panels.length/columns)*size;
  return svg(box(0,0,width,height,0,K,0)+panels.map((panel,i) =>
    panel.replaceAll('screen', 'dots'+i).replace('<svg ',
      `<svg x="${(i%columns)*size+3}" y="${Math.floor(i/columns)*size+3}" `)
      .replace('width="1024" height="1024"', `width="${size-6}" height="${size-6}"`)
  ).join('') + overlay, width,height);
}

export function banner(panels) {
  return sheet(panels,4,360,at(464,224,logo(),-3,1.07));
}
