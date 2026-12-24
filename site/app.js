import { ink, explorer, validAddress, rpc, snapshot, switchToInk, available, mint, waitForReceipt } from './ink.js';

const el = id=>document.getElementById(id);
const write = (id,text)=>{ el(id).textContent=text; };
export function start(address, wallet) {
  const configured = validAddress(address);
  const explain = error=>error.code === 4001 ? 'Wallet request canceled.' :
    (error.message || 'Wallet request failed.').slice(0,180);
  let account, network, state, busy=false, generation=0, quantity=1, readFailed=false;

  function draw() {
    const wrongNetwork = account && network!==ink.chainId;
    const capacity = available(state);
    quantity = Math.min(quantity,Math.max(1,capacity));
    write('quantity',quantity);
    el('minus').disabled = busy || quantity<=1;
    el('plus').disabled = busy || wrongNetwork || quantity>=capacity;
    write('count',state ? state.total.toLocaleString('en-US') : '—');
    el('progress').value = state?.total ?? 0;
    write('remaining',state?.remaining != null ? state.remaining+' of 2 left for you' : '2 per wallet');
    const status = !configured ? (address ? 'Config error' : 'Preview') :
      readFailed ? 'Unavailable' : !state ? 'Checking' :
      state.total===1000 ? 'Sold out' : state.open ? 'Mint open' : 'Mint closed';
    write('state',status);
    el('state').classList.toggle('live',status==='Mint open');
    write('wallet',!account ? 'Connect wallet' : wrongNetwork ? 'Switch to Ink' :
      account.slice(0,6)+'…'+account.slice(-4));
    el('wallet').disabled=busy;
    el('wallet').title=account && !wrongNetwork ? 'Refresh wallet status' : '';
    let label='Mint closed',enabled=false;
    if (configured) {
      if (wrongNetwork) { label='Switch to Ink'; enabled=true; }
      else if (readFailed) { label='Retry Ink read'; enabled=true; }
      else if (!state || !state.open || state.total===1000) label=status;
      else if (!account) { label='Connect wallet'; enabled=true; }
      else if (!capacity) label='Wallet limit reached';
      else { label='Mint '+quantity+' for free'; enabled=true; }
    }
    write('action',busy ? 'Please wait…' : label);
    el('action').disabled = busy || !enabled;
  }

  async function refresh(reset=false) {
    const version=++generation;
    if (reset) {
      state=null;
      account=network=undefined;
      quantity=1;
      draw();
    }
    let current,chain;
    if (wallet) {
      try {
        const [accounts,chainId] = await Promise.all([
          wallet.request({method:'eth_accounts'}),wallet.request({method:'eth_chainId'})
        ]);
        if (validAddress(accounts[0])) current=accounts[0];
        chain=chainId;
      } catch { /* A locked provider should still allow public reads. */ }
    }
    if (version!==generation) return;
    const request = current && chain===ink.chainId ? options=>wallet.request(options) : rpc;
    let latest;
    if (configured) {
      try { latest=await snapshot(request,address,current); }
      catch { latest=null; }
    }
    if (version!==generation) return;
    account=current;
    network=chain;
    state=latest;
    readFailed=configured && !state;
    draw();
  }

  async function interact(tryMint) {
    if (busy) return;
    if (!wallet && !(tryMint && readFailed)) {
      write('message','Open this site in an injected Ethereum wallet to connect.');
      return;
    }
    busy=true;
    draw();
    try {
      if (tryMint && readFailed && !(account && network!==ink.chainId)) {
        write('message','Retrying Ink…');
      } else if (!account) {
        await wallet.request({method:'eth_requestAccounts'});
        if (await wallet.request({method:'eth_chainId'})!==ink.chainId) await switchToInk(wallet);
      } else if (network!==ink.chainId) {
        await switchToInk(wallet);
      } else if (tryMint && configured && available(state)>=quantity) {
        el('receipt').hidden=true;
        write('message','Check your free mint in your wallet.');
        const hash = await mint(wallet,address,account,quantity);
        el('receipt').href=explorer+'/tx/'+hash;
        el('receipt').hidden=false;
        write('message','Submitted. Waiting for confirmation…');
        const result = await waitForReceipt(hash).catch(()=>'Receipt unavailable. Check the explorer before retrying.');
        write('message',result);
        return;
      }
      if (configured) write('message','');
      else write('message','Preview only. Mint opens after launch.');
    } catch (error) { write('message',explain(error)); }
    finally {
      await refresh();
      busy=false;
      draw();
    }
  }

  el('wallet').onclick=()=>interact(false);
  el('action').onclick=()=>interact(true);
  el('minus').onclick=()=>{ quantity=Math.max(1,quantity-1); draw(); };
  el('plus').onclick=()=>{ quantity++; draw(); };
  if (configured) {
    el('contract').href=explorer+'/address/'+address;
    el('contract').hidden=false;
    write('message','');
  } else if (address) write('message','Invalid contract configuration. Mint disabled.');
  for (const event of ['accountsChanged','chainChanged','disconnect']) wallet?.on?.(event,()=>refresh(true));
  draw();
  refresh();
  if (configured) setInterval(()=>{ if (!busy && !document.hidden) refresh(); },15000);
  el('close').onclick=()=>el('details').close();
  gallery().catch(()=>{
    const link=element('a','','See the contact sheet ↗');
    link.href='./contact-sheet.png';
    el('cards').replaceChildren(link);
  });
}

const trait=(item,key)=>item.attributes.find(a=>a.trait_type===key).value;
const nameOf=item=>trait(item,'Archetype');
const number=item=>'#'+String(item.id).padStart(4,'0');
function element(tag,className,text) {
  const node=document.createElement(tag);
  if (className) node.className=className;
  if (text!=null) node.textContent=text;
  return node;
}

function inspect(item) {
  el('detailImage').src=item.local;
  el('detailImage').alt=nameOf(item);
  write('detailName',nameOf(item));
  write('number','SHRINKS '+number(item));
  const rows = item.attributes.map(({trait_type,value,rarity})=>{
    const row=element('tr');
    row.append(element('td','',trait_type),element('td','',value),element('td','',rarity+'%'));
    return row;
  });
  el('traits').replaceChildren(...rows);
  el('details').showModal();
}

async function gallery() {
  const response=await fetch('./samples/index.json');
  if (!response.ok) throw Error('Sample index unavailable');
  const items=await response.json();
  let index=0;
  function feature(offset) {
    index=(index+items.length+offset)%items.length;
    const item=items[index];
    el('featured').src=item.local;
    el('featured').alt=nameOf(item);
    write('caption',nameOf(item));
  }
  feature(0);
  el('next').onclick=()=>feature(1);
  el('prev').onclick=()=>feature(-1);
  el('cover').onclick=()=>inspect(items[index]);
  for (const item of items) {
    const card=element('button','card');
    const img=element('img');
    img.src=item.local;
    img.alt='';
    img.loading='lazy';
    const info=element('span','info');
    info.append(element('span','num',number(item)+' / '+trait(item,'Character')),
      element('span','label',nameOf(item)),element('span','role',trait(item,'Degen type')));
    card.append(img,info);
    card.onclick=()=>inspect(item);
    el('cards').append(card);
  }
}
