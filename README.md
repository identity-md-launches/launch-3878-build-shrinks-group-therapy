# SHRINKS: Group Therapy - Shrink Wrapped Edition

**They said we needed a shrink. Now they ask us how to buy Bitcoin.**

Eleven crypto degens and the therapist they converted. Group Therapy on Ink.

![One generated portrait from each of the twelve Vol. 01 families](site/contact-sheet.png)

For years, the minute someone mentioned Bitcoin at dinner, somebody changed the subject. Then the White House announced a Strategic Bitcoin Reserve, and suddenly the family group chat had questions. Eleven degens each get fifty minutes on the purple couch to explain mining, memecoins and pixel art. By the twelfth appointment, Dr. Inkwell has switched seats.

This source release is for Chris to launch. It contains no live deployment. The existing Shrink Wrapped contracts are independent. No vault address, $SHRINK balance, backend or signing service is required.

## Contents and checks

| Path | Purpose |
| --- | --- |
| [ShrinksEdition](src/ShrinksEdition.sol) | Non-upgradeable ERC-721 with ERC-2981, symbol SHRINKS |
| [Tests](test/ShrinksEdition.t.sol) | Mint, ownership, supply, metadata, transfers, receiver callbacks and mock pack vault |
| [Deployment script](script/Deploy.s.sol) · [script tests](test/Deploy.t.sol) | Creates one collection (no constructor arguments) and optionally applies launch settings, all from environment variables |
| [Generator](art/generate.mjs) | Layered vector sources, PNG export, rarity, JSON and two CARs |
| [Generator guide](generator/README.md) · [Rarity report](generator/rarity-report.md) | One command for quick previews, the rarity report, token ranking and the full release |
| [Site source](web/) · [Static export](dist/) | The public mint, gallery and owner settings. Vite, React and TypeScript. **Publish `dist/`.** |
| [Design](DESIGN.md) · [Site validation](web/VALIDATION.md) | The site's design system, and what was and was not checked |
| [Generator preview](site/) | The generator's own no-build preview. The site build reads its rarity report and collection file. Do not publish it. |
| [Sample metadata](site/samples/index.json) · [Collection](site/collection.json) · [Banner](site/banner.png) · [Rarity](site/rarity.json) | Outputs from the bundled seed |

Use Foundry with **solc 0.8.26** installed, Node.js 22+ and optionally Python 3 for the independent release check. Run from the project root. The contract and generator dependencies are vendored; only the site in `web/` uses npm. No package installation, environment file, RPC or private key is needed for the checks.

```sh
forge build
FOUNDRY_FUZZ_SEED=0x23fb7b02b9805b09b952f7e02eedc97bc1950d81244863e35ea030d09a8c0b26 forge test
forge fmt --check
node --test checks/*.test.mjs
```

The site tests use a simulated provider and page to exercise the mint controls and gallery. Foundry tests use the local EVM. Review the final code and operator procedures independently before launch. The tests do not constitute a security audit.

## Generate the edition

```sh
node art/generate.mjs
python3 checks/release.py edition
```

Allow several minutes and roughly 500 MB of disk. The default seed is `SHRINKS / purple couch / vol.01`. Use a **fresh** output directory for each run. The generator refuses to overwrite an existing release. The optional `--preview` flag deliberately refreshes the tracked gallery, report, wordmark, collection JSON, contact sheet and banner in `site/`. To try another seed, omit that flag until ready to adopt the new sample set.

```sh
node art/generate.mjs --seed "Another fifty minutes" --out edition-alternate --preview
python3 checks/release.py edition-alternate
```

To look at a few portraits or the rarity tables without the full run, use the single entry point in [generator/](generator/README.md). Its `release` command is the same run as above.

```sh
node generator/shrinks.mjs preview --ids 1-12
node generator/shrinks.mjs report
```

Keep adopted releases in separate directories outside previous releases when publishing. The full generated files and large CARs stay out of the source repository. This project ships their reproducible sources and one actual vector sample per family.

| Under the output directory | Meaning |
| --- | --- |
| `svg/1.svg` through `svg/1000.svg` | Original, self-contained SVG scenes with named groups |
| `images/` | 1,000 square 1024 × 1024 PNGs plus cover and banner |
| `metadata/` | `1.json` through `1000.json` plus `collection.json` |
| `contact-sheet.png`, `rarity.json` | Sample IDs, counts, observed percentages, seed, weights, duplicate checks and final URIs |
| `images.car`, `metadata.car` | Ready-to-import images and metadata directories with distinct roots |

The cast and relative integer weights live in [cast.mjs](art/cast.mjs). The archetype fixes species, degen type, signature and bubble subject. Nonna and Bea keep their signature frames. Other draws include clothing cut and color, couch upholstery, pose, expression, eyewear, background, balloon outline and accent. [Faces](art/faces.mjs), [props](art/props.mjs) and [studio](art/studio.mjs) draw original paths, including the tufted couch. No third-party illustration, font or remote image is loaded.

A SHA-256 counter stream drives weighted draws in a stable order. Repeated trait sets are redrawn. A duplicate SVG or PNG hash stops the release. Each attribute's numeric `rarity` is the percentage of all 1,000 sharing that value, so 7.4 means 74 portraits. The generator builds images first and embeds their CID in the JSON. The separate metadata root can then be used directly as the contract base. The Python check reads each CAR independently, verifies every link and block against disk and checks the artwork, metadata and observed counts.

## Pin and check IPFS

[car.mjs](art/car.mjs) writes [CARv1](https://ipld.io/specs/transport/car/carv1/) with a flat [UnixFS](https://specs.ipfs.tech/unixfs/) directory, CIDv1, SHA-256 and single raw file blocks up to 1 MiB. No network access is involved in generating a CID. Pin **both** archives. An image URI inside JSON does not cause the image directory to be recursively pinned with the metadata.

Use a provider that imports CARs while preserving their roots, or a running [Kubo node](https://docs.ipfs.tech/reference/kubo/cli/#ipfs-dag-import). Import the archives, keeping the roots pinned. Adding a CAR as an ordinary file gives a different CID.

```sh
ipfs dag import --pin-roots=true edition/images.car
ipfs dag import --pin-roots=true edition/metadata.car
IMAGES=$(node -p "require('./edition/rarity.json').imageCID")
META=$(node -p "require('./edition/rarity.json').metadataCID")
ipfs pin ls --type=recursive "$IMAGES" "$META"
ipfs cat "/ipfs/$IMAGES/1.png" | cmp - edition/images/1.png
ipfs cat "/ipfs/$META/1.json" | cmp - edition/metadata/1.json
ipfs cat "/ipfs/$META/1000.json" | cmp - edition/metadata/1000.json
ipfs cat "/ipfs/$META/collection.json" | cmp - edition/metadata/collection.json
```

Compare the returned roots with **that release's** report. Check access from an independent gateway, including the image URIs, cover and banner. For the bundled preview, compare with [site/rarity.json](site/rarity.json) too. Maintain redundant pins and retain local archives. Re-encoding, re-chunking or changing the artwork or JSON can change CIDs. The URIs here describe locally generated data and have no availability guarantee until Chris pins it.

## Contract behavior

- Public mint starts closed. `mint(uint256)` issues one or two to the caller for zero ETH, with a lifetime public allowance of two per address. Ink network gas still applies. Sending value reverts. Ownership, incoming transfers and team allocations never refill or consume the public allowance.
- Token IDs run from 1 through 1,000 in transaction order. `totalSupply()` counts all issuance. There is no burn, random on-chain draw or hidden reveal. The public seed and ordering make the upcoming artwork predictable. A wallet cap cannot prevent one person using multiple addresses.
- `reserve(address,uint256)` safely mints team inventory, up to 20 cumulative across recipients, from the same available supply. It works while public minting is paused. Nothing is held back automatically. Reserve before opening if the team needs guaranteed inventory. A contract recipient must implement the ERC-721 receiver hook.
- A shared reentrancy guard protects both issuance paths. Failed safe receipt reverts the entire batch. Pausing affects public issuance alone. Holder approvals, operator approvals, `transferFrom` and both safe transfer forms remain standard. The mock test seals by holder transfer and returns by vault transfer. No validator, transfer tax or connection to a deployed vault is involved.
- ERC-2981 starts at zero. Marketplaces can read the owner-configured royalty, capped at 500 basis points. It is advisory. The token collects no transfer payment.
- A minted token returns an empty URI until the base is set. Unminted IDs revert. `tokenURI(42)` appends `42.json` to a slash-terminated prefix. Freezing an unset base reverts. The collection-level `contractURI` remains editable after the token metadata freeze.
- Chris is the explicit initial owner, independent of the deploying caller. The owner can exercise the powers below. Only the nominated successor can complete the two-step handover. Protect the owner wallet. Inherited `renounceOwnership()` permanently disables administration, including reopening a paused mint.

## Deployment script parameters

[script/Deploy.s.sol](script/Deploy.s.sol) reads every value from environment variables. `run()` only reads them into a `Config` and calls `deploy(Config)`. The [script tests](test/Deploy.t.sol) call `deploy` directly with explicit values and never set the environment. Nothing is tied to one chain. With no variables set, the script creates the collection and nothing else.

| Variable | Default | Meaning |
| --- | --- | --- |
| `OWNER` | `0x506AEC168001d147af25844cCa71d53ca8235C52` (the `CHRIS` constant in the contract) | The owner the new contract must report. `ShrinksEdition` fixes its owner in bytecode, so this is a check, not a setting. Any other value stops the script before it creates anything. |
| `DEPLOYER` | value of `OWNER` | The account that signs the creation and every owner call. It must match the `--sender`/Ledger account. It may differ from `OWNER` only when no owner action below is requested. |
| `CHAIN_ID` | `0` (any chain) | If nonzero, the script refuses to run unless `block.chainid` equals it. Use `57073` for Ink. |
| `BASE_URI` | empty (skip) | Calls `setBaseURI`. Must end in `/`, e.g. the release's `ipfs://<metadataCID>/`. |
| `CONTRACT_URI` | empty (skip) | Calls `setContractURI`, e.g. `ipfs://<metadataCID>/collection.json`. |
| `ROYALTY_BPS` | `0` (skip, royalty stays 0%) | ERC-2981 rate in basis points, 0 to 500. If it is nonzero, the script calls `setRoyalty`. |
| `ROYALTY_RECEIVER` | unset | Royalty receiver. Required when `ROYALTY_BPS` is nonzero. |
| `RESERVE_AMOUNT` | `0` (skip) | Team pieces minted by `reserve`, 0 to 20. These count within the 1,000. |
| `RESERVE_TO` | unset | Team recipient. Required when `RESERVE_AMOUNT` is nonzero. A contract recipient must implement `onERC721Received`. |
| `OPEN_MINT` | `false` | If `true`, calls `setMintOpen(true)` as the last step. Leave it `false` to open later by hand (recommended). |

The script never calls `freezeBaseURI()`. Freezing is irreversible and stays a separate manual step (see below). Configuration problems are caught before the creation transaction: a wrong chain, an unexpected owner, owner actions with a different deployer, a royalty above 500 or without a receiver, or a reserve above 20 or without a recipient.

**Dry run (local simulation, no RPC, nothing broadcast).** Without `--rpc-url`, Forge runs the script in a local EVM. It needs no key and sends nothing.

```sh
forge script script/Deploy.s.sol:Deploy
# with launch settings, still local
BASE_URI=ipfs://bafyexample/ CONTRACT_URI=ipfs://bafyexample/collection.json \
  RESERVE_TO=0x506AEC168001d147af25844cCa71d53ca8235C52 RESERVE_AMOUNT=20 \
  forge script script/Deploy.s.sol:Deploy
```

The final URIs, any royalty receiver and the team recipient are Chris's decisions. The example values above are for the local run only.

## Chris's deployment runbook

The following is for the operator after review and pinning. These commands include live transactions when explicitly marked. Use [Ink mainnet](https://docs.inkonchain.com/general/network-information), chain ID **57073** (`0xdef1`), ETH for gas, and [Ink Explorer](https://explorer.inkonchain.com). Compiler configuration is solc 0.8.26, Cancun, optimizer enabled with 200 runs. Preserve the exact checkout and build settings.

Unlock Chris's Ledger, open the Ethereum app and use the derivation path for his existing Ink account. Supply the path at the prompt. Never type a recovery phrase or export a signing key. Compare the displayed address to the Ledger account and the owner below. Stop on any mismatch or unexpected signing prompt.

```sh
RPC=https://rpc-gel.inkonchain.com
export OWNER=0x506AEC168001d147af25844cCa71d53ca8235C52 CHAIN_ID=57073
# Optional launch settings from the table above, e.g.:
# export BASE_URI=... CONTRACT_URI=... ROYALTY_RECEIVER=... ROYALTY_BPS=... RESERVE_TO=... RESERVE_AMOUNT=...
cast chain-id --rpc-url "$RPC"
read -r -p "Ledger account derivation path " HD
cast wallet address --ledger --mnemonic-derivation-path "$HD"
forge script script/Deploy.s.sol:Deploy --rpc-url "$RPC" --sender "$OWNER"
```

The last line simulates against Ink without broadcasting. Confirm chain 57073, signer, gas budget, the single creation and any configured owner calls. **The next command broadcasts.** Each transaction needs Ledger approval. The deployer defaults to `OWNER` and must be the Ledger account.

```sh
forge script script/Deploy.s.sol:Deploy --rpc-url "$RPC" --chain 57073 \
  --sender "$OWNER" --ledger --mnemonic-derivation-paths "$HD" --broadcast
```

Record the creation transaction and the newly created contract address from its receipt. Use that address below. Confirm the bytecode and initial state. Verify the exact source with the [Blockscout per-instance route](https://docs.blockscout.com/devs/verification/foundry-verification).

```sh
read -r -p "Deployed ShrinksEdition address " NFT
cast code "$NFT" --rpc-url "$RPC"
cast call "$NFT" 'owner()(address)' --rpc-url "$RPC"
cast call "$NFT" 'mintOpen()(bool)' --rpc-url "$RPC"
cast call "$NFT" 'totalSupply()(uint256)' --rpc-url "$RPC"
forge verify-contract "$NFT" src/ShrinksEdition.sol:ShrinksEdition \
  --rpc-url "$RPC" --chain 57073 --verifier blockscout \
  --verifier-url https://explorer.inkonchain.com/api/ --watch
```

Expect Chris's address, false and zero if you used the defaults. If you set `OPEN_MINT` or `RESERVE_AMOUNT`, expect those values instead. Inspect the Code tab on the explorer. If the API route is unavailable, use [Ink's verification form](https://docs.inkonchain.com/build/tutorials/verify-smart-contract) with Solidity Standard JSON from `forge verify-contract "$NFT" src/ShrinksEdition.sol:ShrinksEdition --chain 57073 --show-standard-json-input`, the pinned compiler and no constructor arguments.

## After launch

Any setting not passed to the script is done by hand here, either with the commands below or on the site: connect the owner wallet and an **Owner settings** section appears with one control for each action in this table. To sign with the Ledger there, add it to a browser wallet such as Rabby or MetaMask. The script cannot verify source on the explorer, pin IPFS content, freeze the base URI, configure the site or choose team recipients. Chris owns configuration, pin availability, team recipient selection, royalties and public opening. Keep the mint closed until the verified address, URI readbacks and site match. Use the same Ledger, RPC, NFT and derivation path as above.

| Owner action | Operational choice |
| --- | --- |
| `setBaseURI(string)` | Use the reviewed release's `baseURI` including the trailing slash. |
| `setContractURI(string)` | Use the reviewed release's `contractURI` ending in `collection.json`. |
| `reserve(address,uint256)` | Optional. Use a verified team-controlled recipient and team-approved quantity before opening. Check `reserved()`, `ownerOf` and the sample token URI. |
| `setRoyalty(address,uint96)` | Optional. Use the team's confirmed nonzero royalty receiver and 0–500 bps. Leave untouched for 0%. A valid receiver and 0 disables a previously set rate. |
| `setMintOpen(bool)` | True opens, false pauses or closes. Any unused supply is available to public minters. |
| `freezeBaseURI()` | Irreversible. Review both pinned roots, all token filenames and the base readback first. No owner can repair a frozen prefix. |
| `transferOwnership(address)` | Optional. Verify the successor independently. They must call `acceptOwnership()` to take control. |

**Every `cast send` below is a live transaction.** Review each separately on the Ledger. The examples use Bash and the default output path.

```bash
BASE=$(node -p "require('./edition/rarity.json').baseURI")
COLLECTION=$(node -p "require('./edition/rarity.json').contractURI")
INK_FLAGS=(--rpc-url "$RPC" --chain 57073 --ledger --mnemonic-derivation-path "$HD" --from "$OWNER")
cast send "$NFT" 'setBaseURI(string)' "$BASE" "${INK_FLAGS[@]}"
cast send "$NFT" 'setContractURI(string)' "$COLLECTION" "${INK_FLAGS[@]}"
cast call "$NFT" 'baseURI()(string)' --rpc-url "$RPC"
cast call "$NFT" 'contractURI()(string)' --rpc-url "$RPC"
```

Make any optional reserve and royalty decisions before opening. Use the function signatures in the table with `cast send` and the same signer flags. Verify the site against the closed contract first. When ready to open, execute the first command below. The second is the separate pause command for later use.

```bash
cast send "$NFT" 'setMintOpen(bool)' true "${INK_FLAGS[@]}"
# To pause later
# cast send "$NFT" 'setMintOpen(bool)' false "${INK_FLAGS[@]}"
```

Once a token exists, check its URI on-chain, e.g. `cast call "$NFT" 'tokenURI(uint256)(string)' 1 --rpc-url "$RPC"`. After final review, the separate permanent lock command is `cast send "$NFT" 'freezeBaseURI()' "${INK_FLAGS[@]}"`. Confirm `baseURIFrozen()` is true. A freeze protects the prefix. Pin availability still depends on the operator.

## Connect and host the site

`dist/` is ready to host as plain files. It uses relative paths, so it works from a gateway subpath.

1. **Set the address.** After deployment, put the verified collection contract address in `contractAddress` in both [web/public/shrinks.config.json](web/public/shrinks.config.json) and `dist/shrinks.config.json`. The page reads that file when it opens, so no rebuild is needed. The same file holds the chain ID, public RPCs, explorer and IPFS gateway; put no private key or RPC credential in it. While the address is blank, minting is disabled and says so.
2. **Preview.** `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`, then open `http://127.0.0.1:8080/`.
3. **Check against the closed contract.** Connect a wallet, switch to Ink, and confirm the count, your allowance and the "Mint closed" state. Then connect the owner wallet to open the mint, or use the command above.
4. **Publish.** `ipfs add -Qr --cid-version=1 --pin=true dist` returns the CID to pin and share. Republish after any change, since the CID changes too.

To change the site itself, use Node.js 22 or newer:

```sh
cd web
npm ci
npm run dev        # local development
npm run build      # draws the art, checks types and writes ../dist
npm run preview    # serves the built export
```

If you adopt a new edition seed, run the generator with `--preview` first; the site build picks it up. Once the public address is known, `SITE_URL=https://your-address/ npm run build` makes the share image address absolute, which most link previews need.

To rerun the interaction tests, run `forge build` at the project root, then in `web/`:

```sh
npx playwright install chromium
npm test
```

They use a local anvil chain and a mock wallet, and send nothing to Ink. Wallets connect directly: installed extensions, Coinbase Wallet, and on phones a link that opens the page inside MetaMask, Coinbase Wallet, Rabby or Phantom. No WalletConnect project ID is needed.

## Vendored dependencies

- [OpenZeppelin Contracts v5.4.0](https://github.com/OpenZeppelin/openzeppelin-contracts/tree/v5.4.0) under `lib/openzeppelin-contracts/` contains only the Solidity imports needed by this project, with its [MIT license](lib/openzeppelin-contracts/LICENSE). The npm tarball `@openzeppelin/contracts@5.4.0` has SHA-256 `4e4d51f18935b32f0c877bf666ac37f5e5a98e75f03e7a77eb7569f84701f680`.
- [resvg-js v2.6.2 source](https://github.com/yisibl/resvg-js/tree/v2.6.2) supplies the unmodified ESM loader and renderer in `art/vendor/resvg/` under [MPL-2.0](art/vendor/resvg/LICENSE). The npm tarball `@resvg/resvg-wasm@2.6.2` has SHA-256 `ff51acbb5ee0074601b75c3bea9226a18d346752af787f6d2d3adcdd98493d71`. Rendering is offline, without native package installation.
- The site's npm packages are pinned in [web/package-lock.json](web/package-lock.json). `dist/` bundles the Grandstander and Atkinson Hyperlegible Next fonts under the SIL Open Font License ([texts](web/public/font-licenses.txt)). The wallet marks in [web/src/wallet-icons.ts](web/src/wallet-icons.ts) come from RainbowKit, MIT.
