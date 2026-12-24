// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Base} from "./utils/Cheats.sol";
import {
    MockShrinkPackVault,
    AcceptingWallet,
    NoReceiver,
    WrongMagic,
    SilentReverter,
    GasBurner
} from "./utils/Mocks.sol";
import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";

abstract contract EdgeSetup is Base {
    address internal constant ALICE = address(0xA11CE);
    address internal constant BOB = address(0xB0B);
    address internal constant CAROL = address(0xCA201);
    ShrinksEdition internal nft;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event MintOpenChanged(bool open);
    event TeamReserved(address indexed recipient, uint256 firstId, uint256 quantity);
    event RoyaltyChanged(address indexed receiver, uint96 bps);
    event BaseURIChanged(string uri);
    event BaseURIFrozen(string finalURI);
    event ContractURIUpdated();

    function setUp() public virtual {
        nft = new ShrinksEdition();
    }

    function open() internal {
        vm.prank(CHRIS);
        nft.setMintOpen(true);
    }

    function close() internal {
        vm.prank(CHRIS);
        nft.setMintOpen(false);
    }

    function mintAs(address who, uint256 qty) internal {
        vm.prank(who);
        nft.mint(qty);
    }

    function reserveTo(address who, uint256 qty) internal {
        vm.prank(CHRIS);
        nft.reserve(who, qty);
    }

    /// @dev Mints `n` pieces from fresh wallets, two each (one for an odd tail).
    function fillPublic(uint256 n, uint160 salt) internal {
        uint160 w;
        while (n != 0) {
            uint256 q = n >= 2 ? 2 : 1;
            mintAs(address(uint160(0x5000_0000) + salt + w), q);
            n -= q;
            ++w;
        }
    }
}

contract MintEdgesTest is EdgeSetup {
    function test_closedCheckComesFirstForEveryQuantity() public {
        vm.expectRevert(ShrinksEdition.MintClosed.selector);
        mintAs(ALICE, 0);
        vm.expectRevert(ShrinksEdition.MintClosed.selector);
        mintAs(ALICE, type(uint256).max);
        vm.expectRevert(ShrinksEdition.MintClosed.selector);
        mintAs(CHRIS, 1); // the owner gets no bypass of a closed public mint
        assertEq(nft.totalSupply(), 0, "supply");
    }

    function test_hugeQuantityRevertsCleanlyWithoutOverflow() public {
        open();
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        mintAs(ALICE, type(uint256).max);
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        mintAs(ALICE, 3);
        mintAs(ALICE, 2);
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        mintAs(ALICE, 1);
        // 0 after exhausting the cap is a zero-quantity error, not an underflow panic.
        vm.expectRevert(ShrinksEdition.ZeroQuantity.selector);
        mintAs(ALICE, 0);
        assertEq(nft.minted(ALICE), 2, "minted");
        assertEq(nft.balanceOf(ALICE), 2, "balance");
    }

    function test_mintEmitsTransfersFromZeroWithSequentialIds() public {
        open();
        mintAs(BOB, 1);
        vm.expectEmit(true, true, true, true, address(nft));
        emit Transfer(address(0), ALICE, 2);
        vm.expectEmit(true, true, true, true, address(nft));
        emit Transfer(address(0), ALICE, 3);
        mintAs(ALICE, 2);
        assertEq(nft.ownerOf(2), ALICE, "id 2");
        assertEq(nft.ownerOf(3), ALICE, "id 3");
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 0));
        nft.ownerOf(0);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 4));
        nft.ownerOf(4);
    }

    function test_mintIsNotPayableForAnyQuantity() public {
        open();
        vm.deal(ALICE, 10 ether);
        for (uint256 q; q <= 2; ++q) {
            vm.prank(ALICE);
            (bool ok,) = address(nft).call{value: 1 wei}(abi.encodeCall(nft.mint, (q)));
            assertFalse(ok, "payable mint accepted");
        }
        // No receive or fallback: plain ETH is refused too.
        vm.prank(ALICE);
        (bool sent,) = address(nft).call{value: 1 ether}("");
        assertFalse(sent, "contract accepted ETH");
        assertEq(address(nft).balance, 0, "eth held");
        assertEq(nft.totalSupply(), 0, "supply");
    }

    function test_contractMinterMustImplementReceiver() public {
        open();
        NoReceiver plain = new NoReceiver();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(plain)));
        mintAs(address(plain), 1);
        WrongMagic wrong = new WrongMagic();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(wrong)));
        mintAs(address(wrong), 2);
        SilentReverter silent = new SilentReverter();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(silent)));
        mintAs(address(silent), 1);
        // Nothing of a reverted mint sticks: no cap used, no supply used.
        assertEq(nft.minted(address(plain)) + nft.minted(address(wrong)) + nft.minted(address(silent)), 0, "cap");
        assertEq(nft.totalSupply(), 0, "supply");
    }

    function test_smartAccountMintsThroughItsHook() public {
        open();
        AcceptingWallet w = new AcceptingWallet();
        w.exec(address(nft), abi.encodeCall(nft.mint, (2)));
        assertEq(w.received(), 2, "hooks");
        assertEq(nft.balanceOf(address(w)), 2, "balance");
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        w.exec(address(nft), abi.encodeCall(nft.mint, (1)));
    }

    function test_reopeningDoesNotResetTheWalletCap() public {
        open();
        mintAs(ALICE, 2);
        close();
        open();
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        mintAs(ALICE, 1);
    }

    function test_setMintOpenIsIdempotentAndEmits() public {
        vm.expectEmit(true, true, true, true, address(nft));
        emit MintOpenChanged(false);
        close();
        assertFalse(nft.mintOpen(), "closed");
        vm.expectEmit(true, true, true, true, address(nft));
        emit MintOpenChanged(true);
        open();
        open();
        assertTrue(nft.mintOpen(), "open");
    }

    /// forge-config: default.fuzz.runs = 512
    function testFuzz_mintMatchesTheRules(bool isOpen, uint8 before, uint256 qty) public {
        uint256 pre = bound(before, 0, 2);
        open();
        if (pre != 0) mintAs(ALICE, pre);
        if (!isOpen) close();
        uint256 supply = nft.totalSupply();
        bytes4 err;
        if (!isOpen) err = ShrinksEdition.MintClosed.selector;
        else if (qty > 2 - pre) err = ShrinksEdition.WalletLimit.selector;
        else if (qty == 0) err = ShrinksEdition.ZeroQuantity.selector;
        if (err != bytes4(0)) vm.expectRevert(err);
        mintAs(ALICE, qty);
        uint256 added = err == bytes4(0) ? qty : 0;
        assertEq(nft.totalSupply(), supply + added, "supply");
        assertEq(nft.minted(ALICE), pre + added, "minted");
        assertEq(nft.balanceOf(ALICE), pre + added, "balance");
        assertTrue(nft.minted(ALICE) <= nft.WALLET_CAP(), "cap");
    }
}

contract ReserveEdgesTest is EdgeSetup {
    function test_fullReserveInOneCallWhileClosed() public {
        vm.expectEmit(true, true, true, true, address(nft));
        emit TeamReserved(CAROL, 1, 20);
        reserveTo(CAROL, 20);
        assertEq(nft.reserved(), 20, "reserved");
        assertEq(nft.balanceOf(CAROL), 20, "balance");
        assertEq(nft.ownerOf(20), CAROL, "last id");
        assertEq(nft.minted(CAROL), 0, "reserve must not use the public cap");
        vm.expectRevert(ShrinksEdition.ReserveLimit.selector);
        reserveTo(CAROL, 1);
        // 0 after the reserve is spent is a zero-quantity error, not an underflow.
        vm.expectRevert(ShrinksEdition.ZeroQuantity.selector);
        reserveTo(CAROL, 0);
    }

    function test_reserveAboveTwentyRevertsAndLeavesNothing() public {
        vm.expectRevert(ShrinksEdition.ReserveLimit.selector);
        reserveTo(CAROL, 21);
        assertEq(nft.reserved(), 0, "reserved");
        assertEq(nft.totalSupply(), 0, "supply");
    }

    function test_reserveFirstIdFollowsPublicMints() public {
        open();
        mintAs(ALICE, 2);
        vm.expectEmit(true, true, true, true, address(nft));
        emit TeamReserved(BOB, 3, 5);
        reserveTo(BOB, 5);
        assertEq(nft.ownerOf(3), BOB, "first");
        assertEq(nft.ownerOf(7), BOB, "last");
    }

    function test_reserveBeyondRemainingSupplyRevertsWithoutConsumingAllowance() public {
        open();
        fillPublic(995, 0);
        assertEq(nft.totalSupply(), 995, "filled");
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        reserveTo(CAROL, 6);
        assertEq(nft.reserved(), 0, "reserve allowance must roll back");
        reserveTo(CAROL, 5);
        assertEq(nft.totalSupply(), 1000, "cap");
        assertEq(nft.reserved(), 5, "reserved");
        // At the cap, every further issuance fails, and only for supply reasons.
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        reserveTo(CAROL, 1);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        mintAs(ALICE, 1);
        assertEq(nft.ownerOf(1000), CAROL, "last id");
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1001));
        nft.ownerOf(1001);
    }

    function test_reserveToContractChecksReceiver() public {
        NoReceiver plain = new NoReceiver();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(plain)));
        reserveTo(address(plain), 1);
        AcceptingWallet w = new AcceptingWallet();
        reserveTo(address(w), 3);
        assertEq(w.received(), 3, "hooks");
        assertEq(nft.reserved(), 3, "reserved");
    }

    function test_receiverThatBurnsAllGasCannotTakeAReserve() public {
        GasBurner burner = new GasBurner();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(burner)));
        vm.prank(CHRIS);
        nft.reserve{gas: 2_000_000}(address(burner), 1);
        assertEq(nft.totalSupply(), 0, "supply");
    }

    /// forge-config: default.fuzz.runs = 24
    function testFuzz_reserveAndPublicShareTheCap(uint256 r, uint256 extra) public {
        r = bound(r, 0, 20);
        if (r != 0) reserveTo(CAROL, r);
        open();
        fillPublic(1000 - r, 7);
        assertEq(nft.totalSupply(), 1000, "full");
        extra = bound(extra, 1, 2);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        mintAs(ALICE, extra);
        if (r < 20) {
            vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
            reserveTo(CAROL, 1);
        }
        assertEq(nft.reserved(), r, "reserved");
        assertEq(nft.balanceOf(CAROL), r, "team");
    }
}

contract SettingsEdgesTest is EdgeSetup {
    function test_baseURIValidation() public {
        vm.startPrank(CHRIS);
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        nft.setBaseURI("");
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        nft.setBaseURI("/"); // a lone slash is not a directory
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        nft.setBaseURI("ipfs://cid");
        vm.expectEmit(true, true, true, true, address(nft));
        emit BaseURIChanged("a/");
        nft.setBaseURI("a/");
        vm.stopPrank();
        assertEqStr(nft.baseURI(), "a/", "base");
    }

    function test_freezeEmitsAndLocksTheExactURI() public {
        reserveTo(ALICE, 1);
        vm.startPrank(CHRIS);
        nft.setBaseURI("ipfs://bafyfinal/");
        vm.expectEmit(true, true, true, true, address(nft));
        emit BaseURIFrozen("ipfs://bafyfinal/");
        nft.freezeBaseURI();
        vm.expectRevert(ShrinksEdition.Frozen.selector);
        nft.setBaseURI("ipfs://bafyfinal/");
        vm.expectRevert(ShrinksEdition.Frozen.selector);
        nft.setBaseURI("");
        nft.setMintOpen(true); // other settings still work after the freeze
        nft.setRoyalty(BOB, 250);
        vm.stopPrank();
        assertEqStr(nft.tokenURI(1), "ipfs://bafyfinal/1.json", "uri");
        assertTrue(nft.baseURIFrozen(), "frozen");
    }

    function test_tokenURIForBoundaryIds() public {
        open();
        fillPublic(1000, 3);
        vm.prank(CHRIS);
        nft.setBaseURI("ipfs://x/");
        assertEqStr(nft.tokenURI(1), "ipfs://x/1.json", "first");
        assertEqStr(nft.tokenURI(1000), "ipfs://x/1000.json", "last");
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 0));
        nft.tokenURI(0);
    }

    function test_contractURIEmitsAndCanChangeAfterFreeze() public {
        assertEqStr(nft.contractURI(), "", "starts empty");
        vm.startPrank(CHRIS);
        vm.expectEmit(true, true, true, true, address(nft));
        emit ContractURIUpdated();
        nft.setContractURI("ipfs://c1/collection.json");
        nft.setBaseURI("ipfs://b/");
        nft.freezeBaseURI();
        nft.setContractURI("ipfs://c2/collection.json");
        vm.stopPrank();
        assertEqStr(nft.contractURI(), "ipfs://c2/collection.json", "contract uri");
    }

    function test_royaltyBoundariesAndEvents() public {
        vm.startPrank(CHRIS);
        vm.expectRevert(ShrinksEdition.RoyaltyLimit.selector);
        nft.setRoyalty(BOB, type(uint96).max);
        vm.expectEmit(true, true, true, true, address(nft));
        emit RoyaltyChanged(BOB, 500);
        nft.setRoyalty(BOB, 500);
        vm.stopPrank();
        // The default applies to every id, minted or not.
        (address r, uint256 amt) = nft.royaltyInfo(999_999, 10_000);
        assertEq(r, BOB, "receiver");
        assertEq(amt, 500, "5%");
        (, amt) = nft.royaltyInfo(1, 0);
        assertEq(amt, 0, "zero price");
        (, amt) = nft.royaltyInfo(1, 19);
        assertEq(amt, 0, "rounds down");
    }

    /// forge-config: default.fuzz.runs = 512
    function testFuzz_royaltyAboveCapAlwaysReverts(uint96 bps) public {
        vm.assume(bps > 500);
        vm.expectRevert(ShrinksEdition.RoyaltyLimit.selector);
        vm.prank(CHRIS);
        nft.setRoyalty(BOB, bps);
        (address r, uint256 amt) = nft.royaltyInfo(1, 1 ether);
        assertEq(r, address(0), "unchanged receiver");
        assertEq(amt, 0, "unchanged");
    }

    /// forge-config: default.fuzz.runs = 256
    function testFuzz_strangersControlNothing(address who) public {
        vm.assume(who != CHRIS);
        bytes[7] memory calls = [
            abi.encodeCall(nft.setMintOpen, (true)),
            abi.encodeCall(nft.reserve, (who, 1)),
            abi.encodeCall(nft.setRoyalty, (who, 1)),
            abi.encodeCall(nft.setBaseURI, ("ipfs://evil/")),
            abi.encodeCall(nft.freezeBaseURI, ()),
            abi.encodeCall(nft.setContractURI, ("ipfs://evil")),
            abi.encodeCall(nft.transferOwnership, (who))
        ];
        for (uint256 i; i < calls.length; ++i) {
            vm.prank(who);
            (bool ok, bytes memory ret) = address(nft).call(calls[i]);
            assertFalse(ok, "stranger call succeeded");
            assertEq(ret, abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, who), "error");
        }
        assertFalse(nft.mintOpen(), "mint");
        assertEq(nft.owner(), CHRIS, "owner");
    }

    function test_pendingOwnerCanBeReplacedBeforeAcceptance() public {
        vm.prank(CHRIS);
        nft.transferOwnership(ALICE);
        vm.prank(CHRIS);
        nft.transferOwnership(BOB);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, ALICE));
        vm.prank(ALICE);
        nft.acceptOwnership();
        vm.prank(BOB);
        nft.acceptOwnership();
        assertEq(nft.owner(), BOB, "owner");
        // The old owner lost every power, including over the reserve.
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, CHRIS));
        reserveTo(CHRIS, 1);
    }

    function test_ownerIsChrisRegardlessOfDeployer() public {
        vm.prank(ALICE);
        ShrinksEdition other = new ShrinksEdition();
        assertEq(other.owner(), 0x506AEC168001d147af25844cCa71d53ca8235C52, "owner");
        assertEq(other.pendingOwner(), address(0), "pending");
    }

    function test_deployScriptHonoursChainId() public {
        Deploy script = new Deploy();
        Deploy.Config memory cfg = script.defaults();
        cfg.chainId = 57073;
        vm.expectRevert(bytes("Deploy: wrong chain"));
        script.deploy(cfg);
        vm.chainId(57073);
        ShrinksEdition deployed = script.deploy(cfg);
        assertEq(deployed.owner(), CHRIS, "owner");
        assertEq(deployed.MAX_SUPPLY(), 1000, "supply");
        assertFalse(deployed.mintOpen(), "starts closed");
    }

    function test_constants() public view {
        assertEq(nft.MAX_SUPPLY(), 1000, "max");
        assertEq(nft.WALLET_CAP(), 2, "cap");
        assertEq(nft.MAX_RESERVE(), 20, "reserve");
        assertEq(nft.MAX_ROYALTY_BPS(), 500, "royalty");
    }
}

contract TransferEdgesTest is EdgeSetup {
    MockShrinkPackVault internal vault;

    function setUp() public override {
        super.setUp();
        vault = new MockShrinkPackVault(IERC721(address(nft)));
        open();
        mintAs(ALICE, 2);
    }

    function test_sealBySafeTransferAndGetItBack() public {
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(vault), 1);
        assertEq(nft.ownerOf(1), address(vault), "sealed");
        assertEq(vault.sealedBy(1), ALICE, "sealer");
        vm.expectRevert(bytes("not sealer"));
        vm.prank(BOB);
        vault.unseal(1);
        vm.prank(ALICE);
        vault.unseal(1);
        assertEq(nft.ownerOf(1), ALICE, "returned");
        assertEq(nft.balanceOf(address(vault)), 0, "vault empty");
        assertEq(nft.getApproved(1), address(0), "no stale approval");
    }

    function test_sealByApprovalPullAndGetItBack() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, address(vault), 2));
        vm.prank(ALICE);
        vault.sealByPull(2);
        vm.prank(ALICE);
        nft.approve(address(vault), 2);
        vm.prank(ALICE);
        vault.sealByPull(2);
        assertEq(nft.ownerOf(2), address(vault), "sealed");
        vm.prank(ALICE);
        vault.unseal(2);
        assertEq(nft.ownerOf(2), ALICE, "returned");
    }

    function test_sealedTokenCannotBeMovedByItsFormerHolder() public {
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(vault), 1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, ALICE, 1));
        vm.prank(ALICE);
        nft.transferFrom(address(vault), ALICE, 1);
    }

    function test_transferFailurePaths() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(0)));
        vm.prank(ALICE);
        nft.transferFrom(ALICE, address(0), 1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721IncorrectOwner.selector, BOB, 1, ALICE));
        vm.prank(ALICE);
        nft.transferFrom(BOB, CAROL, 1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 3));
        vm.prank(ALICE);
        nft.transferFrom(ALICE, BOB, 3);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidApprover.selector, BOB));
        vm.prank(BOB);
        nft.approve(BOB, 1);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidOperator.selector, address(0)));
        vm.prank(ALICE);
        nft.setApprovalForAll(address(0), true);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidOwner.selector, address(0)));
        nft.balanceOf(address(0));
        NoReceiver plain = new NoReceiver();
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(plain)));
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(plain), 1);
        // A plain transferFrom to a contract is standard ERC-721: no hook, no fee, no block.
        vm.prank(ALICE);
        nft.transferFrom(ALICE, address(plain), 1);
        assertEq(nft.ownerOf(1), address(plain), "plain transfer");
    }

    function test_revokedOperatorLosesAccess() public {
        vm.prank(ALICE);
        nft.setApprovalForAll(BOB, true);
        vm.prank(ALICE);
        nft.setApprovalForAll(BOB, false);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, BOB, 1));
        vm.prank(BOB);
        nft.transferFrom(ALICE, BOB, 1);
    }

    function test_transfersWorkWhileMintClosedAndAfterOwnerRenounce() public {
        close();
        vm.prank(CHRIS);
        nft.renounceOwnership();
        vm.prank(ALICE);
        nft.transferFrom(ALICE, BOB, 1);
        assertEq(nft.ownerOf(1), BOB, "moved");
    }
}
