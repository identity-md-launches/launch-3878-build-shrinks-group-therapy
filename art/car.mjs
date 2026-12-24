// A flat UnixFS directory with one raw block per small file, serialized as CARv1.
// https://specs.ipfs.tech/unixfs/ and https://ipld.io/specs/transport/car/carv1/
import { createHash } from 'node:crypto';
import { closeSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const bytes = (...parts) => Buffer.concat(parts.map(p=>Buffer.isBuffer(p) ? p : Buffer.from(p)));
function varint(n) {
  const out = [];
  while (n >= 128) {
    out.push((n%128) + 128);
    n = Math.floor(n/128);
  }
  return Buffer.from([...out,n]);
}
const frame = data => bytes(varint(data.length),data);
function cid(codec,data) {
  if (data.length > 1048576) throw Error('Single-block export exceeds 1 MiB');
  return bytes([1,codec,0x12,32],createHash('sha256').update(data).digest());
}
function base32(data) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let result='b', buffer=0, bits=0;
  for (const x of data) {
    buffer = (buffer << 8) | x;
    bits += 8;
    while (bits>=5) {
      bits -= 5;
      result += alphabet[(buffer >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(buffer << (5-bits)) & 31];
  return result;
}

export function archive(directory,names,target) {
  if (new Set(names).size !== names.length) throw Error('Duplicate path');
  const entries = [...names].sort().map(name=>{
    if (!/^[A-Za-z0-9_-]+\.[a-z]+$/.test(name)) throw Error('Invalid flat filename');
    const path = join(directory,name);
    const data = readFileSync(path);
    const id = cid(0x55,data);
    const link = bytes([0x0a],frame(id),[0x12],frame(Buffer.from(name)),[0x18],varint(data.length));
    return {path,id,field:bytes([0x12],frame(link))};
  });
  // DAG-PB links sorted by ASCII name followed by Data {Type: Directory}.
  const root = bytes(...entries.map(e=>e.field),[0x0a,2,8,1]);
  const rootId = cid(0x70,root);
  // DAG-CBOR {roots: [42(h'00' + cid)], version: 1}
  const header = bytes([0xa2,0x65],'roots',[0x81,0xd8,42,0x58,37,0],rootId,[0x67],'version',[1]);
  const out = openSync(target,'w');
  try {
    writeFileSync(out,frame(header));
    writeFileSync(out,frame(bytes(rootId,root)));
    const written = new Set();
    for (const {path,id} of entries) {
      const hash = base32(id);
      if (written.has(hash)) continue;
      const data = readFileSync(path);
      if (!id.equals(cid(0x55,data))) throw Error('File changed during export: '+path);
      writeFileSync(out,frame(bytes(id,data)));
      written.add(hash);
    }
  } finally {
    closeSync(out);
  }
  return base32(rootId);
}
