import { useState, type FormEvent, type ReactNode } from 'react';
import { getAddress, isAddress, isAddressEqual, parseEventLogs, zeroAddress, type TransactionReceipt } from 'viem';
import { MAX_RESERVE, MAX_ROYALTY_BPS, abi } from './config';
import type { Collection, CollectionState } from './collection';
import { useTx } from './tx';
import { TxStatus, short } from './ui';

type Refresh = Collection['refreshFrom'];
const nothing = 'The transaction went through, but the contract recorded no change.';
const reread = (refresh: Refresh, receipt: TransactionReceipt) => refresh(receipt.blockNumber).catch(() => undefined);
const okAddress = (value: string) => isAddress(value.trim(), { strict: false }) && value.trim().toLowerCase() !== zeroAddress;

/** Owner settings. One control each, shown only to the wallet that can use them. */
export function OwnerPanel({ data, refresh, disabled }: { data: CollectionState; refresh: Refresh; disabled: boolean }) {
  return (
    <section className="band owner" aria-labelledby="owner-title">
      <div className="wrap">
        <div className="section-head">
          <h2 id="owner-title">Owner settings</h2>
          <p>Only the owner wallet sees this. Each button sends one transaction that you confirm on your wallet.{disabled ? ' Switch to Ink to use them.' : ''}</p>
        </div>
        <fieldset className="settings" disabled={disabled}>
          <legend className="visually-hidden">Contract settings</legend>
          <MintSwitch data={data} refresh={refresh} />
          <BaseUri data={data} refresh={refresh} />
          <ContractUri data={data} refresh={refresh} />
          <Reserve data={data} refresh={refresh} />
          <Royalty data={data} refresh={refresh} />
          <Freeze data={data} refresh={refresh} />
          <Handover data={data} refresh={refresh} />
        </fieldset>
      </div>
    </section>
  );
}

function Setting({ title, now, children }: { title: string; now: ReactNode; children: ReactNode }) {
  return <div className="setting"><div><h3>{title}</h3><p className="now">{now}</p></div><div className="setting-control">{children}</div></div>;
}

/** Validates on submit, points at the field, and keeps what was typed until the receipt lands. */
function useField(initial = '') {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  return { value, error, setError, set: (next: string) => { setValue(next); setError(''); } };
}
function Field({ id, label, hint, field, ...input }: {
  id: string; label: string; hint?: string; field: ReturnType<typeof useField>;
  placeholder?: string; inputMode?: 'numeric' | 'decimal' | 'url';
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} value={field.value} onChange={(event) => field.set(event.target.value)} autoComplete="off" spellCheck={false}
        aria-invalid={field.error ? true : undefined} aria-describedby={`${id}-help`} {...input} />
      <p id={`${id}-help`} className={field.error ? 'field-error' : 'note'}>{field.error || hint}</p>
    </div>
  );
}
const focus = (id: string) => document.getElementById(id)?.focus();

interface Props { data: CollectionState; refresh: Refresh }

function MintSwitch({ data, refresh }: Props) {
  const tx = useTx();
  const next = !data.mintOpen;
  return (
    <Setting title="Public mint" now={data.mintOpen ? 'Open' : 'Closed'}>
      {next && !data.baseURI && <p className="note">Token metadata is not set yet, so minted pieces would have no picture. Set it first.</p>}
      <button className="button" disabled={tx.busy} onClick={() => tx.run('setMintOpen', [next], async (receipt) => {
        const [event] = parseEventLogs({ abi, eventName: 'MintOpenChanged', logs: receipt.logs });
        await reread(refresh, receipt);
        return !event ? nothing : event.args.open ? 'The mint is open.' : 'The mint is paused.';
      })}>{next ? 'Open the mint' : 'Pause the mint'}</button>
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function useReleaseUri(key: 'baseURI' | 'contractURI', field: ReturnType<typeof useField>) {
  return async () => {
    try {
      const report = await (await fetch('./rarity.json')).json() as Record<string, string>;
      field.set(report[key] ?? '');
    } catch { field.setError('Unable to read rarity.json. Paste the address instead.'); }
  };
}

function BaseUri({ data, refresh }: Props) {
  const tx = useTx();
  const field = useField();
  const fill = useReleaseUri('baseURI', field);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const uri = field.value.trim();
    if (uri.length < 2 || !uri.endsWith('/')) { field.setError('Enter the metadata folder address, ending in a slash.'); focus('base-uri'); return; }
    void tx.run('setBaseURI', [uri], async (receipt) => {
      const [log] = parseEventLogs({ abi, eventName: 'BaseURIChanged', logs: receipt.logs });
      await reread(refresh, receipt);
      return log ? `Token metadata now starts with ${log.args.uri}` : nothing;
    });
  };
  return (
    <Setting title="Token metadata" now={data.baseURI || 'Not set'}>
      {data.frozen ? <p className="note">Frozen for good. It can no longer change.</p> : (
        <form onSubmit={submit} noValidate>
          <Field id="base-uri" label="Metadata folder" placeholder="ipfs://bafy…/" inputMode="url" field={field} hint="Pin it to IPFS first. End with a slash." />
          <div className="row"><button className="button" disabled={tx.busy}>Set metadata</button>
            <button type="button" className="link-button" onClick={fill}>Fill in the generated release</button></div>
        </form>
      )}
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function ContractUri({ refresh, data }: Props) {
  const tx = useTx();
  const field = useField();
  const fill = useReleaseUri('contractURI', field);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const uri = field.value.trim();
    if (!uri) { field.setError('Enter the collection.json address.'); focus('contract-uri'); return; }
    void tx.run('setContractURI', [uri], async (receipt) => {
      const [log] = parseEventLogs({ abi, eventName: 'ContractURIUpdated', logs: receipt.logs });
      const now = await reread(refresh, receipt);
      return !log ? nothing : now ? `Collection details now point to ${now.contractURI}` : 'Collection details were updated.';
    });
  };
  return (
    <Setting title="Collection details" now={data.contractURI || 'Not set'}>
      <form onSubmit={submit} noValidate>
        <Field id="contract-uri" label="Collection file" placeholder="ipfs://bafy…/collection.json" inputMode="url" field={field} hint="Marketplaces read the name and banner from it." />
        <div className="row"><button className="button" disabled={tx.busy}>Set collection details</button>
          <button type="button" className="link-button" onClick={fill}>Fill in the generated release</button></div>
      </form>
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function Reserve({ data, refresh }: Props) {
  const tx = useTx();
  const to = useField();
  const amount = useField();
  const left = MAX_RESERVE - data.reserved;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!okAddress(to.value)) { to.setError('Enter a full address, starting with 0x.'); focus('reserve-to'); return; }
    const n = Number(amount.value);
    if (!Number.isInteger(n) || n < 1 || n > left) { amount.setError(`Enter a whole number from 1 to ${left}.`); focus('reserve-amount'); return; }
    void tx.run('reserve', [getAddress(to.value.trim()), BigInt(n)], async (receipt) => {
      const [log] = parseEventLogs({ abi, eventName: 'TeamReserved', logs: receipt.logs });
      await reread(refresh, receipt);
      if (!log) return nothing;
      const first = Number(log.args.firstId), count = Number(log.args.quantity);
      return `${count === 1 ? `Piece #${first}` : `Pieces #${first} to #${first + count - 1}`} went to ${short(log.args.recipient)}.`;
    });
  };
  return (
    <Setting title="Team reserve" now={`${data.reserved} of ${MAX_RESERVE} used, counted in the 1,000`}>
      {left === 0 ? <p className="note">The full reserve has been minted.</p> : (
        <form onSubmit={submit} noValidate>
          <Field id="reserve-to" label="Send to" placeholder="0x…" field={to} hint="A contract must be able to receive NFTs." />
          <Field id="reserve-amount" label="How many" placeholder={String(left)} inputMode="numeric" field={amount} hint={`Up to ${left} more.`} />
          <button className="button" disabled={tx.busy}>Mint for the team</button>
        </form>
      )}
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function Royalty({ data, refresh }: Props) {
  const tx = useTx();
  const to = useField();
  const percent = useField();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!okAddress(to.value)) { to.setError('Enter a full address, starting with 0x.'); focus('royalty-to'); return; }
    const typed = percent.value.trim();
    const bps = Math.round(Number(typed) * 100);
    if (!/^\d+(\.\d{1,2})?$/.test(typed) || bps > MAX_ROYALTY_BPS) { percent.setError('Enter a number from 0 to 5, with at most two decimals.'); focus('royalty-percent'); return; }
    void tx.run('setRoyalty', [getAddress(to.value.trim()), BigInt(bps)], async (receipt) => {
      const [log] = parseEventLogs({ abi, eventName: 'RoyaltyChanged', logs: receipt.logs });
      await reread(refresh, receipt);
      return log ? `Royalty is now ${Number(log.args.bps) / 100}% to ${short(log.args.receiver)}.` : nothing;
    });
  };
  return (
    <Setting title="Royalty" now={data.royaltyBps ? `${data.royaltyBps / 100}% to ${short(data.royaltyReceiver)}` : '0%'}>
      <form onSubmit={submit} noValidate>
        <Field id="royalty-to" label="Pay to" placeholder="0x…" field={to} />
        <Field id="royalty-percent" label="Percent" placeholder="2.5" inputMode="decimal" field={percent} hint="The contract stops at 5%." />
        <button className="button" disabled={tx.busy}>Set royalty</button>
      </form>
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function Freeze({ data, refresh }: Props) {
  const tx = useTx();
  const [asking, setAsking] = useState(false);
  return (
    <Setting title="Freeze metadata" now={data.frozen ? 'Frozen' : 'Can still change'}>
      {data.frozen ? <p className="note">The token metadata address is permanent.</p> : !data.baseURI ? <p className="note">Set the token metadata before you freeze it.</p>
        : !asking ? <button className="button button-quiet" onClick={() => setAsking(true)}>Freeze metadata…</button> : (
          <div className="confirm">
            <p>Freeze token metadata at <span className="address">{data.baseURI}</span>? Nobody can change or repair it afterwards, including you.</p>
            <div className="row">
              <button className="button button-danger" disabled={tx.busy} onClick={() => tx.run('freezeBaseURI', [], async (receipt) => {
                const [log] = parseEventLogs({ abi, eventName: 'BaseURIFrozen', logs: receipt.logs });
                await reread(refresh, receipt);
                return log ? `Token metadata is frozen at ${log.args.finalURI}` : nothing;
              })}>Freeze permanently</button>
              <button className="button button-quiet" disabled={tx.busy} onClick={() => setAsking(false)}>Keep it editable</button>
            </div>
          </div>
        )}
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

function Handover({ data, refresh }: Props) {
  const tx = useTx();
  const to = useField();
  const pending = data.pendingOwner !== zeroAddress;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!okAddress(to.value) || isAddressEqual(getAddress(to.value.trim()), data.owner)) { to.setError('Enter the full address of a different wallet.'); focus('new-owner'); return; }
    void tx.run('transferOwnership', [getAddress(to.value.trim())], async (receipt) => {
      const [log] = parseEventLogs({ abi, eventName: 'OwnershipTransferStarted', logs: receipt.logs });
      await reread(refresh, receipt);
      return log ? `${short(log.args.newOwner)} can now accept ownership. You stay the owner until then.` : nothing;
    });
  };
  return (
    <Setting title="Ownership" now={pending ? `Waiting for ${short(data.pendingOwner)} to accept` : 'Held by this wallet'}>
      <form onSubmit={submit} noValidate>
        <Field id="new-owner" label="New owner" placeholder="0x…" field={to} hint="They must accept from that wallet before anything changes." />
        <button className="button button-quiet" disabled={tx.busy}>Offer ownership</button>
      </form>
      <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
    </Setting>
  );
}

/** For the wallet nominated by the current owner. */
export function AcceptOwnership({ refresh, disabled }: { refresh: Refresh; disabled: boolean }) {
  const tx = useTx();
  return (
    <section className="band owner" aria-labelledby="accept-title">
      <div className="wrap accept">
        <h2 id="accept-title">You were offered ownership</h2>
        <p>Accepting gives this wallet every owner setting of the collection.</p>
        <button className="button" disabled={tx.busy || disabled} onClick={() => tx.run('acceptOwnership', [], async (receipt) => {
          const [log] = parseEventLogs({ abi, eventName: 'OwnershipTransferred', logs: receipt.logs });
          await reread(refresh, receipt);
          return log ? `${short(log.args.newOwner)} is now the owner.` : nothing;
        })}>Accept ownership</button>
        <TxStatus tx={tx} waiting="Sent. Waiting for confirmation." />
      </div>
    </section>
  );
}
