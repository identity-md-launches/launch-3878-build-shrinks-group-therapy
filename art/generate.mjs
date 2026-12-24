import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { title, tagline, bio } from './cast.mjs';
import { at, logo, svg } from './drawing.mjs';
import { archive } from './car.mjs';
import { edition, metadata, samples, defaultSeed, SIZE } from './edition.mjs';
import { render, png, sheet, banner } from './render.mjs';

const {values:{seed,out,preview}} = parseArgs({options:{
  seed:{type:'string',default:defaultSeed}, out:{type:'string',default:'edition'},
  preview:{type:'boolean',default:false}
}});
const json = data=>JSON.stringify(data,null,2)+'\n';
const hash = data=>createHash('sha256').update(data).digest('hex');
if (!seed.trim()) throw Error('Supply a nonempty seed');
if (existsSync(out)) throw Error('Choose a fresh --out directory to avoid mixing releases');
const vectors = join(out,'svg'), images = join(out,'images'), meta = join(out,'metadata');
for (const dir of [vectors,images,meta]) mkdirSync(dir,{recursive:true});
const {pieces,report} = edition(seed);
const selected = samples(pieces);
const svgs = new Set(), pngs = new Set();
for (const {id,key,traits} of pieces) {
  const vector = render({key,...traits}), raster = png(vector);
  svgs.add(hash(vector));
  pngs.add(hash(raster));
  if (svgs.size !== id || pngs.size !== id) throw Error('Visual duplicate at #'+id);
  writeFileSync(join(vectors,id+'.svg'),vector);
  writeFileSync(join(images,id+'.png'),raster);
  if (id%100 === 0) console.log(id+'/'+SIZE+' portraits');
}
const panels = selected.map(p=>readFileSync(join(vectors,p.id+'.svg'),'utf8'));
const contact = png(sheet(panels,4,268));
const collectionBanner = png(banner([panels[0],panels[1],panels[4],panels[11]]));
writeFileSync(join(out,'contact-sheet.png'),contact);
writeFileSync(join(images,'banner.png'),collectionBanner);
writeFileSync(join(images,'cover.png'),png(panels[11],512));
const imageCID = archive(images,[...pieces.map(p=>p.id+'.png'),'cover.png','banner.png'],join(out,'images.car'));
const collection = {name:title,description:bio+' '+tagline,
  image:'ipfs://'+imageCID+'/cover.png',banner_image:'ipfs://'+imageCID+'/banner.png'};
writeFileSync(join(meta,'collection.json'),json(collection));
for (const piece of pieces) {
  writeFileSync(join(meta,piece.id+'.json'),json(metadata(piece,report,imageCID)));
}
const metadataCID = archive(meta,[...pieces.map(p=>p.id+'.json'),'collection.json'],join(out,'metadata.car'));
Object.assign(report,{uniqueSVG:svgs.size, uniquePNG:pngs.size, imageCID, metadataCID,
  baseURI:'ipfs://'+metadataCID+'/',contractURI:'ipfs://'+metadataCID+'/collection.json',
  samples:selected.map(p=>p.id)});
writeFileSync(join(out,'rarity.json'),json(report));
if (preview) {
  const site = new URL('../site/',import.meta.url);
  const save = (name,content)=>writeFileSync(new URL(name,site),content);
  mkdirSync(new URL('samples/',site),{recursive:true});
  selected.forEach((piece,i)=>save('samples/'+piece.key+'.svg',panels[i]));
  save('samples/index.json',json(selected.map(p=>({
    ...metadata(p,report,imageCID),id:p.id,local:'samples/'+p.key+'.svg'
  }))));
  save('wordmark.svg',svg(at(12,8,logo()),520,120));
  save('contact-sheet.png',contact);
  save('banner.png',collectionBanner);
  save('collection.json',json(collection));
  save('rarity.json',json(report));
}
console.log(json({imageCID,metadataCID,baseURI:report.baseURI,contractURI:report.contractURI}));
