// Drives the exported site in dist/ against the compiled ShrinksEdition on a local anvil chain.
// Nothing leaves this machine: the public RPCs and the IPFS gateway are answered locally.
// `node test/e2e.mjs` runs both groups at once, each with its own chain. `node test/e2e.mjs page` or
// `node test/e2e.mjs chain` runs one. A run that takes over 90 seconds is stopped and counts as failed.
// Needs `forge build` at the repository root, a fresh `npm run build`, anvil, and Playwright's Chromium.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const group = process.argv[2];
if (!group) {
  const runs = ['page', 'chain'].map((name) => new Promise((done) => {
    spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: 'inherit' }).on('exit', (code) => done(code ?? 1));
  }));
  process.exit((await Promise.all(runs)).some(Boolean) ? 1 : 0);
}
setTimeout(() => { console.log(`FAIL ${group}: stopped after 90 seconds`); process.exit(1); }, 90_000).unref();

const root = fileURLToPath(new URL('../../', import.meta.url));
const { chromium } = await import(process.env.IMD_PLAYWRIGHT ? pathToFileURL(process.env.IMD_PLAYWRIGHT).href : 'playwright');
const { decodeFunctionResult, encodeFunctionData } = await import('viem');
const artifact = JSON.parse(readFileSync(join(root, 'out/ShrinksEdition.sol/ShrinksEdition.json'), 'utf8'));
const samples = JSON.parse(readFileSync(join(root, 'dist/samples/index.json'), 'utf8'));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const OWNER = '0x506AEC168001d147af25844cCa71d53ca8235C52';
const user = (n) => '0x' + String(n).repeat(40);
const INK = '0xdef1';

// Serve dist/ from a subpath, as a gateway would.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^\/ipfs\/cid\//, '');
  const file = join(root, 'dist', path || 'index.html');
  if (!request.url.startsWith('/ipfs/cid/') || !existsSync(file)) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `http://127.0.0.1:${server.address().port}/ipfs/cid/`;

const port = group === 'page' ? 8547 : 8548;
const anvil = spawn('anvil', ['--chain-id', '57073', '--port', String(port), '--auto-impersonate', '--silent'], { stdio: 'ignore' });
process.on('exit', () => anvil.kill('SIGKILL'));
const anvilUrl = `http://127.0.0.1:${port}`;
const post = async (body) => (await fetch(anvilUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
const rpc = async (method, params = []) => {
  const { result, error } = await post({ jsonrpc: '2.0', id: 1, method, params });
  if (error) throw Object.assign(new Error(error.message), { code: error.code, data: error.data });
  return result;
};
for (let i = 0; i < 50; i++) { try { await rpc('eth_chainId'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }

const send = async (tx) => {
  const hash = await rpc('eth_sendTransaction', [tx]);
  for (;;) { const receipt = await rpc('eth_getTransactionReceipt', [hash]); if (receipt) return receipt; }
};
const [deployer] = await rpc('eth_accounts');
const { contractAddress: contract } = await send({ from: deployer, data: artifact.bytecode.object });
for (const who of [OWNER, ...[1, 2, 3, 4, 5, 6].map(user)]) await rpc('anvil_setBalance', [who, '0xde0b6b3a7640000']);
const read = async (functionName, args = []) => decodeFunctionResult({
  abi: artifact.abi, functionName, data: await rpc('eth_call', [{ to: contract, data: encodeFunctionData({ abi: artifact.abi, functionName, args }) }, 'latest']),
});
const asOwner = (functionName, args = []) => send({ from: OWNER, to: contract, data: encodeFunctionData({ abi: artifact.abi, functionName, args }) });

const browser = await chromium.launch();
/** One visitor: a wallet over EIP-6963, and the public endpoints answered by the local chain. */
async function visit({ address = contract, account, chainId = INK, knowsInk = true, width = 1280, height = 900, userAgent, rpcDown = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, userAgent, reducedMotion: 'reduce' });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  const wallet = { chainId, knowsInk, reject: false, connected: false, calls: [], sent: [], beforeSend: null, account };
  const net = { rpcDown, problems: [] };
  page.on('console', (m) => { if (m.type() === 'error' && !net.rpcDown) net.problems.push(m.text()); });
  page.on('pageerror', (e) => net.problems.push(String(e)));
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const url = new URL(route.request().url());
    if (/^rpc-(gel|qnd)\.inkonchain\.com$/.test(url.hostname)) {
      if (net.rpcDown) return route.abort();
      return route.fulfill({ json: await post(JSON.parse(route.request().postData())), headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.hostname === 'ipfs.io') {
      const [, id, ext] = url.pathname.match(/\/(\d+)\.(json|png)$/) ?? [];
      const headers = { 'access-control-allow-origin': '*' };
      if (ext === 'json') return route.fulfill({ json: { ...samples[0], name: `SHRINKS #${id} — Test Portrait`, image: `ipfs://images/${id}.png` }, headers });
      return route.fulfill({ path: join(root, 'dist/favicon.png'), headers });
    }
    net.problems.push(`unexpected request to ${url.href}`);
    return route.abort();
  });
  if (address) {
    await context.route('**/shrinks.config.json', async (route) => {
      const config = JSON.parse(readFileSync(join(root, 'dist/shrinks.config.json'), 'utf8'));
      return route.fulfill({ json: { ...config, contractAddress: address } });
    });
  }
  if (account) {
    await page.exposeFunction('walletRequest', async (method, params) => {
      wallet.calls.push({ method, params });
      const fail = (code, message) => ({ error: { code, message } });
      switch (method) {
        case 'eth_requestAccounts':
          if (wallet.reject) return fail(4001, 'User rejected');
          wallet.connected = true;
          return { result: [wallet.account] };
        case 'eth_accounts': return { result: wallet.connected ? [wallet.account] : [] };
        case 'eth_chainId': return { result: wallet.chainId };
        case 'wallet_switchEthereumChain':
          if (wallet.reject) return fail(4001, 'User rejected');
          if (!wallet.knowsInk) return fail(4902, 'Unrecognized chain ID');
          wallet.chainId = params[0].chainId;
          return { result: null, chain: wallet.chainId };
        case 'wallet_addEthereumChain': wallet.knowsInk = true; return { result: null };
        case 'eth_sendTransaction': {
          if (wallet.reject) return fail(4001, 'User rejected');
          const [tx] = params;
          wallet.sent.push(tx);
          if (wallet.beforeSend) return { result: await wallet.beforeSend(tx) };
          // Rainbow replaces the page's limit with its own estimate times 1.1.
          const gas = BigInt(await rpc('eth_estimateGas', [tx])) * 11n / 10n;
          return { result: await rpc('eth_sendTransaction', [{ ...tx, gas: '0x' + gas.toString(16) }]) };
        }
        case 'wallet_requestPermissions': case 'wallet_revokePermissions': case 'wallet_getCapabilities': return fail(-32601, 'Unsupported');
        default: try { return { result: await rpc(method, params) }; } catch (e) { return fail(e.code, e.message); }
      }
    });
    await page.addInitScript(() => {
      const listeners = {};
      const provider = {
        on: (event, fn) => { (listeners[event] ??= []).push(fn); },
        removeListener: (event, fn) => { listeners[event] = (listeners[event] ?? []).filter((x) => x !== fn); },
        request: async ({ method, params }) => {
          const { result, error, chain } = await window.walletRequest(method, params);
          if (error) throw Object.assign(new Error(error.message), error);
          if (chain) for (const fn of listeners.chainChanged ?? []) fn(chain);
          return result;
        },
      };
      const info = { uuid: '7b2c7d1e-2f0b-4a53-9d0e-2f6d1c1a0001', name: 'Test Wallet', rdns: 'test.wallet', icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' };
      const announce = () => dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: Object.freeze({ info, provider }) }));
      addEventListener('eip6963:requestProvider', announce);
      announce();
    });
  }
  await page.goto(home);
  await page.getByRole('heading', { level: 1 }).waitFor();
  const mintButton = page.locator('.button-mint');
  return {
    page, wallet, net, mintButton,
    status: page.locator('.balloon .tx [role=status]'),
    connect: async () => {
      await page.getByRole('button', { name: 'Connect', exact: true }).click();
      await page.getByRole('button', { name: 'Test Wallet' }).click();
      await page.getByRole('button', { name: /open wallet menu/ }).waitFor();
    },
    label: (text) => mintButton.filter({ hasText: text }).waitFor({ timeout: 10000 }),
    says: (locator, text) => locator.filter({ hasText: text }).waitFor({ timeout: 10000 }),
    shot: async (name, options = {}) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`), ...options }); },
    close: async () => { assert.deepEqual(net.problems, [], 'no console errors or stray requests'); await context.close(); },
  };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const steps = [];
const step = (name, run, needs = 'page') => { if (needs === group) steps.push([name, run]); };

step('as shipped: not launched, gallery reads metadata, dialogs behave', async () => {
  const v = await visit({ address: null, account: user(1) });
  await v.label('Mint not open yet');
  assert.ok(await v.mintButton.isDisabled());
  const panels = v.page.locator('.panels button');
  await panels.first().waitFor();
  assert.equal(await panels.count(), 12);
  await v.page.getByRole('button', { name: 'Show all 36 samples' }).click();
  assert.equal(await panels.count(), 36);
  await v.page.locator('.roster').getByRole('button', { name: /Dr\. Inkwell/ }).click();
  assert.equal(await panels.count(), 3);
  await panels.first().click();
  const dialog = v.page.getByRole('dialog');
  await dialog.waitFor();
  const doctor = samples.find((s) => s.attributes[0].value === 'Dr. Inkwell');
  assert.equal(await dialog.locator('tbody tr').count(), doctor.attributes.length);
  await v.shot('detail-1280');
  await v.page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await panels.first().evaluate((node) => node === document.activeElement), 'focus returns to the portrait');
  await v.connect();
  await v.close();
});

step('keyboard only: skip link, connect sheet, Escape restores focus', async () => {
  const v = await visit({ address: null, account: user(1) });
  await v.page.keyboard.press('Tab');
  assert.equal(await v.page.evaluate(() => document.activeElement.textContent), 'Skip to content');
  for (let i = 0; i < 5; i++) await v.page.keyboard.press('Tab');
  assert.equal(await v.page.evaluate(() => document.activeElement.textContent), 'Connect');
  assert.notEqual(await v.page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none');
  await v.page.keyboard.press('Enter');
  await v.page.getByRole('dialog').waitFor();
  await v.shot('connect-1280');
  await v.page.keyboard.press('Escape');
  assert.equal(await v.page.evaluate(() => document.activeElement.textContent), 'Connect');
  await v.close();
});

step('phone: open-in links, no sideways scroll at 320 and 390, mint above the fold', async () => {
  const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  for (const width of [320, 390]) {
    const v = await visit({ width, height: 844, userAgent });
    await v.label('Mint is closed');
    assert.equal(await overflow(v.page), 0);
    const box = await v.mintButton.boundingBox();
    assert.ok(box.y + box.height < 844, `mint button ends at ${box.y + box.height}`);
    await v.shot(`first-${width}`);
    await v.shot(`page-${width}`, { fullPage: true });
    await v.page.getByRole('button', { name: 'Connect', exact: true }).click();
    const rows = await v.page.locator('.wallet-row').allTextContents();
    assert.deepEqual(rows, ['Open in MetaMask', 'Open in Coinbase Wallet', 'Open in Rabby', 'Open in Phantom', 'Coinbase Smart Wallet']);
    assert.match(await v.page.getByRole('link', { name: 'Open in Rabby' }).getAttribute('href'), /_cmd=open-dapp&dapp=http/);
    await v.shot(`connect-${width}`);
    await v.close();
  }
});

step('wrong network: unknown chain is added with the configured values, then switched', async () => {
  const v = await visit({ account: user(1), chainId: '0x1', knowsInk: false });
  await v.connect();
  await v.label('Switch to Ink');
  v.wallet.reject = true;
  await v.mintButton.click();
  await v.says(v.page.locator('.balloon .note'), 'You declined the switch');
  v.wallet.reject = false;
  await v.shot('wrong-network-1280');
  await v.mintButton.click();
  await v.label('Mint is closed');
  const { params: [added] } = v.wallet.calls.find((c) => c.method === 'wallet_addEthereumChain');
  assert.deepEqual([added.chainId, added.chainName, added.rpcUrls[0], added.blockExplorerUrls[0]],
    [INK, 'Ink', 'https://rpc-gel.inkonchain.com', 'https://explorer.inkonchain.com']);
  assert.equal(v.wallet.sent.length, 0);
  await v.close();
});

step('wrong network at 320: header stays clear of the headline, the wallet sheet can switch', async () => {
  const v = await visit({ account: user(1), chainId: '0x1', width: 320, height: 844 });
  await v.connect();
  await v.label('Switch to Ink');
  const bottom = async (locator) => { const b = await locator.boundingBox(); return b.y + b.height; };
  assert.ok(await bottom(v.page.locator('.header')) <= (await v.page.locator('h1').boundingBox()).y + 4);
  assert.ok((await v.page.locator('.quantity').boundingBox()).height >= 44);
  assert.equal(await overflow(v.page), 0);
  await v.page.getByRole('button', { name: /open wallet menu/ }).click();
  await v.shot('wrong-network-320');
  await v.page.getByRole('dialog').getByRole('button', { name: 'Switch to Ink' }).click();
  await v.label('Mint is closed');
  await v.page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await v.page.getByRole('button', { name: 'Connect', exact: true }).waitFor();
  await v.close();
});

step('owner: every setting, reported from its event', async () => {
  const v = await visit({ account: OWNER });
  await v.connect();
  const panel = v.page.locator('.owner');
  await panel.waitFor();
  const setting = (title) => panel.locator('.setting').filter({ has: v.page.getByRole('heading', { name: title }) });
  const base = setting('Token metadata');
  await base.getByLabel('Metadata folder').fill('ipfs://no-slash');
  await base.getByRole('button', { name: 'Set metadata' }).click();
  await v.says(base.locator('.field-error'), 'ending in a slash');
  await v.shot('owner-1280', { fullPage: true });
  await base.getByRole('button', { name: 'Fill in' }).click();
  await base.getByRole('button', { name: 'Set metadata' }).click();
  await v.says(base.locator('[role=status]'), 'Token metadata now starts with ipfs://');
  const details = setting('Collection details');
  await details.getByRole('button', { name: 'Fill in' }).click();
  await details.getByRole('button', { name: 'Set collection details' }).click();
  await v.says(details.locator('[role=status]'), 'collection.json');
  const reserve = setting('Team reserve');
  await reserve.getByLabel('Send to').fill(user(9));
  await reserve.getByLabel('How many').fill('21');
  await reserve.getByRole('button', { name: 'Mint for the team' }).click();
  await v.says(reserve.locator('.field-error'), 'from 1 to 20');
  await reserve.getByLabel('How many').fill('3');
  await reserve.getByRole('button', { name: 'Mint for the team' }).click();
  await v.says(reserve.locator('[role=status]'), 'Pieces #1 to #3 went to');
  const royalty = setting('Royalty');
  await royalty.getByLabel('Pay to').fill(user(9));
  await royalty.getByLabel('Percent').fill('5.01');
  await royalty.getByRole('button', { name: 'Set royalty' }).click();
  await v.says(royalty.locator('.field-error'), 'from 0 to 5');
  await royalty.getByLabel('Percent').fill('2.5');
  await royalty.getByRole('button', { name: 'Set royalty' }).click();
  await v.says(royalty.locator('[role=status]'), 'Royalty is now 2.5%');
  const open = setting('Public mint');
  await open.getByRole('button', { name: 'Open the mint' }).click();
  await v.says(open.locator('[role=status]'), 'The mint is open.');
  await v.says(v.page.locator('.state'), 'Mint open');
  const owner = setting('Ownership');
  await owner.getByLabel('New owner').fill(user(6));
  await owner.getByRole('button', { name: 'Offer ownership' }).click();
  await v.says(owner.locator('[role=status]'), 'can now accept ownership');
  assert.deepEqual([await read('mintOpen'), await read('reserved'), await read('totalSupply'), (await read('royaltyInfo', [1n, 10000n]))[1], (await read('pendingOwner'))],
    [true, 3n, 3n, 250n, user(6)]);
  assert.ok(v.wallet.sent.every((tx) => BigInt(tx.value ?? 0) === 0n && tx.gas === undefined));
  await v.close();
}, 'chain');

step('mint: receipt names the pieces, picture comes from tokenURI, allowance runs out', async () => {
  const v = await visit({ account: user(2) });
  await v.label('Connect to mint');
  await v.shot('live-1280');
  await v.shot('page-1280', { fullPage: true });
  await v.mintButton.click();
  await v.page.getByRole('button', { name: 'Test Wallet' }).click();
  await v.label('Mint 1 free');
  v.wallet.reject = true;
  await v.mintButton.click();
  await v.says(v.status, 'You declined the request');
  v.wallet.reject = false;
  await v.page.locator('.quantity label').nth(1).click();
  await v.label('Mint 2 free');
  await v.mintButton.click();
  await v.says(v.status, 'You minted #4 and #5.');
  await v.label('You minted your 2');
  await v.page.getByText('Test Portrait').first().waitFor();
  assert.equal((await read('ownerOf', [5n])).toLowerCase(), user(2));
  assert.equal(await v.page.locator('.count strong').textContent(), '5');
  await v.shot('minted-1280');
  await v.close();
}, 'chain');

step('receipts decide: reverted, and mined without issuing anything', async () => {
  const v = await visit({ account: user(3) });
  await v.connect();
  await v.label('Mint 1 free');
  v.wallet.beforeSend = async (tx) => {
    await asOwner('setMintOpen', [false]);
    const hash = await rpc('eth_sendTransaction', [{ ...tx, gas: '0x30d40' }]);
    await asOwner('setMintOpen', [true]);
    return hash;
  };
  await v.mintButton.click();
  await v.says(v.status, 'The transaction reverted on Ink. Nothing changed.');
  assert.equal(await read('balanceOf', [user(3)]), 0n);
  v.wallet.beforeSend = (tx) => rpc('eth_sendTransaction', [{ from: tx.from, to: user(3), value: '0x0' }]);
  await v.label('Mint 1 free');
  await v.mintButton.click();
  await v.says(v.status, 'issued no portrait');
  await v.close();
}, 'chain');

step('RPC down, then back', async () => {
  const v = await visit({ rpcDown: true, width: 390, height: 844 });
  await v.label('Try again');
  await v.shot('rpc-down-390');
  v.net.rpcDown = false;
  await v.mintButton.click();
  await v.label('Mint is closed');
  await v.close();
});

step('last piece and minted out, widest values at 320', async () => {
  let slot = -1;
  for (let i = 0; i < 20 && slot < 0; i++) {
    const key = '0x' + i.toString(16).padStart(64, '0');
    const before = await rpc('eth_getStorageAt', [contract, key, 'latest']);
    if (BigInt(before) !== 5n) continue;
    await rpc('anvil_setStorageAt', [contract, key, '0x' + (999).toString(16).padStart(64, '0')]);
    if (await read('totalSupply') === 999n) slot = i; else await rpc('anvil_setStorageAt', [contract, key, before]);
  }
  assert.ok(slot >= 0);
  const v = await visit({ account: user(4), width: 320, height: 844 });
  await v.connect();
  await v.label('Mint 1 free');
  assert.ok(await v.page.locator('.quantity input').nth(1).isDisabled(), 'only one is left');
  assert.equal(await overflow(v.page), 0);
  await v.mintButton.click();
  await v.says(v.status, 'You minted #1000.');
  await v.label('All 1,000 minted');
  assert.equal(await overflow(v.page), 0);
  await v.shot('minted-320', { fullPage: true });
  await v.close();
}, 'chain');

step('handover and freeze', async () => {
  const v = await visit({ account: user(6), width: 390, height: 844 });
  await v.connect();
  const accept = v.page.locator('.owner');
  await accept.getByRole('button', { name: 'Accept ownership' }).click();
  await v.page.getByRole('heading', { name: 'Owner settings' }).waitFor();
  assert.equal(await read('owner'), user(6));
  await v.page.getByRole('button', { name: 'Freeze metadata…' }).click();
  await v.page.getByRole('button', { name: 'Keep it editable' }).click();
  await v.page.getByRole('button', { name: 'Freeze metadata…' }).click();
  await v.page.getByRole('button', { name: 'Freeze permanently' }).click();
  await v.page.getByText('Token metadata is frozen at').waitFor();
  assert.equal(await read('baseURIFrozen'), true);
  assert.equal(await overflow(v.page), 0);
  await v.shot('owner-390', { fullPage: true });
  await v.close();
}, 'chain');

let failed = 0;
for (const [name, run] of steps) {
  const started = Date.now();
  try { await run(); console.log(`ok   [${group}] ${name} (${Date.now() - started} ms)`); }
  catch (error) { failed++; console.log(`FAIL [${group}] ${name}\n     ${String(error.stack).split('\n').slice(0, 14).join('\n     ')}`); }
}
console.log(`[${group}] ${steps.length - failed} of ${steps.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
