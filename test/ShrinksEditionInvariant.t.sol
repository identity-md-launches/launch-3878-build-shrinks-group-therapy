// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Base} from "./utils/Cheats.sol";
import {MockShrinkPackVault} from "./utils/Mocks.sol";
import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

/// @dev Drives the edition in random order with bounded inputs. Every call predicts its own outcome
///      from the rules in the brief; a call that does something else bumps `mismatches`.
contract EditionHandler is Base {
    ShrinksEdition public immutable nft;
    MockShrinkPackVault public immutable vault;
    address[4] internal actors = [address(0xA11CE), address(0xB0B), address(0xCA201), address(0xD0D)];
    address internal constant STRANGER = address(0x5757);

    address[] public minters;
    mapping(address => bool) internal known;
    uint160 internal freshWallets;

    bool public ghostOpen;
    bool public ghostFrozen;
    string public ghostFrozenURI;
    uint256 public ghostSupply;
    uint256 public ghostReserved;
    uint256 public mismatches;
    string public lastMismatch;
    uint256 public calls;

    constructor(ShrinksEdition nft_, MockShrinkPackVault vault_) {
        nft = nft_;
        vault = vault_;
        for (uint256 i; i < 4; ++i) _track(actors[i]);
    }

    function _track(address a) internal {
        if (!known[a]) {
            known[a] = true;
            minters.push(a);
        }
    }

    function mintersLength() external view returns (uint256) {
        return minters.length;
    }

    function _miss(string memory what) internal {
        ++mismatches;
        lastMismatch = what;
    }

    function _mintAs(address who, uint256 qty) internal {
        uint256 pre = nft.minted(who);
        bytes4 err;
        if (!ghostOpen) err = ShrinksEdition.MintClosed.selector;
        else if (qty > 2 - pre) err = ShrinksEdition.WalletLimit.selector;
        else if (qty == 0) err = ShrinksEdition.ZeroQuantity.selector;
        else if (qty > 1000 - ghostSupply) err = ShrinksEdition.SupplyLimit.selector;
        vm.prank(who);
        try nft.mint(qty) {
            if (err != bytes4(0)) return _miss("mint succeeded against the rules");
            ghostSupply += qty;
            if (nft.minted(who) != pre + qty) _miss("minted not credited");
        } catch (bytes memory reason) {
            if (err == bytes4(0) || bytes4(reason) != err) _miss("mint failed for the wrong reason");
        }
    }

    function mint(uint256 actorSeed, uint256 qty) external {
        ++calls;
        _mintAs(actors[actorSeed % 4], bound(qty, 0, 3));
    }

    /// @dev Many fresh wallets mint at once, so random sequences reach the supply cap.
    function crowd(uint256 wallets, uint256 qty) external {
        ++calls;
        wallets = bound(wallets, 1, 500);
        qty = bound(qty, 1, 2);
        for (uint256 i; i < wallets; ++i) {
            address w = address(uint160(0x7700_0000) + ++freshWallets);
            _track(w);
            _mintAs(w, qty);
        }
    }

    function reserve(uint256 actorSeed, uint256 qty) external {
        ++calls;
        qty = bound(qty, 0, 25);
        address to = actors[actorSeed % 4];
        bytes4 err;
        if (qty > 20 - ghostReserved) err = ShrinksEdition.ReserveLimit.selector;
        else if (qty == 0) err = ShrinksEdition.ZeroQuantity.selector;
        else if (qty > 1000 - ghostSupply) err = ShrinksEdition.SupplyLimit.selector;
        uint256 before = nft.balanceOf(to);
        vm.prank(CHRIS);
        try nft.reserve(to, qty) {
            if (err != bytes4(0)) return _miss("reserve succeeded against the rules");
            ghostSupply += qty;
            ghostReserved += qty;
            if (nft.balanceOf(to) != before + qty) _miss("reserve not delivered");
        } catch (bytes memory reason) {
            if (err == bytes4(0) || bytes4(reason) != err) _miss("reserve failed for the wrong reason");
        }
    }

    function toggle(bool open_) external {
        ++calls;
        vm.prank(CHRIS);
        nft.setMintOpen(open_);
        ghostOpen = open_;
    }

    function _pickToken(uint256 seed) internal view returns (uint256 id, bool ok) {
        uint256 supply = nft.totalSupply();
        if (supply == 0) return (0, false);
        return (bound(seed, 1, supply), true);
    }

    function transfer(uint256 idSeed, uint256 toSeed) external {
        ++calls;
        (uint256 id, bool ok) = _pickToken(idSeed);
        if (!ok) return;
        address from = nft.ownerOf(id);
        if (from == address(vault)) return;
        address to = actors[toSeed % 4];
        vm.prank(from);
        try nft.transferFrom(from, to, id) {
            if (nft.ownerOf(id) != to) _miss("transfer did not move");
        } catch {
            _miss("holder transfer reverted");
        }
    }

    function strangerTransfer(uint256 idSeed) external {
        ++calls;
        (uint256 id, bool ok) = _pickToken(idSeed);
        if (!ok) return;
        address holder = nft.ownerOf(id);
        if (holder == STRANGER || nft.isApprovedForAll(holder, STRANGER) || nft.getApproved(id) == STRANGER) return;
        vm.prank(STRANGER);
        try nft.transferFrom(holder, STRANGER, id) {
            _miss("stranger moved a token");
        } catch {}
    }

    function seal(uint256 idSeed) external {
        ++calls;
        (uint256 id, bool ok) = _pickToken(idSeed);
        if (!ok) return;
        address holder = nft.ownerOf(id);
        if (holder == address(vault)) return;
        vm.prank(holder);
        try nft.safeTransferFrom(holder, address(vault), id) {
            if (vault.sealedBy(id) != holder) _miss("seal not recorded");
        } catch {
            _miss("seal reverted");
        }
    }

    function unseal(uint256 idSeed) external {
        ++calls;
        (uint256 id, bool ok) = _pickToken(idSeed);
        if (!ok) return;
        address sealer = vault.sealedBy(id);
        if (sealer == address(0)) return;
        vm.prank(sealer);
        try vault.unseal(id) {
            if (nft.ownerOf(id) != sealer) _miss("unseal did not return");
        } catch {
            _miss("unseal reverted");
        }
    }

    function setRoyalty(uint256 actorSeed, uint96 bps) external {
        ++calls;
        bps = uint96(bound(bps, 0, 700));
        vm.prank(CHRIS);
        try nft.setRoyalty(actors[actorSeed % 4], bps) {
            if (bps > 500) _miss("royalty above cap accepted");
        } catch (bytes memory reason) {
            if (bps <= 500 || bytes4(reason) != ShrinksEdition.RoyaltyLimit.selector) _miss("royalty wrong revert");
        }
    }

    function setBaseURI(uint8 n) external {
        ++calls;
        string memory uri = n % 2 == 0 ? "ipfs://even/" : "ipfs://odd/";
        vm.prank(CHRIS);
        try nft.setBaseURI(uri) {
            if (ghostFrozen) _miss("base uri changed after freeze");
        } catch (bytes memory reason) {
            if (!ghostFrozen || bytes4(reason) != ShrinksEdition.Frozen.selector) _miss("base uri wrong revert");
        }
    }

    function freeze() external {
        ++calls;
        bool empty = bytes(nft.baseURI()).length == 0;
        vm.prank(CHRIS);
        try nft.freezeBaseURI() {
            if (ghostFrozen || empty) return _miss("freeze accepted twice or empty");
            ghostFrozen = true;
            ghostFrozenURI = nft.baseURI();
        } catch {
            if (!ghostFrozen && !empty) _miss("freeze refused");
        }
    }

    function strangerAdmin(uint256 which) external {
        ++calls;
        bytes memory data;
        which %= 5;
        if (which == 0) data = abi.encodeCall(nft.setMintOpen, (!ghostOpen));
        else if (which == 1) data = abi.encodeCall(nft.reserve, (STRANGER, 1));
        else if (which == 2) data = abi.encodeCall(nft.setRoyalty, (STRANGER, 500));
        else if (which == 3) data = abi.encodeCall(nft.setBaseURI, ("ipfs://evil/"));
        else data = abi.encodeCall(nft.transferOwnership, (STRANGER));
        vm.prank(STRANGER);
        (bool ok,) = address(nft).call(data);
        if (ok) _miss("stranger ran an owner function");
    }
}

contract ShrinksEditionInvariantTest is Base {
    ShrinksEdition internal nft;
    MockShrinkPackVault internal vault;
    EditionHandler internal handler;

    function setUp() public {
        nft = new ShrinksEdition();
        vault = new MockShrinkPackVault(IERC721(address(nft)));
        handler = new EditionHandler(nft, vault);
    }

    /// @dev Read by forge: fuzz only the handler.
    function targetContracts() public view returns (address[] memory targets) {
        targets = new address[](1);
        targets[0] = address(handler);
    }

    /// forge-config: default.invariant.runs = 64
    /// forge-config: default.invariant.depth = 60
    function invariant_callsMatchTheRules() public view {
        if (handler.mismatches() != 0) revert(handler.lastMismatch());
    }

    /// forge-config: default.invariant.runs = 64
    /// forge-config: default.invariant.depth = 60
    function invariant_supplyAccounting() public view {
        uint256 supply = nft.totalSupply();
        assertTrue(supply <= 1000, "above max supply");
        assertTrue(nft.reserved() <= 20, "above reserve cap");
        assertEq(supply, handler.ghostSupply(), "supply drifted from issued");
        assertEq(nft.reserved(), handler.ghostReserved(), "reserved drifted");
        uint256 publicMinted;
        uint256 held;
        uint256 n = handler.mintersLength();
        for (uint256 i; i < n; ++i) {
            address w = handler.minters(i);
            uint256 m = nft.minted(w);
            assertTrue(m <= 2, "wallet above cap");
            publicMinted += m;
            held += nft.balanceOf(w);
        }
        held += nft.balanceOf(address(vault));
        assertEq(publicMinted + nft.reserved(), supply, "public plus reserve != supply");
        assertEq(held, supply, "balances != supply");
        assertEq(nft.balanceOf(address(vault)), vault.sealedCount(), "vault holds unrecorded tokens");
    }

    /// forge-config: default.invariant.runs = 32
    /// forge-config: default.invariant.depth = 40
    function invariant_everyIssuedIdHasAnOwnerAndNoMore() public view {
        uint256 supply = nft.totalSupply();
        for (uint256 id = 1; id <= supply; ++id) {
            address o = nft.ownerOf(id);
            if (o == address(vault)) assertTrue(vault.sealedBy(id) != address(0), "sealed token without sealer");
        }
        (bool ok,) = address(nft).staticcall(abi.encodeCall(nft.ownerOf, (supply + 1)));
        assertFalse(ok, "id beyond supply exists");
        (ok,) = address(nft).staticcall(abi.encodeCall(nft.ownerOf, (0)));
        assertFalse(ok, "id 0 exists");
    }

    /// forge-config: default.invariant.runs = 64
    /// forge-config: default.invariant.depth = 60
    function invariant_settingsStayInBounds() public view {
        assertEq(nft.owner(), CHRIS, "owner changed");
        assertTrue(nft.mintOpen() == handler.ghostOpen(), "mint state drifted");
        assertTrue(nft.baseURIFrozen() == handler.ghostFrozen(), "freeze drifted");
        if (handler.ghostFrozen()) {
            assertEqStr(nft.baseURI(), handler.ghostFrozenURI(), "frozen uri changed");
        }
        (, uint256 fee) = nft.royaltyInfo(1, 10_000);
        assertTrue(fee <= 500, "royalty above 5%");
        assertEq(address(nft).balance, 0, "edition holds ETH");
    }
}
