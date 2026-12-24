import { useState } from 'react';
import { isAddressEqual, parseEventLogs, zeroAddress } from 'viem';
import { useConnection } from 'wagmi';
import { MAX_SUPPLY, WALLET_CAP, abi, useSite } from './config';
import type { Collection } from './collection';
import { MintedPieces } from './MintedPieces';
import { useTx } from './tx';
import { TxStatus } from './ui';
import type { ChainSwitch } from './Wallet';

const listIds = (ids: number[]) => new Intl.ListFormat('en').format(ids.map((id) => `#${id}`));

export function Mint({ collection, chainSwitch, onConnect }: {
  collection: Collection; chainSwitch: ChainSwitch; onConnect: () => void;
}) {
  const site = useSite();
  const { address, isConnected } = useConnection();
  const { data, failed, retrying, retry, refreshFrom } = collection;
  const [wanted, setWanted] = useState(1);
  const [pieces, setPieces] = useState<number[]>([]);
  const tx = useTx();

  const left = data ? MAX_SUPPLY - data.total : MAX_SUPPLY;
  const allowed = Math.min(left, data?.remaining ?? WALLET_CAP);
  const quantity = Math.max(1, Math.min(wanted, allowed));
  const live = Boolean(data?.mintOpen && left > 0);
  const canMint = live && isConnected && !chainSwitch.wrongChain && allowed > 0;

  const status = !site.contract ? 'Not launched yet' : failed && !data ? 'Not reachable' : !data ? 'Checking'
    : left === 0 ? 'Minted out' : data.mintOpen ? 'Mint open' : 'Mint closed';

  const mint = () => {
    setPieces([]);
    void tx.run('mint', [BigInt(quantity)], async (receipt) => {
      const ids = parseEventLogs({ abi, eventName: 'Transfer', logs: receipt.logs })
        .filter(({ address: from, args }) => isAddressEqual(from, site.contract!)
          && isAddressEqual(args.from, zeroAddress) && isAddressEqual(args.to, address!))
        .map(({ args }) => Number(args.tokenId));
      await refreshFrom(receipt.blockNumber).catch(() => undefined);
      setPieces(ids);
      return ids.length ? `You minted ${listIds(ids)}.` : 'The transaction went through but issued no portrait to this wallet.';
    });
  };

  let label = `Mint ${quantity} free`;
  let note = `Free. You pay only ${site.chain.name} network gas.`;
  let action: (() => void) | undefined = mint;
  if (chainSwitch.wrongChain) {
    label = chainSwitch.pending ? 'Switching…' : `Switch to ${site.chain.name}`;
    note = chainSwitch.error || 'Your wallet is on another network.';
    action = chainSwitch.pending ? undefined : chainSwitch.switchChain;
  } else if (!site.contract) {
    label = 'Mint not open yet';
    note = site.addressIsBroken ? 'The contract address in shrinks.config.json is not valid.' : 'The contract is not live yet. Meet the group below while you wait.';
    action = undefined;
  } else if (failed && !data) {
    label = retrying ? 'Trying again…' : 'Try again';
    note = `Unable to read the contract from ${site.chain.name}. Check your connection.`;
    action = retrying ? undefined : () => void retry();
  } else if (!data) {
    label = 'Checking the mint…';
    action = undefined;
  } else if (left === 0) {
    label = 'All 1,000 minted';
    note = 'Every portrait has a home.';
    action = undefined;
  } else if (!data.mintOpen) {
    label = 'Mint is closed';
    note = 'The team opens the mint. This page updates by itself.';
    action = undefined;
  } else if (!isConnected) {
    label = 'Connect to mint';
    action = onConnect;
  } else if (allowed === 0) {
    label = 'You minted your 2';
    note = 'Each wallet can mint 2, even after passing one on.';
    action = undefined;
  }
  if (tx.busy) label = tx.state.phase === 'wallet' ? 'Waiting for wallet…' : 'Minting…';

  return (
    <section className="balloon" id="mint" aria-labelledby="mint-title">
      <div className="mint-top">
        <h2 id="mint-title">Free mint</h2>
        <p className={`state ${live ? 'state-live' : ''}`}>{status}</p>
      </div>
      <p className="count"><strong>{data ? data.total.toLocaleString('en') : '–'}</strong> / {MAX_SUPPLY.toLocaleString('en')} minted</p>
      <progress value={data?.total ?? 0} max={MAX_SUPPLY} aria-label="Portraits minted" />
      <p className="allowance">
        {data?.remaining === undefined || left === 0 ? `${WALLET_CAP} per wallet` : `This wallet can mint ${data.remaining} of ${WALLET_CAP}`}
      </p>
      <div className="mint-actions">
        <fieldset className="quantity" disabled={!canMint || tx.busy}>
          <legend className="visually-hidden">How many to mint</legend>
          {[1, 2].map((n) => (
            <label key={n}>
              <input type="radio" name="quantity" value={n} checked={quantity === n} disabled={n > allowed} onChange={() => setWanted(n)} />
              <span>{n}</span>
            </label>
          ))}
        </fieldset>
        <button className="button button-mint" disabled={!action || tx.busy} aria-busy={tx.busy} onClick={action}>
          {tx.busy && <span className="spinner" aria-hidden="true" />}{label}
        </button>
      </div>
      <p className="note">{note}</p>
      <TxStatus tx={tx} waiting={`Sent. Waiting for ${site.chain.name} to confirm.`} />
      {pieces.length > 0 && <MintedPieces ids={pieces} />}
      <svg className="tail" viewBox="0 0 64 46" width="64" height="46" aria-hidden="true">
        <path d="M4 0C8 18 6 32 0 44C24 40 46 26 58 0Z" fill="var(--color-surface)" />
        <path d="M5 1C9 18 7 31 2 43C25 39 46 26 57 1" fill="none" stroke="var(--color-outline)" strokeWidth="4" strokeLinejoin="round" />
      </svg>
    </section>
  );
}
