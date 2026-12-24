// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Base} from "./utils/Cheats.sol";
import {MockShrinkPackVault} from "./utils/Mocks.sol";
import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

/// @dev Deploys through the script's `deploy(Config)` with explicit values. Never touches the environment.
contract DeployScriptTest is Base {
    address internal constant TEAM = address(0x7EA3);
    address internal constant ROYALTIES = address(0xF00D);
    address internal constant ALICE = address(0xA11CE);
    address internal constant OTHER = address(0xB0B);

    Deploy internal script;

    function setUp() public {
        script = new Deploy();
    }

    function full() internal view returns (Deploy.Config memory cfg) {
        cfg = script.defaults();
        cfg.chainId = block.chainid;
        cfg.baseURI = "ipfs://bafymeta/";
        cfg.contractURI = "ipfs://bafymeta/collection.json";
        cfg.royaltyReceiver = ROYALTIES;
        cfg.royaltyBps = 250;
        cfg.reserveTo = TEAM;
        cfg.reserveAmount = 20;
        cfg.openMint = true;
    }

    function test_defaultsAreDocumented() public view {
        Deploy.Config memory cfg = script.defaults();
        assertEq(cfg.owner, CHRIS, "owner default");
        assertEq(cfg.deployer, CHRIS, "deployer default");
        assertEq(cfg.chainId, 0, "any chain");
        assertEq(bytes(cfg.baseURI), bytes(""), "base");
        assertEq(bytes(cfg.contractURI), bytes(""), "contract uri");
        assertEq(cfg.royaltyReceiver, address(0), "royalty receiver");
        assertEq(cfg.royaltyBps, 0, "royalty");
        assertEq(cfg.reserveTo, address(0), "reserve to");
        assertEq(cfg.reserveAmount, 0, "reserve");
        assertFalse(cfg.openMint, "closed");
        assertFalse(script.needsOwnerActions(cfg), "deploy only");
    }

    function test_defaultDeployIsPlainAndClosed() public {
        ShrinksEdition nft = script.deploy(script.defaults());
        assertTrue(address(nft).code.length > 0, "code");
        assertEq(nft.owner(), CHRIS, "owner");
        assertEq(nft.pendingOwner(), address(0), "pending");
        assertEqStr(nft.name(), "SHRINKS: Group Therapy - Shrink Wrapped Edition", "name");
        assertEqStr(nft.symbol(), "SHRINKS", "symbol");
        assertEq(nft.MAX_SUPPLY(), 1000, "max");
        assertEq(nft.WALLET_CAP(), 2, "cap");
        assertEq(nft.MAX_RESERVE(), 20, "reserve cap");
        assertEq(nft.totalSupply(), 0, "supply");
        assertFalse(nft.mintOpen(), "closed");
        assertFalse(nft.baseURIFrozen(), "not frozen");
        assertEqStr(nft.baseURI(), "", "base");
        assertEqStr(nft.contractURI(), "", "contract uri");
        (address receiver, uint256 amount) = nft.royaltyInfo(1, 1 ether);
        assertEq(receiver, address(0), "no royalty receiver");
        assertEq(amount, 0, "0% royalty");
    }

    function test_fullConfigIsWired() public {
        Deploy.Config memory cfg = full();
        ShrinksEdition nft = script.deploy(cfg);

        assertEq(nft.owner(), CHRIS, "owner");
        assertEqStr(nft.baseURI(), cfg.baseURI, "base");
        assertEqStr(nft.contractURI(), cfg.contractURI, "contract uri");
        (address receiver, uint256 amount) = nft.royaltyInfo(1, 10_000);
        assertEq(receiver, ROYALTIES, "royalty receiver");
        assertEq(amount, 250, "royalty bps");
        assertEq(nft.reserved(), 20, "reserved");
        assertEq(nft.totalSupply(), 20, "supply");
        assertEq(nft.balanceOf(TEAM), 20, "team balance");
        assertEq(nft.ownerOf(1), TEAM, "first");
        assertEq(nft.ownerOf(20), TEAM, "last");
        assertEq(nft.minted(TEAM), 0, "reserve leaves the public allowance");
        assertEqStr(nft.tokenURI(7), "ipfs://bafymeta/7.json", "token uri");
        assertTrue(nft.mintOpen(), "open");

        // The deployed collection accepts a free public mint straight away.
        vm.prank(ALICE);
        nft.mint(2);
        assertEq(nft.ownerOf(22), ALICE, "public mint");
        assertEq(nft.totalSupply(), 22, "supply after mint");
    }

    function test_deployedTokenRoundTripsThroughVault() public {
        Deploy.Config memory cfg = script.defaults();
        cfg.openMint = true;
        ShrinksEdition nft = script.deploy(cfg);
        MockShrinkPackVault vault = new MockShrinkPackVault(IERC721(address(nft)));

        vm.prank(ALICE);
        nft.mint(1);
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(vault), 1);
        assertEq(nft.ownerOf(1), address(vault), "sealed");
        assertEq(vault.sealedBy(1), ALICE, "sealer");

        vm.prank(ALICE);
        vault.unseal(1);
        assertEq(nft.ownerOf(1), ALICE, "returned");
    }

    function test_partialConfigOnlyAppliesWhatIsSet() public {
        Deploy.Config memory cfg = script.defaults();
        cfg.contractURI = "ipfs://bafycollection/collection.json";
        ShrinksEdition nft = script.deploy(cfg);
        assertEqStr(nft.contractURI(), cfg.contractURI, "contract uri");
        assertEqStr(nft.baseURI(), "", "base untouched");
        assertEq(nft.totalSupply(), 0, "no reserve");
        assertFalse(nft.mintOpen(), "closed");
    }

    function test_otherDeployerCanCreateButNotConfigure() public {
        Deploy.Config memory cfg = script.defaults();
        cfg.deployer = OTHER;
        ShrinksEdition nft = script.deploy(cfg);
        assertEq(nft.owner(), CHRIS, "owner fixed in bytecode");

        cfg.openMint = true;
        vm.expectRevert(bytes("Deploy: owner actions need DEPLOYER == OWNER"));
        script.deploy(cfg);
    }

    function test_rejectsBadConfig() public {
        Deploy.Config memory cfg = full();
        cfg.owner = OTHER;
        cfg.deployer = OTHER;
        vm.expectRevert(bytes("Deploy: OWNER differs from the contract's fixed owner"));
        script.deploy(cfg);

        cfg = full();
        cfg.deployer = address(0);
        vm.expectRevert(bytes("Deploy: DEPLOYER unset"));
        script.deploy(cfg);

        cfg = full();
        cfg.chainId = block.chainid + 1;
        vm.expectRevert(bytes("Deploy: wrong chain"));
        script.deploy(cfg);

        cfg = full();
        cfg.royaltyBps = 501;
        vm.expectRevert(bytes("Deploy: ROYALTY_BPS above 500"));
        script.deploy(cfg);

        cfg = full();
        cfg.royaltyReceiver = address(0);
        vm.expectRevert(bytes("Deploy: ROYALTY_RECEIVER unset"));
        script.deploy(cfg);

        cfg = full();
        cfg.reserveAmount = 21;
        vm.expectRevert(bytes("Deploy: RESERVE_AMOUNT above 20"));
        script.deploy(cfg);

        cfg = full();
        cfg.reserveTo = address(0);
        vm.expectRevert(bytes("Deploy: RESERVE_TO unset"));
        script.deploy(cfg);
    }

    function test_chainGuardOnInk() public {
        Deploy.Config memory cfg = script.defaults();
        cfg.chainId = 57073;
        vm.chainId(57073);
        ShrinksEdition nft = script.deploy(cfg);
        assertEq(nft.owner(), CHRIS, "owner");
        vm.chainId(1);
        vm.expectRevert(bytes("Deploy: wrong chain"));
        script.deploy(cfg);
    }

    function testFuzz_royaltyAndReserveConfig(uint256 bps, uint256 amount) public {
        bps = bound(bps, 1, 500);
        amount = bound(amount, 0, 20);
        Deploy.Config memory cfg = script.defaults();
        cfg.royaltyReceiver = ROYALTIES;
        cfg.royaltyBps = bps;
        cfg.reserveTo = TEAM;
        cfg.reserveAmount = amount;
        ShrinksEdition nft = script.deploy(cfg);
        (address receiver, uint256 royalty) = nft.royaltyInfo(1, 10_000);
        assertEq(receiver, ROYALTIES, "receiver");
        assertEq(royalty, bps, "bps");
        assertEq(nft.reserved(), amount, "reserved");
        assertEq(nft.balanceOf(TEAM), amount, "team");
        assertFalse(nft.mintOpen(), "closed");
    }
}
