// Exercise the same event handlers as the browser with a small in-memory document.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {start} from '../site/app.js';
import {ink} from '../site/ink.js';

const source = file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const html=source('index.html');
const samples=JSON.parse(source('samples/index.json'));
class Element {
  children=[];
  classList={toggle() {}};
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
function page(t,wallet) {
  const dom=Object.fromEntries(Array.from(html.matchAll(/ id="(.*?)"/g),m=>[m[1],new Element()]));
  const oldDocument=globalThis.document;
  globalThis.document={getElementById:id=>dom[id],createElement:()=>new Element()};
  t.after(()=>{globalThis.document=oldDocument;});
  t.mock.method(globalThis,'setInterval',()=>{});
  t.mock.method(globalThis,'fetch',async (file,options)=>{
    if (file===ink.rpcUrls[0]) {
      const {method,params,id}=JSON.parse(options.body);
      let result;
      if (method==='eth_getTransactionReceipt') result={status:'0x1'};
      else if (method==='eth_chainId') result=ink.chainId;
      else result=await wallet.request({method,params});
      return {ok:true,json:async()=>({id,result})};
    }
    assert.equal(file,'./samples/index.json');
    return {ok:true,json:async()=>samples};
  });
  return dom;
}

test('preview loads twelve local portraits, cycles, opens details and disables mint',async t=>{
  const dom=page(t);
  start('',undefined);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(dom.state.textContent,'Preview');
  assert.ok(dom.action.disabled);
  assert.equal(dom.cards.children.length,12);
  dom.prev.onclick();
  assert.equal(dom.caption.textContent,'Dr. Inkwell');
  dom.next.onclick();
  assert.equal(dom.caption.textContent,'Foil Hat Frank');
  dom.cards.children[3].onclick();
  assert.ok(dom.details.open);
  assert.equal(dom.detailName.textContent,'Gwei Grease');
  assert.equal(dom.traits.children.length,samples[3].attributes.length);
  dom.close.onclick();
  assert.ok(!dom.details.open);
  await dom.wallet.onclick();
  assert.match(dom.message.textContent,/Ethereum wallet/);
});

test('configured wallet updates the page after chain, allowance and account changes',async t=>{
  const handlers={};
  let used=1,total=975,chain='0x1',open=1;
  const wallet={
    on:(event,handler)=>{handlers[event]=handler;},
    async request({method,params}) {
      if (method==='eth_accounts') return ['0x'+'cd'.repeat(20)];
      if (method==='eth_chainId') return chain;
      if (method==='wallet_switchEthereumChain') { chain=ink.chainId; return; }
      if (method==='eth_blockNumber') return '0x42';
      if (method==='eth_sendTransaction') {
        assert.equal(params[0].value,'0x0');
        assert.equal(params[0].data,'0xa0712d68'+'0'.repeat(63)+'2');
        used+=2;
        total+=2;
        return '0x'+'ef'.repeat(32);
      }
      if (method==='eth_call') {
        if(params[1]==='latest') return '0x';
        const n={'18160ddd':total,'24bbd049':open,'1e7269c5':used}[params[0].data.slice(2,10)];
        return '0x'+n.toString(16).padStart(64,'0');
      }
      throw Error('Unexpected wallet call');
    }
  };
  const dom=page(t,wallet);
  start('0x'+'ab'.repeat(20),wallet);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(dom.wallet.textContent,'Switch to Ink');
  await dom.wallet.onclick();
  assert.equal(dom.state.textContent,'Mint open');
  assert.equal(dom.count.textContent,'975');
  assert.equal(dom.remaining.textContent,'1 of 2 left for you');
  assert.equal(dom.action.textContent,'Mint 1 for free');
  assert.ok(dom.plus.disabled);
  used=0;
  await handlers.accountsChanged();
  dom.plus.onclick();
  assert.equal(dom.action.textContent,'Mint 2 for free');
  await dom.action.onclick();
  assert.match(dom.message.textContent,/confirmed/);
  assert.match(dom.receipt.href,/explorer.inkonchain.com\/tx\/0x/);
  assert.equal(dom.count.textContent,'977');
  assert.equal(dom.action.textContent,'Wallet limit reached');
  assert.ok(dom.action.disabled);
  open=0;
  await handlers.chainChanged();
  assert.equal(dom.state.textContent,'Mint closed');
  assert.ok(dom.action.disabled);
});
