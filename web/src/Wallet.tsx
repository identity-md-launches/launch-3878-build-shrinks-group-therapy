import { useEffect, useState } from 'react';
import { type EIP1193Provider, UserRejectedRequestError } from 'viem';
import { useConnect, useConnection, useConnectors, useDisconnect, type Connector } from 'wagmi';
import { useSite } from './config';
import { OPEN_IN, isMobileBrowser } from './open-in';
import { CopyButton, Dialog, short } from './ui';
import { WALLET_ICONS } from './wallet-icons';

const markOf = (id: string) => WALLET_ICONS[id] && `data:image/svg+xml;utf8,${encodeURIComponent(WALLET_ICONS[id])}`;
const isRejection = (error: unknown): boolean => error instanceof UserRejectedRequestError
  || (typeof error === 'object' && error !== null && 'code' in error && error.code === 4001);

/** Switch, and when the wallet does not know the chain, add it and switch again. */
export function useSwitchToSiteChain() {
  const { chain, explorer } = useSite();
  const { connector, chainId, isConnected } = useConnection();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const switchChain = async () => {
    if (!connector) return;
    setPending(true);
    setError('');
    try {
      const provider = await connector.getProvider() as EIP1193Provider;
      const hexId = `0x${chain.id.toString(16)}` as const;
      const change = () => provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexId }] });
      try { await change(); } catch (first) {
        if (isRejection(first)) throw first;
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: hexId, chainName: chain.name, nativeCurrency: chain.nativeCurrency,
            rpcUrls: [...chain.rpcUrls.default.http], blockExplorerUrls: [explorer],
          }],
        });
        await change();
      }
    } catch (failure) {
      setError(isRejection(failure)
        ? `You declined the switch. Minting on ${chain.name} needs it.`
        : `Unable to switch. Choose ${chain.name} in your wallet's network list.`);
    } finally { setPending(false); }
  };
  return { switchChain, pending, error, wrongChain: isConnected && chainId !== chain.id };
}
export type ChainSwitch = ReturnType<typeof useSwitchToSiteChain>;

export function WalletControl({ open, setOpen, chainSwitch }: {
  open: boolean; setOpen: (open: boolean) => void; chainSwitch: ChainSwitch;
}) {
  const { chain, explorer } = useSite();
  const { address, isConnected } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  // Connecting unmounts the wallet rows, so the sheet closes from here.
  useEffect(() => { if (isConnected) setOpen(false); }, [isConnected, setOpen]);

  return (
    <>
      <div className="wallet">
        {isConnected && chainSwitch.wrongChain && (
          <button className="button button-small button-quiet wallet-switch" onClick={chainSwitch.switchChain} disabled={chainSwitch.pending}>
            {chainSwitch.pending ? 'Switching…' : `Switch to ${chain.name}`}
          </button>
        )}
        <button className="button button-small button-quiet" onClick={() => setOpen(true)}
          aria-label={isConnected && address ? `Wallet ${short(address)}, open wallet menu` : undefined}>
          {isConnected && address ? short(address) : 'Connect'}
        </button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={isConnected ? 'Wallet' : 'Connect a wallet'} className="sheet">
        {isConnected && address ? (
          <>
            <p className="address">{address}</p>
            <div className="sheet-links">
              <CopyButton value={address} label="Copy address" />
              <a href={`${explorer}/address/${address}`} target="_blank" rel="noreferrer">View on {chain.name} Explorer</a>
            </div>
            {chainSwitch.wrongChain && (
              <div className="sheet-switch">
                <p role="status">{chainSwitch.error || 'This wallet is on another network.'}</p>
                <button className="button button-wide" onClick={chainSwitch.switchChain} disabled={chainSwitch.pending}>
                  {chainSwitch.pending ? 'Switching…' : `Switch to ${chain.name}`}
                </button>
              </div>
            )}
            <button className="button button-quiet button-wide" onClick={() => { disconnect(); setOpen(false); }}>Disconnect</button>
          </>
        ) : <WalletRows />}
      </Dialog>
    </>
  );
}

function WalletRows() {
  const mobile = isMobileBrowser();
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, error } = useConnect();
  const named = connectors.some((c) => c.type === 'injected' && c.id !== 'injected');
  const hasInjected = 'ethereum' in window;
  const rows = [...connectors].sort((a, b) => Number(a.type !== 'injected') - Number(b.type !== 'injected'))
    .filter((c) => c.type !== 'injected' || (!mobile && (c.id === 'injected' ? !named && hasInjected : true)));
  const label = (c: Connector) => c.id === 'injected' ? 'Browser wallet'
    : c.id === 'coinbaseWalletSDK' && mobile ? 'Coinbase Smart Wallet' : c.name;
  const mark = (c: Connector) => c.icon ?? (c.id === 'coinbaseWalletSDK' ? markOf('coinbase') : undefined);

  return (
    <>
      <ul className="wallet-rows">
        {mobile && OPEN_IN.map((wallet) => (
          <li key={wallet.id}>
            <a className="wallet-row" href={wallet.href(location.href)}>
              <img src={markOf(wallet.id)} width={28} height={28} alt="" /><span>Open in {wallet.name}</span>
            </a>
          </li>
        ))}
        {rows.map((c) => (
          <li key={c.uid}>
            <button className="wallet-row" disabled={isPending} onClick={() => connect({ connector: c })}>
              {mark(c) ? <img src={mark(c)} width={28} height={28} alt="" /> : (
                <svg className="wallet-mark" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><path d="M4 9h20v13H4zM4 9l14-4v4M18 14h6v4h-6z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" /></svg>
              )}
              <span>{label(c)}{isPending && variables?.connector === c ? ', opening…' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="note" role="status">
        {error ? (isRejection(error) ? 'You declined the connection. Choose a wallet to try again.' : 'That wallet did not connect. Open it, unlock it and try again.')
          : !mobile && !named && !hasInjected ? 'No browser wallet found. Coinbase Wallet works without an extension.' : ''}
      </p>
    </>
  );
}
