// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface Vm {
    function prank(address sender) external;
    function expectRevert(bytes calldata data) external;
    function expectRevert(bytes4 selector) external;
    function deal(address who, uint256 value) external;
}

abstract contract Setup {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address internal constant ALICE = address(0xA11CE);
    address internal constant BOB = address(0xB0B);
    ShrinksEdition internal nft;

    function setUp() public {
        nft = new ShrinksEdition();
    }

    function toggle(bool open) internal {
        vm.prank(CHRIS);
        nft.setMintOpen(open);
    }

    function eq(string memory a, string memory b) internal pure {
        assert(keccak256(bytes(a)) == keccak256(bytes(b)));
    }

    function unauthorized(address who) internal {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, who));
        vm.prank(who);
    }
}

contract MintTest is Setup {
    function testStartsClosedPauseReopen() public {
        assert(!nft.mintOpen() && nft.totalSupply() == 0);
        vm.expectRevert(ShrinksEdition.MintClosed.selector);
        nft.mint(1);
        toggle(true);
        vm.prank(ALICE);
        nft.mint(1);
        toggle(false);
        vm.expectRevert(ShrinksEdition.MintClosed.selector);
        vm.prank(ALICE);
        nft.mint(1);
        toggle(true);
        vm.prank(ALICE);
        nft.mint(1);
        assert(nft.ownerOf(1) == ALICE && nft.ownerOf(2) == ALICE && nft.totalSupply() == 2);
    }

    function testFreeOnly() public {
        toggle(true);
        vm.deal(ALICE, 1);
        vm.prank(ALICE);
        (bool success,) = address(nft).call{value: 1}(abi.encodeCall(nft.mint, (1)));
        assert(!success && nft.totalSupply() == 0 && nft.minted(ALICE) == 0);
        vm.prank(ALICE);
        nft.mint(2);
        assert(address(nft).balance == 0 && ALICE.balance == 1 && nft.balanceOf(ALICE) == 2);
    }

    function testLifetimePerMinterIndependentOfBalance() public {
        toggle(true);
        vm.prank(ALICE);
        nft.mint(1);
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        vm.prank(ALICE);
        nft.mint(2);
        vm.prank(ALICE);
        nft.mint(1);
        vm.prank(ALICE);
        nft.transferFrom(ALICE, BOB, 1);
        vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        vm.prank(ALICE);
        nft.mint(1);
        vm.prank(BOB);
        nft.mint(2);
        assert(nft.balanceOf(BOB) == 3 && nft.minted(BOB) == 2 && nft.minted(ALICE) == 2);
    }

    function testFuzzQuantities(uint256 quantity) public {
        toggle(true);
        if (quantity == 0) vm.expectRevert(ShrinksEdition.ZeroQuantity.selector);
        else if (quantity > 2) vm.expectRevert(ShrinksEdition.WalletLimit.selector);
        vm.prank(ALICE);
        nft.mint(quantity);
        uint256 expected = quantity <= 2 ? quantity : 0;
        assert(nft.totalSupply() == expected && nft.minted(ALICE) == expected);
    }

    function testReserveIsCumulativeAndSeparate() public {
        vm.prank(CHRIS);
        nft.reserve(ALICE, 12);
        assert(nft.reserved() == 12 && nft.minted(ALICE) == 0 && nft.ownerOf(12) == ALICE);
        toggle(true);
        vm.expectRevert(ShrinksEdition.ReserveLimit.selector);
        vm.prank(CHRIS);
        nft.reserve(BOB, 9);
        vm.prank(CHRIS);
        nft.reserve(BOB, 8);
        vm.expectRevert(ShrinksEdition.ReserveLimit.selector);
        vm.prank(CHRIS);
        nft.reserve(ALICE, 1);
        vm.prank(ALICE);
        nft.mint(2);
        assert(nft.totalSupply() == 22 && nft.reserved() == 20 && nft.balanceOf(ALICE) == 14);
    }

    function testInvalidReservesRollback() public {
        vm.expectRevert(ShrinksEdition.ZeroQuantity.selector);
        vm.prank(CHRIS);
        nft.reserve(ALICE, 0);
        vm.expectRevert(ShrinksEdition.ReserveLimit.selector);
        vm.prank(CHRIS);
        nft.reserve(ALICE, type(uint256).max);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(0)));
        vm.prank(CHRIS);
        nft.reserve(address(0), 2);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidReceiver.selector, address(this)));
        vm.prank(CHRIS);
        nft.reserve(address(this), 20);
        assert(nft.reserved() == 0 && nft.totalSupply() == 0);
    }

    function fill(uint256 wallets) internal {
        toggle(true);
        for (uint160 i = 0; i < wallets; ++i) {
            vm.prank(address(0x1_0000 + i));
            nft.mint(2);
        }
    }

    function testFullPublicSupplyWithNoReserve() public {
        fill(500);
        assert(nft.totalSupply() == 1000 && nft.reserved() == 0);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        vm.prank(CHRIS);
        nft.reserve(ALICE, 1);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        vm.prank(ALICE);
        nft.mint(1);
    }

    function testSharedSupplyBoundary() public {
        vm.prank(CHRIS);
        nft.reserve(BOB, 19);
        fill(490);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        vm.prank(ALICE);
        nft.mint(2);
        assert(nft.minted(ALICE) == 0 && nft.totalSupply() == 999);
        vm.prank(CHRIS);
        nft.reserve(BOB, 1);
        assert(nft.ownerOf(1000) == BOB && nft.totalSupply() == 1000);
        vm.expectRevert(ShrinksEdition.SupplyLimit.selector);
        vm.prank(ALICE);
        nft.mint(1);
    }
}

contract SettingsTest is Setup {
    function testIdentityAndInterfaces() public view {
        assert(nft.owner() == 0x506AEC168001d147af25844cCa71d53ca8235C52);
        eq(nft.name(), "SHRINKS: Group Therapy - Shrink Wrapped Edition");
        eq(nft.symbol(), "SHRINKS");
        assert(nft.supportsInterface(0x01ffc9a7)); // ERC165
        assert(nft.supportsInterface(0x80ac58cd)); // ERC721
        assert(nft.supportsInterface(0x5b5e139f)); // metadata
        assert(nft.supportsInterface(0x2a55205a)); // ERC2981
        assert(!nft.supportsInterface(0xffffffff));
    }

    function testDeploymentNetworkGuard() public {
        Deploy script = new Deploy();
        Deploy.Config memory cfg = script.defaults();
        script.validate(cfg); // CHAIN_ID 0 accepts any chain
        cfg.chainId = block.chainid;
        script.validate(cfg);
        cfg.chainId = 57073;
        if (block.chainid != 57073) {
            vm.expectRevert(bytes("Deploy: wrong chain"));
            script.validate(cfg);
        }
    }

    function testOnlyOwnerControlsSettings() public {
        unauthorized(ALICE);
        nft.setMintOpen(true);
        unauthorized(ALICE);
        nft.reserve(ALICE, 1);
        unauthorized(ALICE);
        nft.setRoyalty(ALICE, 100);
        unauthorized(ALICE);
        nft.setBaseURI("ipfs://other/");
        unauthorized(ALICE);
        nft.setContractURI("ipfs://other/collection.json");
        unauthorized(ALICE);
        nft.freezeBaseURI();
        unauthorized(ALICE);
        nft.transferOwnership(BOB);
        unauthorized(ALICE);
        nft.renounceOwnership();
        assert(nft.owner() == CHRIS && !nft.mintOpen());
    }

    function testTwoStepOwnership() public {
        vm.prank(CHRIS);
        nft.transferOwnership(ALICE);
        assert(nft.pendingOwner() == ALICE && nft.owner() == CHRIS);
        unauthorized(BOB);
        nft.acceptOwnership();
        unauthorized(ALICE);
        nft.setMintOpen(true);
        vm.prank(ALICE);
        nft.acceptOwnership();
        unauthorized(CHRIS);
        nft.setMintOpen(true);
        vm.prank(ALICE);
        nft.setMintOpen(true);
        assert(nft.mintOpen() && nft.owner() == ALICE && nft.pendingOwner() == address(0));
    }

    function testRoyalties() public {
        (, uint256 amount) = nft.royaltyInfo(1, 1 ether);
        assert(amount == 0);
        vm.expectRevert(ShrinksEdition.RoyaltyLimit.selector);
        vm.prank(CHRIS);
        nft.setRoyalty(BOB, 501);
        vm.expectRevert(abi.encodeWithSelector(ERC2981.ERC2981InvalidDefaultRoyaltyReceiver.selector, address(0)));
        vm.prank(CHRIS);
        nft.setRoyalty(address(0), 500);
        vm.prank(CHRIS);
        nft.setRoyalty(ALICE, 500);
        (address receiver, uint256 fee) = nft.royaltyInfo(29, 1 ether);
        assert(receiver == ALICE && fee == 0.05 ether);
        vm.prank(CHRIS);
        nft.setRoyalty(BOB, 0);
        (, amount) = nft.royaltyInfo(1, 1 ether);
        assert(amount == 0);
    }

    function testFuzzRoyaltyRounding(uint128 price, uint96 input) public {
        uint96 bps = input % 501;
        vm.prank(CHRIS);
        nft.setRoyalty(ALICE, bps);
        (address receiver, uint256 fee) = nft.royaltyInfo(1, price);
        assert(receiver == ALICE && fee == uint256(price) * bps / 10000);
    }

    function testMetadataAndIrreversibleFreeze() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 1));
        nft.tokenURI(1);
        vm.prank(CHRIS);
        nft.reserve(BOB, 10);
        eq(nft.tokenURI(1), "");
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        vm.prank(CHRIS);
        nft.freezeBaseURI();
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        vm.prank(CHRIS);
        nft.setBaseURI("no-slash");
        vm.expectRevert(ShrinksEdition.InvalidURI.selector);
        vm.prank(CHRIS);
        nft.setContractURI("");
        vm.prank(CHRIS);
        nft.setBaseURI("ipfs://draft/");
        eq(nft.tokenURI(1), "ipfs://draft/1.json");
        vm.prank(CHRIS);
        nft.setBaseURI("ipfs://final/");
        vm.prank(CHRIS);
        nft.freezeBaseURI();
        assert(nft.baseURIFrozen());
        vm.expectRevert(ShrinksEdition.Frozen.selector);
        vm.prank(CHRIS);
        nft.setBaseURI("ipfs://change/");
        vm.expectRevert(ShrinksEdition.Frozen.selector);
        vm.prank(CHRIS);
        nft.freezeBaseURI();
        vm.prank(CHRIS);
        nft.setContractURI("ipfs://brand/collection.json");
        eq(nft.contractURI(), "ipfs://brand/collection.json");
        eq(nft.tokenURI(10), "ipfs://final/10.json");
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 11));
        nft.tokenURI(11);
    }
}

contract MockPackVault is IERC721Receiver {
    ShrinksEdition private immutable edition;
    mapping(uint256 id => address holder) public depositor;

    constructor(ShrinksEdition token) {
        edition = token;
    }

    function onERC721Received(address, address from, uint256 id, bytes calldata) external returns (bytes4) {
        require(msg.sender == address(edition) && from != address(0));
        depositor[id] = from;
        return IERC721Receiver.onERC721Received.selector;
    }

    function unseal(uint256 id) external {
        require(depositor[id] == msg.sender, "Not depositor");
        delete depositor[id];
        edition.safeTransferFrom(address(this), msg.sender, id);
    }
}

contract TransfersTest is Setup, IERC721Receiver {
    bool private rejectSecond;
    uint256 private callbacks;

    function testHolderSafeSealsAndUnsealsWhileMintPaused() public {
        MockPackVault vault = new MockPackVault(nft);
        toggle(true);
        vm.prank(ALICE);
        nft.mint(1);
        toggle(false);
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(vault), 1);
        assert(nft.ownerOf(1) == address(vault) && vault.depositor(1) == ALICE);
        vm.expectRevert(bytes("Not depositor"));
        vm.prank(BOB);
        vault.unseal(1);
        vm.prank(ALICE);
        vault.unseal(1);
        assert(nft.ownerOf(1) == ALICE && nft.balanceOf(address(vault)) == 0);
        assert(nft.minted(ALICE) == 1 && nft.totalSupply() == 1);
    }

    function testOperatorsAndApprovalsAreStandard() public {
        vm.prank(CHRIS);
        nft.reserve(ALICE, 2);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, BOB, 1));
        vm.prank(BOB);
        nft.transferFrom(ALICE, BOB, 1);
        vm.prank(ALICE);
        nft.approve(BOB, 1);
        assert(nft.getApproved(1) == BOB);
        vm.prank(BOB);
        nft.transferFrom(ALICE, BOB, 1);
        assert(nft.getApproved(1) == address(0));
        vm.prank(ALICE);
        nft.setApprovalForAll(BOB, true);
        vm.prank(BOB);
        nft.safeTransferFrom(ALICE, CHRIS, 2, hex"1234");
        assert(nft.ownerOf(1) == BOB && nft.ownerOf(2) == CHRIS);
        assert(nft.totalSupply() == 2 && nft.minted(BOB) == 0);
    }

    function onERC721Received(address, address, uint256 id, bytes calldata) external returns (bytes4) {
        assert(nft.ownerOf(id) == address(this) && nft.totalSupply() == id);
        callbacks++;
        if (rejectSecond && callbacks == 2) revert("Refuse second");
        try nft.mint(1) {
            revert("Unexpected nested mint");
        } catch (bytes memory reason) {
            assert(bytes4(reason) == ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        }
        return IERC721Receiver.onERC721Received.selector;
    }

    function testSafeMintLockAlsoCoversReserve() public {
        toggle(true);
        nft.mint(1);
        vm.prank(CHRIS);
        nft.reserve(address(this), 2);
        assert(callbacks == 3 && nft.totalSupply() == 3 && nft.minted(address(this)) == 1);
    }

    function testRejectSecondRevertsWholeBatch() public {
        toggle(true);
        rejectSecond = true;
        vm.expectRevert(bytes("Refuse second"));
        nft.mint(2);
        assert(callbacks == 0 && nft.totalSupply() == 0 && nft.minted(address(this)) == 0);
        assert(nft.balanceOf(address(this)) == 0);
    }
}
