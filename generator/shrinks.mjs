#!/usr/bin/env node
// One entry point for the SHRINKS art pipeline. See generator/README.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { edition, metadata, samples, defaultSeed, SIZE } from '../art/edition.mjs';
import { ranking, markdown } from './rarity.mjs';

const usage = `Usage: node generator/shrinks.mjs <command> [options]

  release  [--seed S] [--out DIR] [--preview]   all ${SIZE} SVGs, PNGs, metadata, rarity.json and both CARs
  preview  [--seed S] [--out DIR] [--ids LIST]  a few portraits and a contact sheet, in seconds
  report   [--seed S] [--out FILE] [--top N]    Markdown rarity report and ranking (stdout by default)
  ranks    [--seed S] [--out FILE]              JSON rank and score for every token (stdout by default)

  --seed defaults to "${defaultSeed}".
  --ids  takes token numbers and ranges such as 1-12,500,1000. Default: one portrait per archetype.
`;

// "3,10-12" -> [3,10,11,12], in the order given, without repeats.
export function parseIds(list) {
  const ids = [];
  for (const part of list.split(',')) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    const from = Number(match?.[1]), to = Number(match?.[2] ?? match?.[1]);
    if (!match || from < 1 || to > SIZE || from > to) {
      throw Error(`Token IDs run from 1 to ${SIZE}; cannot read "${part}"`);
    }
    for (let id = from; id <= to; id++) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

// Renders the chosen tokens exactly as the full release would. Their traits and pixels do not depend
// on which other tokens are rendered. Metadata is left to the release, which knows the image CID.
export async function preview({ seed = defaultSeed, out, ids }) {
  if (existsSync(out)) throw Error('Choose a fresh --out directory');
  const { render, png, sheet } = await import('../art/render.mjs');
  const { pieces, report } = edition(seed);
  const chosen = ids ? ids.map(id => pieces[id - 1]) : samples(pieces);
  for (const dir of ['svg', 'images']) mkdirSync(join(out, dir), { recursive: true });
  const panels = chosen.map(({ id, key, traits }) => {
    const vector = render({ key, ...traits });
    writeFileSync(join(out, 'svg', id + '.svg'), vector);
    writeFileSync(join(out, 'images', id + '.png'), png(vector));
    return vector;
  });
  const columns = Math.min(4, panels.length);
  writeFileSync(join(out, 'contact-sheet.png'), png(sheet(panels, columns, 268)));
  const listing = chosen.map(piece => ({ id: piece.id, attributes: metadata(piece, report, '').attributes }));
  writeFileSync(join(out, 'traits.json'), JSON.stringify({ seed, tokens: listing }, null, 2) + '\n');
  return chosen.map(piece => piece.id);
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (command === 'release') {
    const script = fileURLToPath(new URL('../art/generate.mjs', import.meta.url));
    return spawnSync(process.execPath, [script, ...rest], { stdio: 'inherit' }).status ?? 1;
  }
  const { values } = parseArgs({ args: rest, options: {
    seed: { type: 'string', default: defaultSeed }, out: { type: 'string' },
    ids: { type: 'string' }, top: { type: 'string', default: '20' }
  } });
  if (!values.seed.trim()) throw Error('Supply a nonempty seed');
  const emit = text => values.out ? writeFileSync(values.out, text) : process.stdout.write(text);
  if (command === 'preview') {
    const out = values.out ?? 'edition-preview';
    const ids = await preview({ seed: values.seed, out, ids: values.ids && parseIds(values.ids) });
    console.log(`Wrote ${ids.length} portraits (${ids.map(id => '#' + id).join(' ')}) to ${out}/`);
  } else if (command === 'report') {
    const top = Number(values.top);
    if (!Number.isInteger(top) || top < 1 || top > SIZE) throw Error(`--top takes 1 to ${SIZE}`);
    emit(markdown(values.seed, top));
  } else if (command === 'ranks') {
    const { ranked } = ranking(values.seed);
    emit(JSON.stringify({ seed: values.seed, tokens: ranked.map(({ id, rank, score, traits }) =>
      ({ id, rank, score, archetype: traits.Archetype })) }, null, 2) + '\n');
  } else {
    process.stdout.write(usage);
    return command === undefined || command === 'help' || command === '--help' ? 0 : 1;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
