import { useQuery } from '@tanstack/react-query';
import { usePublicClient } from 'wagmi';
import { abi, useSite } from './config';

/** The new pieces, shown from the contract's own tokenURI. */
export function MintedPieces({ ids }: { ids: number[] }) {
  return <ul className="pieces">{ids.map((id) => <Piece key={id} id={id} />)}</ul>;
}

function Piece({ id }: { id: number }) {
  const { contract, chain, explorer, ipfsGateway } = useSite();
  const client = usePublicClient({ chainId: chain.id })!;
  const viaGateway = (uri: string) => uri.replace(/^ipfs:\/\//, ipfsGateway);
  const { data, isPending } = useQuery({
    queryKey: ['piece', contract, id],
    retry: 1,
    queryFn: async () => {
      const uri = await client.readContract({ address: contract!, abi, functionName: 'tokenURI', args: [BigInt(id)] });
      if (!uri) return null;
      const response = await fetch(viaGateway(uri), { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error('Metadata unavailable');
      const { name, image } = await response.json() as { name: string; image: string };
      return { name: name.replace(/^.*?—\s*/, ''), image: viaGateway(image) };
    },
  });
  return (
    <li>
      {data && <img src={data.image} width={64} height={64} alt="" />}
      <span>
        <strong>{data ? data.name : `Portrait #${id}`}</strong>
        {!data && <span>{isPending ? 'Fetching the portrait…' : 'The picture appears once its metadata is online.'}</span>}
        <a href={`${explorer}/token/${contract}/instance/${id}`} target="_blank" rel="noreferrer">View #{id} on the explorer</a>
      </span>
    </li>
  );
}
