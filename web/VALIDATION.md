# Site validation

Worker-side results for the final export in `dist/`. These are self-reported, not an independent audit. No transaction was sent to any public chain.

## Commands and results

| Command | Result |
| --- | --- |
| `npm run build` in `web/` (art, `tsc --noEmit`, `vite build`) | Pass. One notice from Vite about `node:worker_threads` in an unused part of a dependency. |
| `npm test` in `web/` | 11 of 11 steps pass |
| `node --test checks/*.test.mjs` | 13 of 13 pass; the earlier generator and preview are unchanged |
| `taste.mjs` design probe on `dist/` at 320, 390 and 1440 | 16 of 16 pass |

`web/test/e2e.mjs` opens the export from a subpath in Chromium, against the compiled `ShrinksEdition` on a local anvil chain with ID 57073. The wallet is a mock announced over EIP-6963. The public RPCs and IPFS gateway are answered locally, and any other outside request fails the run.

## What the steps cover

- As shipped, with no contract address: the mint is disabled and says why; the gallery, filter and trait dialog work.
- Keyboard: skip link, visible focus, connect sheet, Escape returns focus.
- Phone: four "Open in" links and Coinbase Smart Wallet; mint button on the first screen and no sideways scroll at 320 and 390.
- Wrong network: declined switch, then `wallet_addEthereumChain` with the configured values, then switch. Also from the wallet sheet at 320.
- Mint: connect, decline, mint two. The page names the IDs from the receipt's `Transfer` events, loads the picture through `tokenURI`, and the allowance reaches zero.
- A transaction that reverts, and one that succeeds without issuing anything, are both reported as such.
- RPC down shows a retry that recovers. Last piece, and minted out at 1,000.
- Every owner setting except pausing, with field errors, plus accepting ownership and the irreversible freeze.

The page sets no gas limit. The mock wallet sends its own estimate times 1.1, as Rainbow does, and every action still took effect. The contract has no `gasleft()` check or fixed gas stipend.

## Better Interface review

| Domain | Status | Evidence |
| --- | --- | --- |
| Accessibility | Checked | Keyboard step, native dialogs, labels, live regions, reduced motion |
| Layout | Checked | Screenshots at 320, 390 and 1280; probe at 1440 |
| Writing | Checked | Every label, error and blocked state read against its action |
| Typography | Checked | Probe: 2 families, 3 weights, at most 6 sizes per width |
| Colors | Checked | Token pairs computed (see `DESIGN.md`); probe found no failing solid pair |
| UI | Checked | Rest, disabled, busy, error and success states seen; hover and press read from source |

Findings, all fixed and rechecked:

| Severity | Finding | Fix |
| --- | --- | --- |
| High | The wallet sheet stayed open over the page after connecting | `web/src/Wallet.tsx:55` closes it when the connection lands |
| Medium | At 320 the 1/2 choice collapsed to about 30px tall | `web/src/styles.css:137` minimum height |
| Medium | On narrow screens on the wrong network, two header buttons could not fit | `web/src/styles.css:108`, with a switch added to the wallet sheet |
| Medium | A minted-out page still said the wallet could mint | `web/src/Mint.tsx`, allowance line |
| Low | The headline moved when mint results appeared | `web/src/styles.css:247` |
| Low | Owner fields had uneven widths | `web/src/styles.css:190` |
| Low | Dr. Inkwell's outline vanished on the dark band | `web/scripts/art.mjs:69` seats him on the couch |
| Low | The probe read the small Connect label as a kicker above the headline | Body-size text in the header |

## Not checked

- The deployed contract, since none exists. Ink's two public RPCs were asked for chain ID and block number: both returned 57073, accept batches and allow browser origins.
- Real wallets, the wallet apps' "Open in" links on a device, and Coinbase Smart Wallet. Rabby does not document its link; the form comes from the Rabby Mobile source.
- Screen readers, physical phones, native 200% zoom, forced colours, and browsers other than Chromium.
- Loading real metadata through `ipfs.io`. Nothing is pinned yet.
- Pausing from the page (the same control as opening), and the state shown when a receipt takes over two minutes.
- The share image in a live link preview. `og:image` is relative until the site is built with `SITE_URL`, and most services need an absolute address.
