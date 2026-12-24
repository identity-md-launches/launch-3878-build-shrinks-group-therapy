import { useState } from 'react';
import { isAddressEqual } from 'viem';
import { useConnection } from 'wagmi';
import { useCollection, type CollectionState } from './collection';
import { MAX_RESERVE, WALLET_CAP, useSite } from './config';
import { Gallery } from './Gallery';
import { Mint } from './Mint';
import { AcceptOwnership, OwnerPanel } from './Owner';
import { CopyButton } from './ui';
import { WalletControl, useSwitchToSiteChain } from './Wallet';

export function App() {
  const collection = useCollection();
  const chainSwitch = useSwitchToSiteChain();
  const { address } = useConnection();
  const [walletOpen, setWalletOpen] = useState(false);
  const { data, refreshFrom } = collection;
  const isOwner = Boolean(address && data && isAddressEqual(address, data.owner));
  const isNominee = Boolean(address && data && isAddressEqual(address, data.pendingOwner));

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="header">
        <div className="wrap">
          <a className="brand" href="#main"><img src="./art/wordmark.svg" width={520} height={120} alt="SHRINKS" /></a>
          <nav aria-label="Page sections"><a href="#gallery">Gallery</a><a href="#story">Story</a><a href="#contract">Contract</a></nav>
          <WalletControl open={walletOpen} setOpen={setWalletOpen} chainSwitch={chainSwitch} />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="hero">
          <div className="wrap hero-body">
          <div className="intro">
            <h1>Fifty minutes on the purple couch</h1>
            <p>SHRINKS: Group Therapy is 1,000 comic portraits of crypto degens, free to mint on Ink.</p>
          </div>
          <Mint collection={collection} chainSwitch={chainSwitch} onConnect={() => setWalletOpen(true)} />
          </div>
        <div className="couch"><img src="./art/waiting-room.svg" width={3520} height={512} alt="The therapy group, side by side on one long purple tufted couch" /></div>
      </div>
      {isOwner && <OwnerPanel data={data!} refresh={refreshFrom} disabled={chainSwitch.wrongChain} />}
      {isNominee && <AcceptOwnership refresh={refreshFrom} disabled={chainSwitch.wrongChain} />}
      <Gallery />
      <Story />
      <ContractFacts data={data} />
      </main>
      <footer className="band footer">
        <div className="wrap">
          <img src="./art/wordmark.svg" width={520} height={120} alt="SHRINKS" />
          <p>Group Therapy, Shrink Wrapped Edition</p>
          <a href="#main">Back to the mint</a>
        </div>
      </footer>
    </>
  );
}

function Story() {
  return (
    <section id="story" className="band story" aria-labelledby="story-title">
      <div className="wrap">
        <div className="story-quote">
          <blockquote>They said we needed a shrink. Now they ask us how to buy <em>Bitcoin</em>.</blockquote>
          <img src="./art/dr-inkwell.svg" width={512} height={512} loading="lazy" alt="Dr. Inkwell, an octopus in a lab coat, sitting on the purple couch with a fountain pen" />
        </div>
        <div className="story-text">
          <h2 id="story-title">The converted shrink</h2>
          <p>For years, the minute someone mentioned Bitcoin at dinner, somebody changed the subject. Then the White House announced a Strategic Bitcoin Reserve, and suddenly the family group chat had questions.</p>
          <p>Eleven degens each get fifty minutes on the purple couch to explain mining, memecoins and pixel art. By the twelfth appointment, Dr. Inkwell has switched seats.</p>
        </div>
      </div>
    </section>
  );
}

function ContractFacts({ data }: { data: CollectionState | undefined }) {
  const { contract, chain, explorer } = useSite();
  const pending = contract ? 'Reading…' : 'Known after launch';
  const facts: [string, string][] = [
    ['Price', `0 ETH, plus ${chain.name} network gas`],
    ['Per wallet', `${WALLET_CAP}, for the life of the mint`],
    ['Team reserve', data ? `${data.reserved} of ${MAX_RESERVE} used, inside the 1,000` : `At most ${MAX_RESERVE}, inside the 1,000`],
    ['Royalty', data ? `${data.royaltyBps / 100}%, never above 5%` : 'Starts at 0%, never above 5%'],
    ['Token metadata', data ? (data.frozen ? 'Frozen for good' : data.baseURI ? 'Set, not frozen yet' : 'Not set yet') : pending],
    ['Transfers', 'Plain ERC-721, no fee or block list. Seal one in a Shrink Wrapped pack like any other NFT.'],
  ];
  return (
    <section id="contract" className="band contract" aria-labelledby="contract-title">
      <div className="wrap">
        <div className="section-head">
          <h2 id="contract-title">What the contract says</h2>
          <p>Pieces are numbered in mint order, and the artwork for each number is already decided.</p>
        </div>
        <dl>
          {facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
          <div>
            <dt>Address</dt>
            <dd>{contract ? (
              <><span className="address">{contract}</span>
                <span className="row"><CopyButton value={contract} label="Copy address" />
                  <a href={`${explorer}/address/${contract}`} target="_blank" rel="noreferrer">View the contract on {chain.name} Explorer</a></span></>
            ) : `Not deployed yet. It will be on ${chain.name}, chain ${chain.id}.`}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
