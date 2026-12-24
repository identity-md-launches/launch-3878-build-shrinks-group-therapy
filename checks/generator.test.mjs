import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {edition} from '../art/edition.mjs';
import {render, png} from '../art/render.mjs';
import {ranking, markdown} from '../generator/rarity.mjs';
import {parseIds, preview} from '../generator/shrinks.mjs';

test('token ID lists accept numbers and ranges and reject anything outside 1 to 1,000',()=>{
  assert.deepEqual(parseIds('7, 998-1000,7'),[7,998,999,1000]);
  for (const bad of ['0','1001','5-2','1-','a','1,,2','-3','1.5']) assert.throws(()=>parseIds(bad),/Token IDs/);
});

test('preview writes the same SVG and PNG bytes the full release would for those tokens',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'shrinks-'));
  try {
    const out=join(dir,'preview');
    assert.deepEqual(await preview({out,ids:[3,1000]}),[3,1000]);
    const {pieces,report}=edition();
    for (const id of [3,1000]) {
      const {key,traits}=pieces[id-1], vector=render({key,...traits});
      assert.equal(readFileSync(join(out,'svg',id+'.svg'),'utf8'),vector);
      assert.ok(readFileSync(join(out,'images',id+'.png')).equals(png(vector)));
    }
    assert.deepEqual(readdirSync(out).sort(),['contact-sheet.png','images','svg','traits.json']);
    assert.equal(readFileSync(join(out,'contact-sheet.png')).readUInt32BE(16),2*268);
    const {tokens}=JSON.parse(readFileSync(join(out,'traits.json')));
    assert.deepEqual(tokens.map(t=>t.id),[3,1000]);
    for (const {trait_type,value,rarity} of tokens[1].attributes) {
      assert.equal(pieces[999].traits[trait_type],value);
      assert.equal(rarity,report.traits[trait_type][value].rarity);
    }
    await assert.rejects(preview({out,ids:[1]}),/fresh/);
  } finally { rmSync(dir,{recursive:true}); }
});

test('ranking scores every token once and the committed report matches the bundled seed',()=>{
  const {ranked,report}=ranking();
  assert.deepEqual(ranked.map(p=>p.id).sort((a,b)=>a-b),Array.from({length:1000},(_,i)=>i+1));
  ranked.forEach((p,i)=>{
    assert.equal(p.rank,i+1);
    if (i) assert.ok(ranked[i-1].score>p.score || (ranked[i-1].score===p.score && ranked[i-1].id<p.id));
  });
  // A signature frame is part of the archetype draw and must not be scored a second time.
  const bea=ranked.find(p=>p.traits.Eyewear==='Biker shades'), share=t=>1000/report.traits[t][bea.traits[t]].count;
  const drawn=['Archetype','Background','Couch','Clothing','Colorway','Expression','Balloon','Accent','Pose'];
  assert.equal(bea.score,Math.round(drawn.reduce((sum,t)=>sum+share(t),0)*100)/100);
  assert.equal(readFileSync(new URL('../generator/rarity-report.md',import.meta.url),'utf8'),markdown());
  assert.notEqual(markdown('another seed'),markdown());
  assert.equal(markdown(undefined,5).match(/^\| \d+ \| #/gm).length,5);
});
