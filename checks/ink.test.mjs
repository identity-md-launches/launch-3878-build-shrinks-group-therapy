import test from 'node:test';
import assert from 'node:assert/strict';
import {available,ink,mint,snapshot,switchToInk,validAddress,waitForReceipt} from '../site/ink.js';

const address='0x'+'12'.repeat(20), account='0x'+'ef'.repeat(20);
const hash='0x'+'ab'.repeat(32);
const encode=n=>'0x'+n.toString(16).padStart(64,'0');

function provider({chain=ink.chainId,open=1,total=800,used=0,changed=false,simulate=true}={}) {
  const sent=[];
  const request=async ({method,params})=>{
    if (method==='eth_chainId') return chain;
    if (method==='eth_accounts') return [changed ? address : account];
    if (method==='eth_blockNumber') return '0xfe';
    if (method==='eth_call') {
      const [tx,block]=params;
      assert.equal(tx.to,address);
      if (block==='latest') {
        if (!simulate) throw Error('Mint reverted');
        return '0x';
      }
      assert.equal(block,'0xfe');
      if (tx.data==='0x18160ddd') return encode(total);
      if (tx.data==='0x24bbd049') return encode(open);
      assert.equal(tx.data,'0x1e7269c5'+'0'.repeat(24)+account.slice(2));
      return encode(used);
    }
    if (method==='eth_sendTransaction') { sent.push(params[0]); return hash; }
    throw Error('Unexpected method '+method);
  };
  return {request,sent};
}

test('mint encodes quantity with no payment and uses selected account and Ink',async()=>{
  assert.equal(Number(ink.chainId),57073);
  for(const n of [1,2]) {
    const wallet=provider();
    assert.equal(await mint(wallet,address,account,n),hash);
    assert.deepEqual(wallet.sent,[{chainId:'0xdef1',to:address,from:account,value:'0x0',
      data:'0xa0712d68'+encode(n).slice(2)}]);
  }
});

test('one block for reads, allowance and available supply tracked independently',async()=>{
  const {request}=provider({total:999,used:0});
  const state=await snapshot(request,address,account);
  assert.deepEqual(state,{total:999,open:true,remaining:2});
  assert.equal(available(state),1);
  assert.equal(available(await snapshot(request,address,null)),0);
  assert.equal((await snapshot(provider({used:1}).request,address,account)).remaining,1);
  assert.equal(validAddress(''),false);
  assert.equal(validAddress('0x'+'00'.repeat(20)),false);
  await assert.rejects(snapshot(request,'bad',account));
});

test('closed, sold out, over allowance, failed simulation, chain and account changes block submission',async()=>{
  for (const scenario of [{open:0},{total:1000},{total:999},{used:2},{used:1},
      {chain:'0x1'},{changed:true},{simulate:false},{open:2},{used:3},{total:1001}]) {
    const wallet=provider(scenario);
    await assert.rejects(mint(wallet,address,account,2));
    assert.equal(wallet.sent.length,0);
  }
  for (const n of [0,1.3,3,NaN]) await assert.rejects(mint(provider(),address,account,n));
});

test('unknown network can be added and switched, cancellation never triggers add',async()=>{
  const calls=[];
  await switchToInk({request:async ({method,params})=>{
    calls.push(method);
    if (calls.length===1) throw {code:4902};
    if (method==='wallet_addEthereumChain') assert.deepEqual(params,[ink]);
    if (method==='eth_chainId') return '0x1';
  }});
  assert.deepEqual(calls,['wallet_switchEthereumChain','wallet_addEthereumChain','eth_chainId','wallet_switchEthereumChain']);
  let tries=0;
  await assert.rejects(switchToInk({request:async()=>{tries++;throw {code:4001};}}));
  assert.equal(tries,1);
});

test('receipt confirmation, failure and timeout are distinct',async()=>{
  for (const [result,msg] of [[{status:'0x1'},/confirmed/],[{status:'0x0'},/reverted/],[null,/pending/]]) {
    const request=async ({method,params})=>{
      assert.equal(method,'eth_getTransactionReceipt');
      assert.deepEqual(params,[hash]);
      return result;
    };
    assert.match(await waitForReceipt(hash,request,1,0),msg);
  }
});
