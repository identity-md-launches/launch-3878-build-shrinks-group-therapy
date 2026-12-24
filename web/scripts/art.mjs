// Draws every picture the site ships, using the edition's own generator in ../../art.
// Output is deterministic for the seed recorded in ../../site/rarity.json.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cast } from '../../art/cast.mjs';
import { edition, metadata } from '../../art/edition.mjs';
import { at, box, logo, svg } from '../../art/drawing.mjs';
import { clothes, scene } from '../../art/studio.mjs';
import { portrait } from '../../art/faces.mjs';
import { signature } from '../../art/props.mjs';
import { png, render } from '../../art/render.mjs';

const PER_FAMILY = 3;
const publicDir = new URL('../public/', import.meta.url);
const preview = new URL('../../site/', import.meta.url);
const release = JSON.parse(readFileSync(new URL('rarity.json', preview), 'utf8'));
const save = (name, content) => writeFileSync(new URL(name, publicDir), content);

rmSync(new URL('samples/', publicDir), { recursive: true, force: true });
for (const dir of ['samples/', 'art/']) mkdirSync(new URL(dir, publicDir), { recursive: true });

const { pieces, report } = edition(release.seed);

// The release's own pick for each family first, then the earliest pieces that change the look.
const chosen = cast.flatMap(({ key }) => {
  const family = pieces.filter((piece) => piece.key === key);
  const picks = [family.find((piece) => release.samples.includes(piece.id)) ?? family[0]];
  for (const piece of family) {
    if (picks.length === PER_FAMILY) break;
    const differs = (trait) => picks.every((pick) => pick.traits[trait] !== piece.traits[trait]);
    if (differs('Background') && differs('Clothing') && differs('Colorway')) picks.push(piece);
  }
  return picks;
});
for (const piece of chosen) save(`samples/${piece.id}.svg`, render({ key: piece.key, ...piece.traits }));
save('samples/index.json', JSON.stringify(chosen.map((piece) => ({
  ...metadata(piece, report, release.imageCID), id: piece.id, local: `samples/${piece.id}.svg`,
}))) + '\n');
save('samples/families.json', JSON.stringify(cast.map(({ name, type }) => ({
  name, type, count: report.traits.Archetype[name].count,
}))) + '\n');
for (const file of ['collection.json', 'rarity.json']) save(file, readFileSync(new URL(file, preview)));

// The waiting room: one seat per sitter on a single long couch, no panel background or balloon.
const seat = 440;
const sitter = (key, look) => ({ key, Couch: 'Royal velvet', Background: 'Midnight', Accent: 'Sparkles', ...look });
const couch = (() => {
  const layer = scene(sitter('doc', {})).split('<g id="couch">')[1];
  // Drop both armrests so the seats join into one run.
  return layer.slice(0, layer.indexOf('<g transform="translate(4 0)'));
})();
const figure = (person) => clothes(person) + portrait(person) + signature(person);
const plain = (markup) => markup.replace(/ id="[^"]+"/g, '');
const row = [
  sitter('larry', { Clothing: 'Track jacket', Colorway: 'Seafoam', Eyewear: 'Bare eyes', Expression: 'Raised brow', Pose: 'Listening' }),
  sitter('mona', { Clothing: 'Hoodie', Colorway: 'Ink', Eyewear: 'Bare eyes', Expression: 'Side-eye', Pose: 'Listening' }),
  sitter('nonna', { Clothing: 'Varsity', Colorway: 'Berry', Eyewear: 'Cat-eye glasses', Expression: 'Wide awake', Pose: 'Leaning in' }),
  sitter('frank', { Clothing: 'Striped tee', Colorway: 'Ink', Eyewear: 'Bare eyes', Expression: 'Wide awake', Pose: 'Double take' }),
  sitter('doc', { Clothing: 'Lab coat', Colorway: 'Ice', Eyewear: 'Round readers', Expression: 'Raised brow', Pose: 'Listening' }),
  sitter('hank', { Clothing: 'Hoodie', Colorway: 'Lemon', Eyewear: 'Bare eyes', Expression: 'Wide awake', Pose: 'Listening' }),
  sitter('bea', { Clothing: 'Satin lapels', Colorway: 'Berry', Eyewear: 'Biker shades', Expression: 'Side-eye', Pose: 'Leaning in' }),
  sitter('walt', { Clothing: 'Striped tee', Colorway: 'Ice', Eyewear: 'Bare eyes', Expression: 'Wide awake', Pose: 'Listening' }),
];
const width = seat * row.length;
const waitingRoom = Array.from({ length: row.length + 2 }, (_, i) => at((i - 1) * seat - 36, 0, plain(couch))).join('')
  + row.map((person, i) => at(i * seat, 0, plain(figure(person)))).join('');
save('art/waiting-room.svg', svg(waitingRoom, width, 512));

const doctor = sitter('doc', { Clothing: 'Lab coat', Colorway: 'Ice', Eyewear: 'Bare eyes', Expression: 'Blissed out', Pose: 'Leaning in' });
const fullCouch = scene(doctor).split('<g id="couch">')[1].replace(/<\/g>\s*$/, '');
save('art/dr-inkwell.svg', svg(`<g>${fullCouch}</g>` + plain(figure(doctor)), 512, 512));
save('art/wordmark.svg', svg(at(12, 8, logo()), 520, 120));

// Favicon and share card.
const face = portrait(doctor);
const headOnly = face.slice(face.lastIndexOf('<g transform="translate(215 215)')); // without the arm drawn behind it
const head = svg(box(0, 0, 512, 512, 96, '#A78BFA', 0) + at(-10, 14, plain(headOnly), 0, 1.24), 512, 512);
save('favicon.svg', head);
save('favicon.png', png(head, 180));
const card = svg(
  box(0, 0, 1200, 630, 0, '#A78BFA', 0)
  + at(0, 0, `<g transform="translate(600 420)">${Array.from({ length: 18 }, (_, i) => `<path d="M0 0L-70 -900L70 -900Z" fill="#B6A0FC" transform="rotate(${i * 20})"/>`).join('')}</g>`)
  + at(600 - seat * 4.5 * 0.68, 288, waitingRoom, 0, 0.68)
  + at(306, 70, logo(), 0, 1.18), 1200, 630);
save('og.png', png(card, 1200));
console.log(`${chosen.length} samples, waiting room, wordmark, favicon and share card written to web/public`);
