// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";

interface ScriptVM {
    function startBroadcast(address signer) external;
    function stopBroadcast() external;
}

contract Deploy {
    ScriptVM private constant VM = ScriptVM(address(uint160(uint256(keccak256("hevm cheat code")))));

    function checkNetwork(uint256 chainId) public pure {
        require(chainId == 57073, "Ink mainnet only");
    }

    function run() external returns (ShrinksEdition edition) {
        checkNetwork(block.chainid);
        VM.startBroadcast(CHRIS);
        edition = new ShrinksEdition();
        VM.stopBroadcast();
    }
}
