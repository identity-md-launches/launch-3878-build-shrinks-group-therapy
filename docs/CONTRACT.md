# ShrinksEdition contract reference

Every externally callable function of [`src/ShrinksEdition.sol`](../src/ShrinksEdition.sol), who may call it and what makes it revert. Written from the source and the compiled ABI (`forge inspect src/ShrinksEdition.sol:ShrinksEdition methodIdentifiers`), not from the brief.

**Status: never deployed, not audited.** There is no address to give. The tests run on Foundry's local EVM only. See [the README](../README.md#status-read-this-first).

## Shape

| Fact | Value |
| --- | --- |
| Name, symbol | `SHRINKS: Group Therapy - Shrink Wrapped Edition`, `SHRINKS` |
| Inherits | OpenZeppelin Contracts v5.4.0 `ERC721`, `ERC2981`, `Ownable2Step`, `ReentrancyGuard` (vendored in `lib/`) |
| Compiler | solc 0.8.26, EVM `cancun`, optimizer on, 200 runs ([foundry.toml](../foundry.toml)) |
| Constructor | No arguments. The owner is the file-level constant `CHRIS` = `0x506AEC168001d147af25844cCa71d53ca8235C52`, whoever sends the creation transaction |
| Runtime size | 7,555 bytes |
| Upgradeable | No. No proxy, no initializer, no `delegatecall`, no `selfdestruct` |
| ETH | No `payable` function, no `receive`, no `fallback`. A call carrying value reverts. There is no withdraw function because nothing is collected |
| Interfaces reported by `supportsInterface` | ERC-165 `0x01ffc9a7`, ERC-721 `0x80ac58cd`, ERC-721 Metadata `0x5b5e139f`, ERC-2981 `0x2a55205a` |

Constants, all public: `MAX_SUPPLY` 1000, `WALLET_CAP` 2, `MAX_RESERVE` 20, `MAX_ROYALTY_BPS` 500.

## Anyone

### `mint(uint256 quantity)`

Mints `quantity` tokens to `msg.sender` with the next sequential IDs. Not payable.

Checks run in this order, and the first that fails decides the error:

| Revert | When |
| --- | --- |
| *(no data)* | Any ETH is sent with the call |
| `ReentrancyGuardReentrantCall()` | Called from inside a receiver hook of another `mint` or `reserve` |
| `MintClosed()` | `mintOpen` is false. This is the state at deployment |
| `WalletLimit()` | `quantity` is more than `2 - minted[msg.sender]`. Also what a very large `quantity` returns |
| `ZeroQuantity()` | `quantity` is 0 |
| `SupplyLimit()` | `quantity` is more than `1000 - totalSupply`. There is no partial fill: asking for 2 when 1 is left reverts |
| `ERC721InvalidReceiver(address)` | The caller is a contract that does not return the `onERC721Received` selector. The whole call reverts, including the first token of a pair |

Things to know:

- `minted[wallet]` counts public mints for the life of the contract. Transferring a token away, receiving one, or receiving team reserve does not change it. Closing and reopening the mint does not reset it.
- The cap is per address. One person with many addresses can mint more than two; nothing on chain can stop that.
- Token IDs follow transaction order and the artwork for each ID is fixed and public before the mint (see the generator). A minter who watches `totalSupply` can aim for a particular ID. There is no reveal and no on-chain randomness.
- The mint uses `_safeMint`, so a contract caller gets a callback before the next token is issued. The reentrancy lock covers both `mint` and `reserve`.

## Owner only

Every function here reverts with `OwnableUnauthorizedAccount(address)` for any caller other than `owner()`.

| Function | Effect | Other reverts |
| --- | --- | --- |
| `setMintOpen(bool open)` | Opens (`true`) or pauses/closes (`false`) the public mint. Emits `MintOpenChanged(open)` every time, including when the value does not change. Transfers and `reserve` are unaffected | none |
| `reserve(address recipient, uint256 quantity)` | Mints team pieces from the same 1,000, with the next sequential IDs. Works while the mint is closed. Emits `TeamReserved(recipient, firstId, quantity)` | `ReserveLimit()` if `quantity > 20 - reserved` (cumulative over all calls and recipients); `ZeroQuantity()`; `SupplyLimit()` if fewer than `quantity` remain; `ERC721InvalidReceiver` if `recipient` is the zero address or a contract without the receiver hook; `ReentrancyGuardReentrantCall()` |
| `setRoyalty(address receiver, uint96 bps)` | Sets the single ERC-2981 default royalty. Emits `RoyaltyChanged(receiver, bps)` | `RoyaltyLimit()` if `bps > 500`; `ERC2981InvalidDefaultRoyaltyReceiver(address(0))` if `receiver` is zero, even with `bps` 0 |
| `setBaseURI(string uri)` | Sets the token metadata prefix. Emits `BaseURIChanged(uri)` | `Frozen()` after `freezeBaseURI`; `InvalidURI()` if `uri` is shorter than 2 bytes or does not end in `/` |
| `freezeBaseURI()` | Permanently blocks `setBaseURI`. Emits `BaseURIFrozen(finalURI)`. **Irreversible** | `Frozen()` if already frozen; `InvalidURI()` if no base URI was ever set |
| `setContractURI(string uri)` | Sets the collection metadata URI. Emits `ContractURIUpdated()` (the ERC-7572 event). Not affected by the freeze | `InvalidURI()` if `uri` is empty |
| `transferOwnership(address newOwner)` | Names a pending owner. The current owner keeps control until the nominee accepts. Calling again replaces the nominee; passing the zero address cancels | none |
| `renounceOwnership()` | Sets the owner to the zero address. **Irreversible.** After it, nobody can open or pause the mint, reserve, change royalties or URIs. Inherited from OpenZeppelin and not disabled | none |

Notes on the owner's powers:

- The reserve is not held back. If the public mints all 1,000 first, `reserve` reverts with `SupplyLimit()`. Reserve before opening if the team wants its pieces.
- A royalty cannot be removed back to "no receiver"; set `bps` to 0 with a valid receiver to turn it off. Per-token royalties are not exposed.
- The owner cannot mint beyond 20 reserved pieces, raise the supply, charge for the mint, take or freeze anyone's token, block a transfer, or change `tokenURI` after the freeze. Before the freeze the owner can point every token at different metadata.
- `contractURI` stays editable forever. That is deliberate in the source.
- `setBaseURI` does not emit the ERC-4906 `BatchMetadataUpdate` event. A marketplace that caches metadata may need a manual refresh after the base URI changes.

## Pending owner only

| Function | Effect | Reverts |
| --- | --- | --- |
| `acceptOwnership()` | Completes the handover started by `transferOwnership`. Emits `OwnershipTransferred` | `OwnableUnauthorizedAccount(address)` for anyone but `pendingOwner()` |

## Token holders and their operators (standard ERC-721)

These are OpenZeppelin's implementations, unmodified. No hook, validator, fee, block list, pause or soulbound rule touches them; they work while the mint is closed and after ownership is renounced.

| Function | Who | Reverts |
| --- | --- | --- |
| `approve(address to, uint256 tokenId)` | Token owner or an approved-for-all operator | `ERC721NonexistentToken(tokenId)`; `ERC721InvalidApprover(caller)` |
| `setApprovalForAll(address operator, bool approved)` | Anyone, for their own tokens | `ERC721InvalidOperator(address(0))` |
| `transferFrom(address from, address to, uint256 tokenId)` | Owner, token-approved address, or operator | `ERC721NonexistentToken`; `ERC721InsufficientApproval(caller, tokenId)`; `ERC721IncorrectOwner(from, tokenId, owner)`; `ERC721InvalidReceiver(address(0))` |
| `safeTransferFrom(from, to, tokenId)` and `safeTransferFrom(from, to, tokenId, data)` | Same | Same, plus `ERC721InvalidReceiver(to)` when `to` is a contract that does not accept the token, or the receiver's own revert reason |

A token sent with plain `transferFrom` to a contract that cannot move it is stuck. That is standard ERC-721 behaviour. There is no burn function.

### Shrink Wrapped compatibility, as tested

The brief describes ShrinkPackVault as sealing by the holder's own `transferFrom`/`safeTransferFrom` and returning the token the same way. The real vault's source is **not in this repository** and was not tested. The tests use `MockShrinkPackVault` in [`test/utils/Mocks.sol`](../test/utils/Mocks.sol) and a second `MockPackVault` in [`test/ShrinksEdition.t.sol`](../test/ShrinksEdition.t.sol), written to that description:

- `test_sealBySafeTransferAndGetItBack`: holder `safeTransferFrom` into the mock, mock returns it with `safeTransferFrom`.
- `test_sealByApprovalPullAndGetItBack`: holder approves, mock pulls with `transferFrom`, then returns it.
- `testHolderSafeSealsAndUnsealsWhileMintPaused`, `test_sealedTokenCannotBeMovedByItsFormerHolder`, `test_sealIntoVaultAndUnseal` (at wallet-estimated gas).

If the deployed vault requires anything else of a token (an allow list, `ERC721Enumerable`, a specific `data` payload), these tests do not show it.

## Views

| Function | Returns | Reverts |
| --- | --- | --- |
| `totalSupply()` | Tokens issued so far, public and reserve together. Also the highest token ID | |
| `minted(address)` | Public mints made by that address, 0 to 2 | |
| `reserved()` | Team pieces issued, 0 to 20 | |
| `mintOpen()` | Whether `mint` is accepting calls | |
| `baseURI()`, `baseURIFrozen()`, `contractURI()` | Current strings and the freeze flag. Both strings are empty at deployment | |
| `tokenURI(uint256 tokenId)` | `baseURI + tokenId + ".json"`, or the empty string while no base URI is set | `ERC721NonexistentToken(tokenId)` for an ID not yet minted, 0, or above 1000 |
| `royaltyInfo(uint256 tokenId, uint256 salePrice)` | `(receiver, salePrice * bps / 10000)`, rounded down. `(address(0), 0)` until `setRoyalty` is called. Does not check that `tokenId` exists | |
| `owner()`, `pendingOwner()` | Current and nominated owner | |
| `name()`, `symbol()`, `balanceOf(address)`, `ownerOf(uint256)`, `getApproved(uint256)`, `isApprovedForAll(address,address)`, `supportsInterface(bytes4)` | Standard | `balanceOf(address(0))` reverts `ERC721InvalidOwner`; `ownerOf` and `getApproved` revert `ERC721NonexistentToken` |

Not implemented: `ERC721Enumerable` (`tokenByIndex`, `tokenOfOwnerByIndex`), burning, per-token royalties, signatures or permits, allow lists. To list a wallet's tokens, read `Transfer` events.

Royalties are advisory. ERC-2981 only answers a question; the contract never takes a payment on transfer and cannot force a marketplace to pay.

## Events and errors declared by the contract

Events: `MintOpenChanged(bool open)`, `TeamReserved(address indexed recipient, uint256 firstId, uint256 quantity)`, `RoyaltyChanged(address indexed receiver, uint96 bps)`, `BaseURIChanged(string uri)`, `BaseURIFrozen(string finalURI)`, `ContractURIUpdated()`. Standard `Transfer`, `Approval`, `ApprovalForAll`, `OwnershipTransferStarted` and `OwnershipTransferred` come from OpenZeppelin.

Errors: `MintClosed()`, `ZeroQuantity()`, `WalletLimit()`, `ReserveLimit()`, `SupplyLimit()`, `RoyaltyLimit()`, `InvalidURI()`, `Frozen()`.

## Deploy script

[`script/Deploy.s.sol`](../script/Deploy.s.sol), contract `Deploy`. It has not been run against Ink or any public chain.

| Function | What it does | Fails when |
| --- | --- | --- |
| `run()` | Reads the environment (table in the [README](../README.md#deployment-script-parameters)) and calls `deploy` | As `deploy`, or when a variable cannot be parsed as its type |
| `deploy(Config)` | Validates, then broadcasts as `cfg.deployer`: creates one `ShrinksEdition` and makes only the owner calls that were configured, in the order base URI, contract URI, royalty, reserve, open mint. Finally requires `owner() == cfg.owner` | Any `validate` message, or any contract revert listed above (for example `InvalidURI()` for a base URI without a trailing slash, which is not pre-checked) |
| `validate(Config)` | Pure checks before anything is created | `Deploy: wrong chain` (`CHAIN_ID` nonzero and different from `block.chainid`); `Deploy: DEPLOYER unset`; `Deploy: OWNER differs from the contract's fixed owner`; `Deploy: owner actions need DEPLOYER == OWNER`; `Deploy: ROYALTY_BPS above 500`; `Deploy: ROYALTY_RECEIVER unset`; `Deploy: RESERVE_AMOUNT above 20`; `Deploy: RESERVE_TO unset` |
| `defaults()`, `readConfig()`, `needsOwnerActions(Config)` | Helpers, no state change | |

`CHAIN_ID` defaults to 0, which accepts any chain. The script only refuses a wrong network when `CHAIN_ID=57073` is exported, as the runbook does. It never calls `freezeBaseURI`, `transferOwnership` or `renounceOwnership`.

## What the tests cover, and what they do not

`forge test` runs 71 tests in 10 suites on the local EVM: public mint rules and their order, lifetime wallet cap, open/pause, non-payable mint, reserve limits and rollback, the shared supply boundary including a full 1,000 mint, royalty bounds and rounding, URI validation and freeze, two-step ownership, strangers having no control (fuzzed), standard approvals and transfers, the mock vault round trips, four invariants over random call sequences, the deploy script's configuration, and six flows replayed at the lowest gas limit a wallet would estimate.

Not covered by any test here:

- The real ShrinkPackVault, any marketplace, or Ink itself. No fork test exists.
- The Ledger signing flow and explorer verification in the runbook. Those commands were written but never executed.
- Behaviour after `renounceOwnership` beyond transfers still working.
