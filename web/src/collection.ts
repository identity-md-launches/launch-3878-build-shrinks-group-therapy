import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Address } from 'viem';
import { useConnection, usePublicClient } from 'wagmi';
import { WALLET_CAP, abi, useSite } from './config';

/** Everything the page shows, read from the contract at one block. */
export function useCollection() {
  const { contract, chain } = useSite();
  const client = usePublicClient({ chainId: chain.id })!;
  const { address } = useConnection();
  const queries = useQueryClient();
  const key = ['collection', contract, address];

  async function read(account: Address | undefined, minBlock = 0n) {
    if (await client.getChainId() !== chain.id) throw new Error(`The RPC is not serving ${chain.name}`);
    const head = await client.getBlockNumber({ cacheTime: 0 });
    // A lagging node must not answer with the state from before a receipt we already hold.
    const blockNumber = head > minBlock ? head : minBlock;
    const at = { address: contract!, abi, blockNumber } as const;
    const [totalSupply, mintOpen, reserved, baseURI, frozen, contractURI, owner, pendingOwner, royalty, minted] = await Promise.all([
      client.readContract({ ...at, functionName: 'totalSupply' }),
      client.readContract({ ...at, functionName: 'mintOpen' }),
      client.readContract({ ...at, functionName: 'reserved' }),
      client.readContract({ ...at, functionName: 'baseURI' }),
      client.readContract({ ...at, functionName: 'baseURIFrozen' }),
      client.readContract({ ...at, functionName: 'contractURI' }),
      client.readContract({ ...at, functionName: 'owner' }),
      client.readContract({ ...at, functionName: 'pendingOwner' }),
      client.readContract({ ...at, functionName: 'royaltyInfo', args: [1n, 10_000n] }),
      account ? client.readContract({ ...at, functionName: 'minted', args: [account] }) : undefined,
    ]);
    return {
      blockNumber, mintOpen, baseURI, frozen, contractURI, owner, pendingOwner,
      total: Number(totalSupply), reserved: Number(reserved),
      royaltyReceiver: royalty[0], royaltyBps: Number(royalty[1]),
      remaining: minted === undefined ? undefined : WALLET_CAP - Number(minted),
    };
  }

  const query = useQuery({
    queryKey: key,
    queryFn: () => read(address),
    enabled: Boolean(contract),
    refetchInterval: 12_000,
    retry: 1,
  });

  return {
    data: query.data,
    failed: query.isError,
    retrying: query.isFetching,
    retry: () => query.refetch(),
    /** Re-read the contract at or after the block a receipt landed in. */
    refreshFrom: async (minBlock: bigint) => {
      await queries.cancelQueries({ queryKey: key });
      return queries.fetchQuery({ queryKey: key, queryFn: () => read(address, minBlock), staleTime: 0, retry: 4, retryDelay: 1500 });
    },
  };
}
export type Collection = ReturnType<typeof useCollection>;
export type CollectionState = NonNullable<Collection['data']>;
