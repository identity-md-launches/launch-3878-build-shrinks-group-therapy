// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {WalletGas} from "./utils/WalletGas.sol";
import {MockShrinkPackVault, AcceptingWallet} from "./utils/Mocks.sol";
import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

/// @dev `mint`, `reserve` and safe transfers reach OpenZeppelin's receiver check, which catches a
///      failed `onERC721Received` call. These show that at the gas a wallet's estimate gives, each
///      call still mints, reserves or moves the token, emitting the same events as with gas to spare.
contract ShrinksEditionWalletGasTest is WalletGas {
    address internal constant ALICE = address(0xA11CE);
    ShrinksEdition internal nft;
    MockShrinkPackVault internal vault;
    AcceptingWallet internal smart;

    function setUp() public {
        nft = new ShrinksEdition();
        vault = new MockShrinkPackVault(IERC721(address(nft)));
        smart = new AcceptingWallet();
        vm.prank(CHRIS);
        nft.setMintOpen(true);
    }

    function test_publicMintFromAnEOA() public {
        assertSameAtWalletGas(ALICE, address(nft), abi.encodeCall(nft.mint, (2)));
        assertSameAtWalletGas(ALICE, address(nft), abi.encodeCall(nft.mint, (1)));
    }

    function test_publicMintFromASmartAccountWithAHook() public {
        assertSameAtWalletGas(address(smart), address(nft), abi.encodeCall(nft.mint, (2)));
    }

    function test_publicMintThroughASmartAccount() public {
        assertSameAtWalletGas(ALICE, address(smart), abi.encodeCall(smart.exec, (address(nft), abi.encodeCall(nft.mint, (2)))));
    }

    function test_reserveToEOAAndToAContract() public {
        assertSameAtWalletGas(CHRIS, address(nft), abi.encodeCall(nft.reserve, (ALICE, 20)));
        assertSameAtWalletGas(CHRIS, address(nft), abi.encodeCall(nft.reserve, (address(smart), 20)));
    }

    function test_sealIntoVaultAndUnseal() public {
        vm.prank(ALICE);
        nft.mint(1);
        assertSameAtWalletGas(
            ALICE,
            address(nft),
            abi.encodeWithSignature("safeTransferFrom(address,address,uint256)", ALICE, address(vault), uint256(1))
        );
        vm.prank(ALICE);
        nft.safeTransferFrom(ALICE, address(vault), 1);
        assertSameAtWalletGas(ALICE, address(vault), abi.encodeCall(vault.unseal, (1)));
    }

    function test_lastPiecesAtTheCap() public {
        for (uint160 i; i < 499; ++i) {
            vm.prank(address(0x9000_0000 + i));
            nft.mint(2);
        }
        assertSameAtWalletGas(address(smart), address(nft), abi.encodeCall(nft.mint, (2)));
    }
}
