// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

/// @dev Shaped like ShrinkPackVault: the holder moves the token in with safeTransferFrom, the vault
///      records who sealed it and hands it back with safeTransferFrom.
contract MockShrinkPackVault is IERC721Receiver {
    IERC721 public immutable token;
    mapping(uint256 id => address holder) public sealedBy;
    uint256 public sealedCount;

    event Sealed(address indexed holder, uint256 indexed id);
    event Unsealed(address indexed holder, uint256 indexed id);

    constructor(IERC721 token_) {
        token = token_;
    }

    function onERC721Received(address, address from, uint256 id, bytes calldata) external returns (bytes4) {
        require(msg.sender == address(token), "wrong token");
        require(from != address(0), "no mints");
        sealedBy[id] = from;
        ++sealedCount;
        emit Sealed(from, id);
        return IERC721Receiver.onERC721Received.selector;
    }

    /// @dev The vault's other entry: the holder approves, the vault pulls with transferFrom.
    function sealByPull(uint256 id) external {
        token.transferFrom(msg.sender, address(this), id);
        sealedBy[id] = msg.sender;
        ++sealedCount;
        emit Sealed(msg.sender, id);
    }

    function unseal(uint256 id) external {
        require(sealedBy[id] == msg.sender, "not sealer");
        delete sealedBy[id];
        --sealedCount;
        emit Unsealed(msg.sender, id);
        token.safeTransferFrom(address(this), msg.sender, id);
    }
}

/// @dev A smart account that mints for itself and accepts tokens.
contract AcceptingWallet is IERC721Receiver {
    uint256 public received;

    function exec(address target, bytes calldata data) external returns (bytes memory) {
        (bool ok, bytes memory ret) = target.call(data);
        if (!ok) {
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
        return ret;
    }

    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        ++received;
        return IERC721Receiver.onERC721Received.selector;
    }
}

/// @dev Implements no receiver hook at all.
contract NoReceiver {}

/// @dev Returns the wrong magic value.
contract WrongMagic {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return 0xdeadbeef;
    }
}

/// @dev Reverts with no reason data, which OpenZeppelin maps to ERC721InvalidReceiver.
contract SilentReverter {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        revert();
    }
}

/// @dev Burns all the gas it is given.
contract GasBurner {
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        while (true) {}
        return 0;
    }
}
