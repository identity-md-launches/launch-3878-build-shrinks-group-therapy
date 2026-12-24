// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ShrinksEdition, CHRIS} from "../src/ShrinksEdition.sol";

/// @dev The project vendors no forge-std, so the script declares the cheatcodes it uses.
interface ScriptVM {
    function startBroadcast(address signer) external;
    function stopBroadcast() external;
    function envOr(string calldata name, address defaultValue) external view returns (address);
    function envOr(string calldata name, uint256 defaultValue) external view returns (uint256);
    function envOr(string calldata name, bool defaultValue) external view returns (bool);
    function envOr(string calldata name, string calldata defaultValue) external view returns (string memory);
}

/// @notice Deploys one ShrinksEdition and optionally applies the owner's launch settings in the same run.
/// @dev `run()` only reads the environment; `deploy(Config)` does the work so tests can pass values directly.
///      Without `--rpc-url` the script executes in a local EVM and broadcasts nothing (the dry run).
///      ShrinksEdition fixes its owner in bytecode (`CHRIS`); `owner` here is an assertion, not a setting.
contract Deploy {
    ScriptVM private constant VM = ScriptVM(address(uint160(uint256(keccak256("hevm cheat code")))));

    struct Config {
        /// Account that signs the creation (and any owner actions). Env DEPLOYER, default `owner`.
        address deployer;
        /// Owner the deployed contract must report. Env OWNER, default CHRIS from the contract.
        address owner;
        /// Required `block.chainid`, or 0 for any chain. Env CHAIN_ID, default 0.
        uint256 chainId;
        /// Token metadata prefix ending in "/", or empty to skip. Env BASE_URI, default "".
        string baseURI;
        /// Collection metadata URI, or empty to skip. Env CONTRACT_URI, default "".
        string contractURI;
        /// ERC-2981 receiver; used only when `royaltyBps` > 0. Env ROYALTY_RECEIVER, default unset.
        address royaltyReceiver;
        /// ERC-2981 rate in basis points, 0..500; 0 leaves the contract default of 0%. Env ROYALTY_BPS, default 0.
        uint256 royaltyBps;
        /// Team reserve recipient; used only when `reserveAmount` > 0. Env RESERVE_TO, default unset.
        address reserveTo;
        /// Team pieces to mint now, 0..20. Env RESERVE_AMOUNT, default 0.
        uint256 reserveAmount;
        /// Open the public mint at the end of the run. Env OPEN_MINT, default false.
        bool openMint;
    }

    /// @notice The documented defaults: deploy only, signed by the contract's fixed owner, on any chain.
    function defaults() public pure returns (Config memory cfg) {
        cfg.owner = CHRIS;
        cfg.deployer = CHRIS;
    }

    /// @notice Defaults overlaid with any environment variables that are set.
    function readConfig() public view returns (Config memory cfg) {
        Config memory d = defaults();
        cfg.owner = VM.envOr("OWNER", d.owner);
        cfg.deployer = VM.envOr("DEPLOYER", cfg.owner);
        cfg.chainId = VM.envOr("CHAIN_ID", d.chainId);
        cfg.baseURI = VM.envOr("BASE_URI", d.baseURI);
        cfg.contractURI = VM.envOr("CONTRACT_URI", d.contractURI);
        cfg.royaltyReceiver = VM.envOr("ROYALTY_RECEIVER", d.royaltyReceiver);
        cfg.royaltyBps = VM.envOr("ROYALTY_BPS", d.royaltyBps);
        cfg.reserveTo = VM.envOr("RESERVE_TO", d.reserveTo);
        cfg.reserveAmount = VM.envOr("RESERVE_AMOUNT", d.reserveAmount);
        cfg.openMint = VM.envOr("OPEN_MINT", d.openMint);
    }

    function run() external returns (ShrinksEdition edition) {
        return deploy(readConfig());
    }

    /// @notice True when the configuration asks for any owner-only call after creation.
    function needsOwnerActions(Config memory cfg) public pure returns (bool) {
        return bytes(cfg.baseURI).length != 0 || bytes(cfg.contractURI).length != 0 || cfg.royaltyBps != 0
            || cfg.reserveAmount != 0 || cfg.openMint;
    }

    /// @notice Rejects a configuration before anything is created, so a bad value costs no gas on chain.
    function validate(Config memory cfg) public view {
        require(cfg.chainId == 0 || cfg.chainId == block.chainid, "Deploy: wrong chain");
        require(cfg.deployer != address(0), "Deploy: DEPLOYER unset");
        require(cfg.owner == CHRIS, "Deploy: OWNER differs from the contract's fixed owner");
        if (needsOwnerActions(cfg)) {
            require(cfg.deployer == cfg.owner, "Deploy: owner actions need DEPLOYER == OWNER");
        }
        require(cfg.royaltyBps <= 500, "Deploy: ROYALTY_BPS above 500");
        if (cfg.royaltyBps != 0) require(cfg.royaltyReceiver != address(0), "Deploy: ROYALTY_RECEIVER unset");
        require(cfg.reserveAmount <= 20, "Deploy: RESERVE_AMOUNT above 20");
        if (cfg.reserveAmount != 0) require(cfg.reserveTo != address(0), "Deploy: RESERVE_TO unset");
    }

    function deploy(Config memory cfg) public returns (ShrinksEdition edition) {
        validate(cfg);
        VM.startBroadcast(cfg.deployer);
        edition = new ShrinksEdition();
        if (bytes(cfg.baseURI).length != 0) edition.setBaseURI(cfg.baseURI);
        if (bytes(cfg.contractURI).length != 0) edition.setContractURI(cfg.contractURI);
        // forge-lint: disable-next-line(unsafe-typecast)
        if (cfg.royaltyBps != 0) edition.setRoyalty(cfg.royaltyReceiver, uint96(cfg.royaltyBps));
        if (cfg.reserveAmount != 0) edition.reserve(cfg.reserveTo, cfg.reserveAmount);
        if (cfg.openMint) edition.setMintOpen(true);
        VM.stopBroadcast();
        require(edition.owner() == cfg.owner, "Deploy: owner mismatch");
    }
}
