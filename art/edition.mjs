import { createHash } from 'node:crypto';
import { cast, weights, title, tagline, bio } from './cast.mjs';

export const SIZE = 1000;
export const defaultSeed = 'SHRINKS / purple couch / vol.01';
const familyWeights = Object.fromEntries(cast.map(c=>[c.key,c.weight]));

// Counter-based draws avoid host PRNG state or JS engine changes.
function sampler(seed) {
  let n = 0;
  return table => {
    const word = createHash('sha256').update(JSON.stringify([seed,n++])).digest().readUInt32BE();
    let ticket = word / 2**32 * Object.values(table).reduce((a,b)=>a+b,0);
    for (const [value,weight] of Object.entries(table)) {
      ticket -= weight;
      if (ticket < 0) return value;
    }
    throw Error('Empty trait table');
  };
}

function draw(choose) {
  const key = choose(familyWeights);
  const who = cast.find(c=>c.key === key);
  const t = {Archetype:who.name, Character:who.species, 'Degen type':who.type,
    Signature:who.signature, 'Speech bubble':who.speech};
  for (const [trait, options] of Object.entries(weights)) t[trait] = choose(options);
  if (key === 'bea' || key === 'nonna') t.Eyewear = who.signature;
  return {key,...t};
}

export function edition(seed=defaultSeed) {
  const choose = sampler(seed);
  const seen = new Set(), pieces = [], counts = {};
  let retries = 0;
  while (pieces.length < SIZE) {
    const {key,...traits} = draw(choose);
    const code = JSON.stringify(traits);
    if (seen.has(code)) {
      if (++retries > SIZE*10) throw Error('Insufficient trait combinations');
      continue;
    }
    seen.add(code);
    pieces.push({id:pieces.length+1,key,traits});
    for (const [trait,value] of Object.entries(traits)) {
      const table = counts[trait] ??= {};
      table[value] = (table[value] ?? 0) + 1;
    }
  }
  const report = {seed,size:SIZE,unique:seen.size,retries,
    definition:'rarity is the observed percent of the whole edition with this value, including linked traits.',
    draws:{Archetype:Object.fromEntries(cast.map(c=>[c.name,c.weight])),...weights},
    linked:'Archetype determines Character, Degen type, Signature and Speech bubble. Nonna and Bea also wear their signature eyewear.',
    traits:{}};
  for (const [trait,table] of Object.entries(counts)) {
    report.traits[trait] = Object.fromEntries(Object.entries(table)
      .sort((a,b)=>a[1]-b[1]).map(([value,count])=>[value,{count,rarity:count/10}]));
  }
  return {pieces,report};
}

export function metadata(piece,report,images) {
  const {traits,id} = piece;
  return {
    name: 'SHRINKS #' + id + ' — ' + traits.Archetype,
    description: bio + ' ' + tagline + ' ' + title + '.',
    image:`ipfs://${images}/${id}.png`,
    attributes:Object.entries(traits).map(([trait_type,value])=>({
      trait_type, value, rarity:report.traits[trait_type][value].rarity
    }))
  };
}

// Pick one real token per family, favoring unobscured eyes for the sampler.
export function samples(pieces) {
  return cast.map(({key})=>{
    const options = pieces.filter(p=>p.key===key);
    if (!options.length) throw Error('Missing family: '+key);
    return options.find(p=>p.traits.Eyewear==='Bare eyes') || options[0];
  });
}
