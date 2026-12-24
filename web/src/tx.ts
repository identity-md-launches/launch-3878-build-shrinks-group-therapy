import { useState } from 'react';
import {
  BaseError, ContractFunctionRevertedError, HttpRequestError, InsufficientFundsError, TimeoutError, UserRejectedRequestError,
  type ContractFunctionArgs, type Hash, type TransactionReceipt,
} from 'viem';
import { useConnection, usePublicClient, useWriteContract } from 'wagmi';
import { abi, useSite } from './config';

type WriteName = 'mint' | 'setMintOpen' | 'reserve' | 'setRoyalty' | 'setBaseURI' | 'setContractURI' | 'freezeBaseURI'
  | 'transferOwnership' | 'acceptOwnership';
export type TxState =
  | { phase: 'idle' }
  | { phase: 'wallet' }
  | { phase: 'pending'; hash: Hash }
  | { phase: 'unknown'; hash: Hash; message: string }
  | { phase: 'done' | 'failed'; hash?: Hash; message: string };

const reverts: Record<string, string> = {
  MintClosed: 'Minting is closed right now. Wait for the team to open it.',
  WalletLimit: 'This wallet has already minted its 2.',
  SupplyLimit: 'Fewer pieces are left than you asked for. Choose a smaller number.',
  ZeroQuantity: 'Choose at least 1.',
  ReserveLimit: 'The team reserve stops at 20 pieces. Choose a smaller number.',
  RoyaltyLimit: 'Set the royalty between 0% and 5%.',
  InvalidURI: 'The base URI needs a trailing slash, and neither URI can be empty.',
  Frozen: 'The base URI is frozen and can no longer change.',
  OwnableUnauthorizedAccount: 'Only the contract owner can do this. Connect the owner wallet.',
  ERC2981InvalidDefaultRoyaltyReceiver: 'Enter a royalty receiver address.',
  ERC721InvalidReceiver: 'The receiving contract does not accept NFTs. Use another address.',
};

export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return 'You declined the request in your wallet. Nothing was sent.';
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      return reverts[revert.data?.errorName ?? ''] ?? 'The contract refused this. Reload the page and check its state.';
    }
    if (error.walk((e) => e instanceof InsufficientFundsError)) return 'This wallet needs a little ETH on Ink to pay for gas.';
    if (error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError)) {
      return 'Unable to reach Ink. Check your connection and try again.';
    }
  }
  if (typeof error === 'object' && error && 'code' in error && error.code === 4001) {
    return 'You declined the request in your wallet. Nothing was sent.';
  }
  return 'Your wallet did not complete the request. Open it, check for a pending prompt and try again.';
}

/** Simulate, ask the wallet, then report only what the mined receipt says. */
export function useTx() {
  const { contract, chain } = useSite();
  const client = usePublicClient({ chainId: chain.id })!;
  const { address } = useConnection();
  const { mutateAsync: writeContract } = useWriteContract();
  const [state, setState] = useState<TxState>({ phase: 'idle' });
  const [again, setAgain] = useState<(() => void) | null>(null);

  async function follow(hash: Hash, report: (receipt: TransactionReceipt) => Promise<string>) {
    setState({ phase: 'pending', hash });
    let replacement: 'cancelled' | 'replaced' | 'repriced' | undefined;
    let receipt: TransactionReceipt;
    try {
      receipt = await client.waitForTransactionReceipt({
        hash, timeout: 120_000, onReplaced: ({ reason }) => { replacement = reason; },
      });
    } catch {
      setAgain(() => () => void follow(hash, report));
      setState({ phase: 'unknown', hash, message: 'No receipt from Ink yet, so the result is unknown. Check again before sending another.' });
      return;
    }
    const mined = receipt.transactionHash;
    if (replacement === 'cancelled' || replacement === 'replaced') {
      setState({ phase: 'failed', hash: mined, message: 'Your wallet replaced this transaction with a different one, so it did nothing here.' });
    } else if (receipt.status !== 'success') {
      setState({ phase: 'failed', hash: mined, message: 'The transaction reverted on Ink. Nothing changed.' });
    } else {
      setState({ phase: 'done', hash: mined, message: await report(receipt) });
    }
  }

  async function run(
    functionName: WriteName,
    args: ContractFunctionArgs<typeof abi, 'nonpayable', WriteName>,
    report: (receipt: TransactionReceipt) => Promise<string>,
  ) {
    if (!contract || !address) return;
    const call = { address: contract, abi, functionName, args } as Parameters<typeof client.simulateContract>[0];
    setState({ phase: 'wallet' });
    let hash: Hash;
    try {
      await client.simulateContract({ ...call, account: address });
      hash = await writeContract({ ...call, chainId: chain.id, account: address } as Parameters<typeof writeContract>[0]);
    } catch (error) {
      setState({ phase: 'failed', message: explain(error) });
      return;
    }
    await follow(hash, report);
  }

  return {
    state, run,
    busy: state.phase === 'wallet' || state.phase === 'pending' || state.phase === 'unknown',
    checkAgain: state.phase === 'unknown' ? again : null,
  };
}
export type Tx = ReturnType<typeof useTx>;
