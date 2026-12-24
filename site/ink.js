// Dependency-free EIP-1193 client. Selectors from forge inspect ShrinksEdition methodIdentifiers.
export const ink = {
  chainId:'0xdef1', chainName:'Ink',
  nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},
  rpcUrls:['https://rpc-gel.inkonchain.com'],
  blockExplorerUrls:['https://explorer.inkonchain.com']
};
export const explorer = ink.blockExplorerUrls[0];
export const validAddress = a => /^0x[\da-f]{40}$/i.test(a) && !/^0x0+$/i.test(a);
const hashPattern = /^0x[\da-f]{64}$/i;
const word = x=>x.toString(16).padStart(64,'0');
let nextId = 0;

export async function rpc({method,params=[]}) {
  const id = ++nextId;
  const response = await fetch(ink.rpcUrls[0],{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id,method,params}),signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw Error('Ink RPC unavailable');
  const data = await response.json();
  if (data.error || data.id !== id || !('result' in data)) throw Error('Ink read failed');
  return data.result;
}

export async function switchToInk(wallet) {
  const change = ()=>wallet.request({method:'wallet_switchEthereumChain',params:[{chainId:ink.chainId}]});
  try { await change(); }
  catch (error) {
    if (error.code !== 4902) throw error;
    await wallet.request({method:'wallet_addEthereumChain',params:[ink]});
    if (await wallet.request({method:'eth_chainId'}) !== ink.chainId) await change();
  }
}

export async function snapshot(request,address,account) {
  if (!validAddress(address) || (account && !validAddress(account))) throw Error('Invalid address');
  if (await request({method:'eth_chainId'}) !== ink.chainId) throw Error('Select Ink first.');
  const block = await request({method:'eth_blockNumber'});
  if (!/^0x[\da-f]+$/i.test(block)) throw Error('Missing block');
  async function read(selector) {
    const hex = await request({method:'eth_call',params:[{to:address,data:'0x'+selector},block]});
    if (!hashPattern.test(hex)) throw Error('Unexpected contract response');
    return Number(BigInt(hex));
  }
  const [total,open,used] = await Promise.all([
    read('18160ddd'),read('24bbd049'),account ? read('1e7269c5'+word(account.slice(2))) : null
  ]);
  if (total>1000 || open>1 || used>2) throw Error('Unexpected edition data');
  return {total,open:open===1,remaining:account ? 2-used : null};
}

export function available(state) {
  if (!state?.open) return 0;
  return Math.min(1000-state.total, state.remaining ?? 0);
}

export async function mint(wallet,address,account,quantity) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2) throw Error('Invalid quantity');
  const ask = options=>wallet.request(options);
  const state = await snapshot(ask,address,account);
  if (quantity>available(state)) throw Error('Check remaining supply and allowance.');
  const tx = {chainId:ink.chainId,from:account,to:address,value:'0x0',data:'0xa0712d68'+word(quantity)};
  await ask({method:'eth_call',params:[tx,'latest']});
  const [current] = await ask({method:'eth_accounts'});
  if (current?.toLowerCase()!==account.toLowerCase() || await ask({method:'eth_chainId'}) !== ink.chainId)
    throw Error('Wallet changed. Check your account and network.');
  const hash = await ask({method:'eth_sendTransaction',params:[tx]});
  if (!hashPattern.test(hash)) throw Error('Missing transaction hash');
  return hash;
}

export async function waitForReceipt(hash, request=rpc, attempts=60, delay=3000) {
  for (let i=0;i<attempts;i++) {
    const receipt = await request({method:'eth_getTransactionReceipt',params:[hash]});
    if (receipt) {
      if (receipt.status==='0x1') return 'Mint confirmed on Ink.';
      if (receipt.status==='0x0') return 'Mint reverted. Check the transaction on Ink.';
      break;
    }
    if (i+1<attempts) await new Promise(resolve=>setTimeout(resolve,delay));
  }
  return 'Still pending. Check the explorer before retrying.';
}
