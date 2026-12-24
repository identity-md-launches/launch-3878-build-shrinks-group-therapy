// Token-level rarity and the readable report, derived from the trait draw alone (no rendering).
import { cast, weights } from '../art/cast.mjs';
import { edition, defaultSeed } from '../art/edition.mjs';

// Character, Degen type, Signature and Speech bubble always follow the Archetype, and Nonna and Bea
// always wear their signature frames. Scoring those again would count one draw several times.
const signatures = new Set(cast.map(c => c.signature));
const scored = traits => ['Archetype', ...Object.keys(weights)]
  .filter(trait => !(trait === 'Eyewear' && signatures.has(traits.Eyewear)));

// Sum of 1 / observed share over the independently drawn traits, then ranked. Ties go to the lower ID.
export function ranking(seed = defaultSeed) {
  const { pieces, report } = edition(seed);
  const ranked = pieces.map(piece => {
    const score = scored(piece.traits).reduce((sum, trait) =>
      sum + report.size / report.traits[trait][piece.traits[trait]].count, 0);
    return { ...piece, score: Math.round(score * 100) / 100 };
  }).sort((a, b) => b.score - a.score || a.id - b.id);
  ranked.forEach((piece, i) => { piece.rank = i + 1; });
  return { ranked, report };
}

const table = (head, rows) => [head, head.map(() => '---'), ...rows]
  .map(row => '| ' + row.join(' | ') + ' |').join('\n') + '\n';
const percent = share => (share * 100).toFixed(1) + '%';

export function markdown(seed = defaultSeed, top = 20) {
  const { ranked, report } = ranking(seed);
  const out = ['# SHRINKS rarity report\n',
    `Seed \`${report.seed}\`. ${report.size} portraits, ${report.unique} distinct trait sets, ` +
    `${report.retries} duplicate draws discarded and redrawn.\n`,
    'Each table compares the configured weight with what this seed produced. The observed share is ' +
    'the `rarity` number written beside every attribute in the token metadata. ' + report.linked + '\n'];
  for (const [trait, options] of Object.entries(report.draws)) {
    const total = Object.values(options).reduce((a, b) => a + b, 0);
    const seen = report.traits[trait];
    const rows = Object.entries(seen).map(([value, { count }]) => [value, options[value] ?? 'linked',
      value in options ? percent(options[value] / total) : 'linked', count, percent(count / report.size)]);
    for (const value of Object.keys(options)) {
      if (!(value in seen)) rows.unshift([value, options[value], percent(options[value] / total), 0, '0.0%']);
    }
    out.push(`## ${trait}\n`, table(['Value', 'Weight', 'Expected', 'Count', 'Observed'], rows));
  }
  out.push(`## Rarest ${top} portraits\n`,
    'Score is the sum of 1 / observed share over the independently drawn traits ' +
    '(Archetype, ' + Object.keys(weights).join(', ') + '). Linked traits are counted once.\n',
    table(['Rank', 'Token', 'Score', 'Archetype', 'Rarest drawn trait'], ranked.slice(0, top).map(p => {
      const rare = scored(p.traits).reduce((a, b) =>
        report.traits[a][p.traits[a]].count <= report.traits[b][p.traits[b]].count ? a : b);
      return [p.rank, '#' + p.id, p.score.toFixed(2), p.traits.Archetype,
        `${rare}: ${p.traits[rare]} (${percent(report.traits[rare][p.traits[rare]].count / report.size)})`];
    })));
  return out.join('\n');
}
