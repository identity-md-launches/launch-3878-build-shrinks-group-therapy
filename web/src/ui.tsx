import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSite } from './config';
import type { Tx } from './tx';

export const short = (value: string) => `${value.slice(0, 6)}…${value.slice(-4)}`;

/** Native modal: the browser traps focus, closes on Escape and returns focus to the opener. */
export function Dialog({ open, onClose, title, className = '', children }: {
  open: boolean; onClose: () => void; title: string; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dialog ${className}`} aria-label={title} onClose={onClose}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <div className="dialog-body">
        <div className="dialog-head">
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setResult('Copied'); }
    catch { setResult('Select the address to copy it'); }
    setTimeout(() => setResult(''), 2500);
  };
  return <button className="link-button" onClick={copy}><span aria-live="polite">{result || label}</span></button>;
}

/** One stable live region per action, filled from the receipt. */
export function TxStatus({ tx, waiting }: { tx: Tx; waiting: string }) {
  const { explorer } = useSite();
  const { state } = tx;
  const message = state.phase === 'idle' ? '' : state.phase === 'wallet' ? 'Confirm in your wallet.'
    : state.phase === 'pending' ? waiting : state.message;
  return (
    <div className={`tx tx-${state.phase}`}>
      <p role="status">{message}</p>
      {(('hash' in state && state.hash) || tx.checkAgain) && (
        <p className="tx-links">
          {tx.checkAgain && <button className="link-button" onClick={tx.checkAgain}>Check again</button>}
          {'hash' in state && state.hash && <a href={`${explorer}/tx/${state.hash}`} target="_blank" rel="noreferrer">View transaction</a>}
        </p>
      )}
    </div>
  );
}
