// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @dev The project vendors no forge-std, so the tests declare the cheatcodes they use.
interface Cheats {
    struct Log {
        bytes32[] topics;
        bytes data;
        address emitter;
    }

    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
    function expectRevert() external;
    function expectRevert(bytes calldata data) external;
    function expectRevert(bytes4 selector) external;
    function expectEmit(bool checkTopic1, bool checkTopic2, bool checkTopic3, bool checkData, address emitter)
        external;
    function recordLogs() external;
    function getRecordedLogs() external returns (Log[] memory);
    function snapshotState() external returns (uint256);
    function revertToState(uint256 id) external returns (bool);
    function revertToStateAndDelete(uint256 id) external returns (bool);
    function chainId(uint256 newChainId) external;
    function deal(address who, uint256 value) external;
    function assume(bool condition) external pure;
}

/// @dev Minimal assertions: a revert fails the test, the same as forge-std's assertions.
abstract contract Base {
    Cheats internal constant vm = Cheats(address(uint160(uint256(keccak256("hevm cheat code")))));

    function assertTrue(bool ok, string memory why) internal pure {
        require(ok, why);
    }

    function assertFalse(bool ok, string memory why) internal pure {
        require(!ok, why);
    }

    function assertEq(uint256 a, uint256 b, string memory why) internal pure {
        if (a != b) revert(string.concat(why, ": ", _str(a), " != ", _str(b)));
    }

    function assertEq(address a, address b, string memory why) internal pure {
        require(a == b, why);
    }

    function assertEq(bytes memory a, bytes memory b, string memory why) internal pure {
        require(keccak256(a) == keccak256(b), why);
    }

    function assertEq(bytes32 a, bytes32 b, string memory why) internal pure {
        require(a == b, why);
    }

    function assertEqStr(string memory a, string memory b, string memory why) internal pure {
        require(keccak256(bytes(a)) == keccak256(bytes(b)), string.concat(why, ": got ", a));
    }

    function bound(uint256 x, uint256 lo, uint256 hi) internal pure returns (uint256) {
        require(lo <= hi, "bound");
        uint256 size = hi - lo;
        if (size == type(uint256).max) return x;
        return lo + (x % (size + 1));
    }

    function _str(uint256 v) private pure returns (string memory) {
        if (v == 0) return "0";
        bytes memory b;
        while (v != 0) {
            b = abi.encodePacked(bytes1(uint8(48 + (v % 10))), b);
            v /= 10;
        }
        return string(b);
    }
}
