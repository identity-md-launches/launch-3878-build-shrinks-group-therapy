import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cast, title} from '../art/cast.mjs';
import {edition, samples, metadata} from '../art/edition.mjs';
import {png, render, sheet, banner} from '../art/render.mjs';

const read = path=>readFileSync(new URL('../site/'+path,import.meta.url));
const published = JSON.parse(read('rarity.json'));
const {pieces,report} = edition(published.seed);

test('deterministic seed, trait totals, all archetypes and a real duplicate retry',()=>{
  assert.deepEqual(edition(published.seed).pieces,pieces);
  const second=edition('2');
  assert.notDeepEqual(edition('1').pieces,second.pieces);
  assert.ok(second.report.retries>0);
  assert.equal(new Set(second.pieces.map(p=>JSON.stringify(p.traits))).size,1000);
  assert.equal(pieces.length,1000);
  assert.equal(pieces.at(-1).id,1000);
  assert.deepEqual(report.traits,published.traits);
  for (const [trait,table] of Object.entries(report.traits)) {
    assert.equal(Object.values(table).reduce((sum,e)=>sum+e.count,0),1000);
    for(const [name,{count,rarity}] of Object.entries(table)) {
      assert.equal(count,pieces.filter(p=>p.traits[trait]===name).length);
      assert.equal(rarity,count/10);
    }
  }
  for(const piece of pieces) {
    const family=cast.find(c=>c.key===piece.key);
    assert.equal(piece.traits.Signature,family.signature);
    assert.equal(piece.traits['Speech bubble'],family.speech);
    assert.equal(piece.traits.Archetype,family.name);
  }
});

test('all 1,000 SVG scenes are distinct and contain the required layers',()=>{
  const seen=new Set();
  for(const {key,traits} of pieces) {
    const svg=render({key,...traits});
    for (const id of ['background','character','clothing','signature','speech','eyewear','couch','accent']) {
      assert.ok(svg.includes('id="'+id+'"'));
    }
    assert.doesNotMatch(svg,/undefined|NaN|<script|<image/);
    seen.add(svg);
  }
  assert.equal(seen.size,1000);
});

test('sampler, contact sheet and banner match the seed and gallery metadata',()=>{
  const gallery=JSON.parse(read('samples/index.json'));
  const chosen=samples(pieces);
  assert.equal(gallery.length,12);
  assert.deepEqual(chosen.map(p=>p.id),published.samples);
  const panels=chosen.map((piece,i)=>{
    const {local,id,...fields}=gallery[i];
    assert.equal(id,piece.id);
    assert.deepEqual(fields,metadata(piece,report,published.imageCID));
    const panel=render({key:piece.key,...piece.traits});
    assert.equal(read(local).toString(),panel);
    return panel;
  });
  assert.ok(read('contact-sheet.png').equals(png(sheet(panels,4,268))));
  assert.ok(read('banner.png').equals(png(banner([panels[0],panels[1],panels[4],panels[11]]))));
  const collection=JSON.parse(read('collection.json'));
  assert.equal(collection.name,title);
  assert.equal(collection.banner_image,'ipfs://'+published.imageCID+'/banner.png');
  assert.equal(collection.image,'ipfs://'+published.imageCID+'/cover.png');
  assert.match(published.baseURI,/^ipfs:\/\/b[a-z2-7]{58}\/$/);
});
