# The mint site, screen by screen

What a visitor can reach in the static export in [`dist/`](../dist/), who sees it, and how each part fails. Written from the source in [`web/src/`](../web/src/). For the look of the site see [DESIGN.md](../DESIGN.md); for what the previous contributor tested see [web/VALIDATION.md](../web/VALIDATION.md).

**Status.** `dist/shrinks.config.json` ships with an empty `contractAddress`, because no contract exists yet. As shipped, the page is a gallery with the mint switched off. Nothing on it has been used against Ink, a real wallet or a pinned IPFS file.

There are two sites in the repository:

| Folder | What it is | Publish it? |
| --- | --- | --- |
| `dist/` (built from `web/`) | The public site: Vite, React, TypeScript, wagmi and viem | **Yes** |
| `site/` | An earlier no-build page kept as the generator's preview. `web/scripts/art.mjs` reads `site/rarity.json` and `site/collection.json` from it, and `checks/site.test.mjs` and `checks/ink.test.mjs` test it | No |

## Try it

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open `http://127.0.0.1:8080/`. The page must be served over HTTP; opening `index.html` from disk does not work because it fetches its settings.

## Settings: `shrinks.config.json`

Read once, when the page opens, from beside `index.html`. Editing it in `dist/` needs no rebuild. Edit [`web/public/shrinks.config.json`](../web/public/shrinks.config.json) too, or the next `npm run build` overwrites `dist/` with a blank address.

| Key | Shipped value | Meaning |
| --- | --- | --- |
| `contractAddress` | `""` | The deployed `ShrinksEdition`. Empty means "not launched" |
| `chain.id`, `chain.name`, `chain.nativeCurrency` | 57073, Ink, ETH | Used for reads and for adding the network to a wallet |
| `chain.rpcUrls` | `https://rpc-gel.inkonchain.com`, `https://rpc-qnd.inkonchain.com` | Public reads, tried in order. No key belongs here: the file is public |
| `chain.explorerUrl` | `https://explorer.inkonchain.com` | Links for addresses, transactions and tokens |
| `ipfsGateway` | `https://ipfs.io/ipfs/` | Where `ipfs://` metadata and images are fetched after a mint |

| Problem | What the visitor sees |
| --- | --- |
| File missing, not JSON, or no RPC listed | A full-page message, "Unable to load the site settings", with a Reload button. Nothing else renders |
| Address empty | Status "Not launched yet", button "Mint not open yet" (disabled), contract section says "Not deployed yet" |
| Address present but not a valid address, or the zero address | Same disabled button, with the note "The contract address in shrinks.config.json is not valid." |
| Address valid but not a `ShrinksEdition`, or the RPCs are down, or the RPC answers for another chain | Status "Not reachable" and a "Try again" button. The page cannot tell a wrong address from an outage |

The supply (1,000), wallet cap (2), reserve cap (20) and royalty cap (5%) shown on the page are constants compiled into the site from [`web/src/config.ts`](../web/src/config.ts), not read from the contract.

## Header

Wordmark, links to Gallery, Story and Contract (from 48rem width), and the wallet button.

**Connect.** Opens a sheet listing wallets found in the browser (EIP-6963 and the classic injected provider) and Coinbase Wallet. On a phone browser without a wallet it instead offers "Open in MetaMask / Coinbase Wallet / Rabby / Phantom" links, which reopen the page inside that wallet's browser, plus Coinbase Smart Wallet. **There is no WalletConnect QR option**; a wallet that is neither injected nor Coinbase cannot connect.

| Failure | Message |
| --- | --- |
| The visitor declines | "You declined the connection. Choose a wallet to try again." |
| Any other connection error | "That wallet did not connect. Open it, unlock it and try again." |
| Desktop with no wallet extension | "No browser wallet found. Coinbase Wallet works without an extension." |

**Connected.** The button shows the short address and opens a sheet with the full address, Copy, an explorer link, Disconnect and, on the wrong network, a switch button.

**Switch to Ink.** Shown in the header (hidden below 30rem width), in the wallet sheet and as the main mint button whenever the wallet is on another chain. It calls `wallet_switchEthereumChain`; if that fails for any reason other than the visitor declining, it calls `wallet_addEthereumChain` with the configured chain and switches again.

| Failure | Message |
| --- | --- |
| Declined | "You declined the switch. Minting on Ink needs it." |
| Anything else | "Unable to switch. Choose Ink in your wallet's network list." |

## Free mint balloon

Available to everyone. Reads `totalSupply`, `mintOpen`, `reserved`, `baseURI`, `baseURIFrozen`, `contractURI`, `owner`, `pendingOwner`, `royaltyInfo` and, when connected, `minted(wallet)`, all at one block, every 12 seconds and after each transaction.

It shows a status word, `N / 1,000 minted` with a progress bar, "This wallet can mint X of 2" (or "2 per wallet" when not connected), a 1-or-2 choice, and one button whose label says what is needed next:

| State, checked in this order | Button | Enabled |
| --- | --- | --- |
| Wallet on another network | Switch to Ink | yes |
| No valid contract address | Mint not open yet | no |
| Contract unreadable | Try again | yes |
| First read still running | Checking the mint… | no |
| 1,000 minted | All 1,000 minted | no |
| Owner has not opened the mint | Mint is closed | no |
| Not connected | Connect to mint | yes |
| Wallet has used both | You minted your 2 | no |
| Otherwise | Mint 1 free / Mint 2 free | yes |

Pressing mint simulates `mint(quantity)` first, then asks the wallet to send it with no value, then waits up to two minutes for the receipt. The success line and the list of new pieces come from the receipt's `Transfer` events, not from the simulation. Each new piece is then looked up through `tokenURI` and the IPFS gateway.

| Failure | Message |
| --- | --- |
| Declined in the wallet | "You declined the request in your wallet. Nothing was sent." |
| Simulation reverts `MintClosed` | "Minting is closed right now. Wait for the team to open it." |
| `WalletLimit` | "This wallet has already minted its 2." |
| `SupplyLimit` | "Fewer pieces are left than you asked for. Choose a smaller number." |
| `ERC721InvalidReceiver` (a smart account without the receiver hook) | "The receiving contract does not accept NFTs. Use another address." |
| Any other revert | "The contract refused this. Reload the page and check its state." |
| No ETH for gas | "This wallet needs a little ETH on Ink to pay for gas." |
| RPC unreachable or timed out | "Unable to reach Ink. Check your connection and try again." |
| Wallet error of another kind | "Your wallet did not complete the request. Open it, check for a pending prompt and try again." |
| Mined but reverted | "The transaction reverted on Ink. Nothing changed." |
| Replaced or cancelled in the wallet | "Your wallet replaced this transaction with a different one, so it did nothing here." |
| No receipt after two minutes | "No receipt from Ink yet, so the result is unknown. Check again before sending another." with a "Check again" button. The mint button stays busy until then |
| Minted, but base URI unset or the gateway cannot serve the metadata | The piece is listed as "Portrait #N" with "The picture appears once its metadata is online." and an explorer link |

Minting is free but the visitor pays Ink gas. The page sets no gas limit; the wallet estimates it.

## Gallery: "Meet the group"

Available to everyone, with no wallet and no contract.

It shows **36 sample portraits bundled with the site** (three per archetype), read from `samples/index.json` and `samples/families.json` next to the page. The entries are the real metadata the generator produces for those token IDs with the bundled seed, and the pictures are local SVG files. **The gallery does not read the chain or IPFS**, and it does not show the other 964 pieces or which pieces have been minted.

- Without a filter it shows one portrait per family; "Show all 36 samples" shows the rest.
- A family filter (a list on wide screens, a select on narrow ones) shows that family's three samples and its count in the 1,000.
- Choosing a portrait opens a dialog with its traits and how many of the 1,000 share each value.
- "Download the full rarity report" downloads `rarity.json`.

If the sample files fail to load, it shows "Unable to load the sample portraits. Check your connection and try again." with a "Load portraits" button.

The `image` fields inside the bundled metadata are `ipfs://` addresses computed locally. They resolve nowhere until the release is pinned.

## Story and contract facts

Static text, then a list read from the contract: price, per-wallet cap, reserve used, royalty, whether metadata is set or frozen, the transfer rule, and the address with Copy and an explorer link. Before an address is configured these show the fixed rules and "Known after launch" or "Not deployed yet".

## Owner settings

Shown only when the connected address equals the contract's `owner()`. Hiding it is a convenience, not a protection: the contract enforces `onlyOwner` and anyone can send the same calls from elsewhere, where they revert. All controls are disabled on the wrong network. Each control simulates, sends one transaction and reports from the receipt's event.

| Control | Contract call | Checked in the page before sending | Notes |
| --- | --- | --- | --- |
| Open the mint / Pause the mint | `setMintOpen` | | Warns when opening while no token metadata is set |
| Set metadata | `setBaseURI` | At least 2 characters and a trailing slash | Replaced by "Frozen for good" after a freeze |
| Set collection details | `setContractURI` | Not empty | |
| Fill in the generated release | none | | Copies `baseURI` or `contractURI` from the site's `rarity.json` into the field. **That is the bundled seed's locally computed value.** It is right only if that exact release is the one pinned. Fails with "Unable to read rarity.json. Paste the address instead." |
| Mint for the team | `reserve` | A full non-zero address; a whole number from 1 to what is left of 20 | Hidden once 20 are used |
| Set royalty | `setRoyalty` | A full non-zero address; 0 to 5 with at most two decimals | |
| Freeze metadata… → Freeze permanently | `freezeBaseURI` | Only offered once a base URI is set; asks for a second press | Irreversible |
| Offer ownership | `transferOwnership` | A full address different from the current owner | The page offers no control for `renounceOwnership` |

Errors are the same list as for minting, plus "The team reserve stops at 20 pieces…", "Set the royalty between 0% and 5%.", "The base URI needs a trailing slash, and neither URI can be empty.", "The base URI is frozen and can no longer change.", "Only the contract owner can do this. Connect the owner wallet." and "Enter a royalty receiver address."

**Accept ownership** appears instead for the address returned by `pendingOwner()` and calls `acceptOwnership`.

A Ledger can use this section only through a browser wallet that fronts it (for example Rabby or MetaMask). The command-line route in the README does not need the site.

## Trust and safety notes for whoever hosts it

- The page is static. It has no backend, cookies, analytics or signing service. It talks to the configured RPCs, the configured IPFS gateway after a mint, and the visitor's wallet. Coinbase Wallet's SDK is bundled with telemetry turned off in its options; its own network behaviour was not inspected.
- Whoever can change `shrinks.config.json` on the host can point visitors at a different contract. Publishing to IPFS fixes the file under the CID; a mutable host does not.
- The site only ever asks a wallet for `mint` and the owner calls above, with zero value. It never asks for a token approval or a signature.
- `og:image` is a relative path unless the site is built with `SITE_URL`, so link previews may show no picture.

## Building and testing

```sh
cd web
npm ci
npm run build      # draws the art into web/public, type-checks, writes ../dist
npm run dev        # development server
npm run preview    # serves the built export
```

`npm run build` from a fresh clone reproduced the committed `dist/` byte for byte when this page was written (Node 22.23, 56 files).

```sh
forge build                       # at the repository root; the test loads the compiled contract
cd web
npx playwright install chromium
npm test
```

`npm test` runs `web/test/e2e.mjs`: the export served from a subpath, a local `anvil` chain with ID 57073, and a mock wallet. It needs Foundry's `anvil` on the path and Chromium's system libraries. On the machine used to write this page Chromium could not start (`libatk-1.0.so.0` missing), so **the browser tests were not re-run here**; the "11 of 11 steps pass" in [web/VALIDATION.md](../web/VALIDATION.md) is the earlier contributor's report.

## The older preview in `site/`

`site/index.html` is a dependency-free page with its own mint logic in `site/ink.js` (raw EIP-1193 calls with hard-coded selectors, one RPC, injected wallets only) and twelve sample portraits. Its address lives in `site/config.js` and is empty, so it shows "Preview" and "Preview only. Mint opens after launch." It has no owner controls and no wallet list. It is covered by `node --test checks/*.test.mjs` with a simulated provider. Do not publish it or fill in its address; it exists so the generator can refresh a preview without a build step.
