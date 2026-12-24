// The one place the site gets its addresses, chain, RPCs, ABI and wallets from.
// Values live in public/shrinks.config.json, which is read when the page opens,
// so the contract address can be set in dist/ without rebuilding.
import { createContext, useContext } from 'react';
import { defineChain, fallback, getAddress, http, isAddress, zeroAddress, type Address } from 'viem';
import { createConfig } from 'wagmi';
import { coinbaseWallet, injected } from 'wagmi/connectors';

export { abi } from './abi';
export const SITE_NAME = 'SHRINKS: Group Therapy';
export const MAX_SUPPLY = 1000;
export const WALLET_CAP = 2;
export const MAX_RESERVE = 20;
export const MAX_ROYALTY_BPS = 500;

interface ConfigFile {
  contractAddress: string;
  chain: {
    id: number; name: string; rpcUrls: string[]; explorerUrl: string;
    nativeCurrency: { name: string; symbol: string; decimals: number };
  };
  ipfsGateway: string;
}

export async function loadSite() {
  const response = await fetch('./shrinks.config.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`shrinks.config.json returned ${response.status}`);
  const file = await response.json() as ConfigFile;
  const [firstRpc, ...otherRpcs] = file.chain.rpcUrls;
  if (!firstRpc) throw new Error('shrinks.config.json lists no RPC URL');

  const raw = file.contractAddress.trim();
  const valid = isAddress(raw, { strict: false }) && raw.toLowerCase() !== zeroAddress;
  const contract: Address | undefined = valid ? getAddress(raw) : undefined;
  const explorer = file.chain.explorerUrl.replace(/\/+$/, '');
  const chain = defineChain({
    id: file.chain.id,
    name: file.chain.name,
    nativeCurrency: file.chain.nativeCurrency,
    rpcUrls: { default: { http: [firstRpc, ...otherRpcs] } },
    blockExplorers: { default: { name: `${file.chain.name} Explorer`, url: explorer } },
  });
  const wagmi = createConfig({
    chains: [chain],
    pollingInterval: 1500,
    multiInjectedProviderDiscovery: true,
    connectors: [injected(), coinbaseWallet({ appName: SITE_NAME, preference: { options: 'all', telemetry: false } })],
    transports: {
      [chain.id]: fallback(file.chain.rpcUrls.map((url) => http(url, { batch: true, timeout: 12_000, retryCount: 1 }))),
    },
  });
  return {
    contract, chain, wagmi, explorer,
    addressIsBroken: raw !== '' && !valid,
    ipfsGateway: file.ipfsGateway.replace(/\/*$/, '/'),
  };
}

export type Site = Awaited<ReturnType<typeof loadSite>>;
export const SiteContext = createContext<Site | null>(null);
export function useSite() {
  const site = useContext(SiteContext);
  if (!site) throw new Error('SiteContext is missing');
  return site;
}
