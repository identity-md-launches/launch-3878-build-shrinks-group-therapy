// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

address constant CHRIS = 0x506AEC168001d147af25844cCa71d53ca8235C52;

/// @notice Sequential IDs 1..1000. Public minting can be paused independently of transfers.
contract ShrinksEdition is ERC721, ERC2981, Ownable2Step, ReentrancyGuard {
    uint256 public constant MAX_SUPPLY = 1_000;
    uint256 public constant WALLET_CAP = 2;
    uint256 public constant MAX_RESERVE = 20;
    uint96 public constant MAX_ROYALTY_BPS = 500;

    uint256 public totalSupply;
    uint256 public reserved;
    mapping(address wallet => uint256 quantity) public minted;
    bool public mintOpen;
    bool public baseURIFrozen;
    string public baseURI;
    string public contractURI;

    error MintClosed();
    error ZeroQuantity();
    error WalletLimit();
    error ReserveLimit();
    error SupplyLimit();
    error RoyaltyLimit();
    error InvalidURI();
    error Frozen();

    event MintOpenChanged(bool open);
    event TeamReserved(address indexed recipient, uint256 firstId, uint256 quantity);
    event RoyaltyChanged(address indexed receiver, uint96 bps);
    event BaseURIChanged(string uri);
    event BaseURIFrozen(string finalURI);
    event ContractURIUpdated();

    constructor() ERC721("SHRINKS: Group Therapy - Shrink Wrapped Edition", "SHRINKS") Ownable(CHRIS) {}

    function setMintOpen(bool open) external onlyOwner {
        mintOpen = open;
        emit MintOpenChanged(open);
    }

    /// @notice Free, nonpayable. Transferring away a token never replenishes the allowance.
    function mint(uint256 quantity) external nonReentrant {
        if (!mintOpen) revert MintClosed();
        if (quantity > WALLET_CAP - minted[msg.sender]) revert WalletLimit();
        minted[msg.sender] += quantity;
        _issue(msg.sender, quantity);
    }

    /// @notice Issue team inventory from remaining supply even when the public mint is closed.
    function reserve(address recipient, uint256 quantity) external nonReentrant onlyOwner {
        if (quantity > MAX_RESERVE - reserved) revert ReserveLimit();
        reserved += quantity;
        emit TeamReserved(recipient, totalSupply + 1, quantity);
        _issue(recipient, quantity);
    }

    // Both callers share a lock and enforce small bounds before any receiver callback.
    function _issue(address recipient, uint256 quantity) private {
        if (quantity == 0) revert ZeroQuantity();
        if (quantity > MAX_SUPPLY - totalSupply) revert SupplyLimit();
        for (uint256 i; i < quantity; ++i) {
            // ERC721 emits Transfer from the zero address before each receiver hook.
            // forge-lint: disable-next-line(missing-events-arithmetic)
            _safeMint(recipient, ++totalSupply);
        }
    }

    function setRoyalty(address receiver, uint96 bps) external onlyOwner {
        if (bps > MAX_ROYALTY_BPS) revert RoyaltyLimit();
        _setDefaultRoyalty(receiver, bps);
        emit RoyaltyChanged(receiver, bps);
    }

    /// @param uri Directory prefix including its final slash.
    function setBaseURI(string calldata uri) external onlyOwner {
        if (baseURIFrozen) revert Frozen();
        bytes calldata data = bytes(uri);
        if (data.length < 2 || data[data.length - 1] != "/") revert InvalidURI();
        baseURI = uri;
        emit BaseURIChanged(uri);
    }

    function freezeBaseURI() external onlyOwner {
        if (baseURIFrozen) revert Frozen();
        if (bytes(baseURI).length == 0) revert InvalidURI();
        baseURIFrozen = true;
        emit BaseURIFrozen(baseURI);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        if (bytes(baseURI).length == 0) return "";
        return string.concat(baseURI, Strings.toString(tokenId), ".json");
    }

    /// @dev Collection-level branding remains independent of the token metadata freeze.
    function setContractURI(string calldata uri) external onlyOwner {
        if (bytes(uri).length == 0) revert InvalidURI();
        contractURI = uri;
        emit ContractURIUpdated();
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
