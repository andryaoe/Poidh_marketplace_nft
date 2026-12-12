// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}

interface IERC721 {
    function transferFrom(address from, address to, uint256 tokenId) external;
}

interface IERC2981 {
    function royaltyInfo(uint256 tokenId, uint256 salePrice)
        external
        view
        returns (address receiver, uint256 royaltyAmount);
}

contract PoidhMarketplace is ReentrancyGuard {
    struct Listing {
        address seller;
        uint96 indexPlusOne;
        uint256 price;
    }

    struct ActiveKey {
        address nft;
        uint256 tokenId;
    }

    struct ListingView {
        address nft;
        uint256 tokenId;
        address seller;
        uint256 price;
    }

    bytes4 private constant _INTERFACE_ID_ERC2981 = 0x2a55205a;

    mapping(address => bool) public isSupportedCollection;
    mapping(address => mapping(uint256 => Listing)) public listings;
    mapping(address => uint256) public pendingWithdrawals;

    ActiveKey[] private _activeListings;

    event Listed(address indexed nft, uint256 indexed tokenId, address indexed seller, uint256 price);
    event Cancelled(address indexed nft, uint256 indexed tokenId, address indexed seller);
    event Purchased(
        address indexed nft,
        uint256 indexed tokenId,
        address indexed seller,
        address buyer,
        uint256 price,
        address royaltyReceiver,
        uint256 royaltyAmount
    );
    event Withdrawn(address indexed account, uint256 amount);

    error EmptyCollections();
    error ZeroAddress();
    error UnsupportedCollection();
    error InvalidPrice();
    error AlreadyListed();
    error NotListed();
    error NotSeller();
    error IncorrectPrice();
    error NothingToWithdraw();
    error TransferFailed();

    constructor(address[] memory supportedCollections) {
        uint256 len = supportedCollections.length;
        if (len == 0) revert EmptyCollections();

        for (uint256 i = 0; i < len; ++i) {
            address col = supportedCollections[i];
            if (col == address(0)) revert ZeroAddress();
            isSupportedCollection[col] = true;
        }
    }

    function list(address nft, uint256 tokenId, uint256 price) external nonReentrant {
        if (!isSupportedCollection[nft]) revert UnsupportedCollection();
        if (price == 0) revert InvalidPrice();
        if (listings[nft][tokenId].seller != address(0)) revert AlreadyListed();

        _activeListings.push(ActiveKey({nft: nft, tokenId: tokenId}));
        listings[nft][tokenId] = Listing({
            seller: msg.sender,
            indexPlusOne: uint96(_activeListings.length),
            price: price
        });

        IERC721(nft).transferFrom(msg.sender, address(this), tokenId);
        emit Listed(nft, tokenId, msg.sender, price);
    }

    function cancel(address nft, uint256 tokenId) external nonReentrant {
        Listing memory item = listings[nft][tokenId];
        if (item.seller == address(0)) revert NotListed();
        if (msg.sender != item.seller) revert NotSeller();

        _removeListing(nft, tokenId, item.indexPlusOne);
        IERC721(nft).transferFrom(address(this), msg.sender, tokenId);
        emit Cancelled(nft, tokenId, msg.sender);
    }

    function buy(address nft, uint256 tokenId) external payable nonReentrant {
        Listing memory item = listings[nft][tokenId];
        if (item.seller == address(0)) revert NotListed();
        if (msg.value != item.price) revert IncorrectPrice();

        _removeListing(nft, tokenId, item.indexPlusOne);

        (address royaltyReceiver, uint256 royaltyAmount) = _getRoyalty(nft, tokenId, item.price);
        if (royaltyReceiver != address(0) && royaltyAmount > 0 && royaltyAmount <= item.price) {
            pendingWithdrawals[royaltyReceiver] += royaltyAmount;
            pendingWithdrawals[item.seller] += (item.price - royaltyAmount);
        } else {
            royaltyReceiver = address(0);
            royaltyAmount = 0;
            pendingWithdrawals[item.seller] += item.price;
        }

        IERC721(nft).transferFrom(address(this), msg.sender, tokenId);
        emit Purchased(nft, tokenId, item.seller, msg.sender, item.price, royaltyReceiver, royaltyAmount);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        pendingWithdrawals[msg.sender] = 0;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit Withdrawn(msg.sender, amount);
    }

    function getListing(address nft, uint256 tokenId) external view returns (address seller, uint256 price) {
        Listing storage item = listings[nft][tokenId];
        return (item.seller, item.price);
    }

    function getActiveListingsCount() external view returns (uint256) {
        return _activeListings.length;
    }

    function getActiveListings(uint256 offset, uint256 limit) external view returns (ListingView[] memory result) {
        uint256 total = _activeListings.length;
        if (offset >= total || limit == 0) {
            return new ListingView[](0);
        }

        uint256 remaining = total - offset;
        uint256 count = limit < remaining ? limit : remaining;
        result = new ListingView[](count);

        for (uint256 i = 0; i < count; ++i) {
            ActiveKey storage key = _activeListings[offset + i];
            Listing storage item = listings[key.nft][key.tokenId];
            result[i] = ListingView({
                nft: key.nft,
                tokenId: key.tokenId,
                seller: item.seller,
                price: item.price
            });
        }
    }

    function _removeListing(address nft, uint256 tokenId, uint96 indexPlusOne) private {
        uint256 index = uint256(indexPlusOne) - 1;
        uint256 lastIndex = _activeListings.length - 1;

        if (index != lastIndex) {
            ActiveKey memory lastKey = _activeListings[lastIndex];
            _activeListings[index] = lastKey;
            listings[lastKey.nft][lastKey.tokenId].indexPlusOne = indexPlusOne;
        }

        _activeListings.pop();
        delete listings[nft][tokenId];
    }

    function _getRoyalty(address nft, uint256 tokenId, uint256 salePrice)
        private
        view
        returns (address receiver, uint256 amount)
    {
        try IERC165(nft).supportsInterface(_INTERFACE_ID_ERC2981) returns (bool supported) {
            if (!supported) return (address(0), 0);
        } catch {
            return (address(0), 0);
        }

        try IERC2981(nft).royaltyInfo(tokenId, salePrice) returns (address r, uint256 a) {
            return (r, a);
        } catch {
            return (address(0), 0);
        }
    }
}
