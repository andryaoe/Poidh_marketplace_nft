// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PoidhMarketplace} from "../src/PoidhMarketplace.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";

contract MockNFT is ERC721 {
    constructor() ERC721("Mock POIDH v3", "POIDH3") {}
    function mint(address to, uint256 id) external { _mint(to, id); }
}

contract MockRoyaltyNFT is ERC721, ERC2981 {
    constructor(address royaltyReceiver, uint96 bps) ERC721("Mock POIDH v2", "POIDH2") {
        _setDefaultRoyalty(royaltyReceiver, bps);
    }
    function mint(address to, uint256 id) external { _mint(to, id); }
    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}

contract MockBadRoyaltyNFT is ERC721 {
    constructor() ERC721("Bad Royalty", "BAD") {}
    function mint(address to, uint256 id) external { _mint(to, id); }
    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == 0x2a55205a || super.supportsInterface(interfaceId);
    }
    function royaltyInfo(uint256, uint256 salePrice) external pure returns (address, uint256) {
        return (address(0xCAFE), salePrice + 1); // intentionally invalid > price
    }
}

contract ReentrantSeller {
    PoidhMarketplace public market;
    bool public attacked;

    constructor(PoidhMarketplace _market) {
        market = _market;
    }

    function listToken(MockNFT nft, uint256 id, uint256 price) external {
        nft.approve(address(market), id);
        market.list(address(nft), id, price);
    }

    function triggerWithdraw() external {
        market.withdraw();
    }

    receive() external payable {
        if (!attacked) {
            attacked = true;
            market.withdraw();
        }
    }
}

contract PoidhMarketplaceTest is Test {
    PoidhMarketplace public market;
    MockNFT public nftNoRoyalty;
    MockRoyaltyNFT public nftRoyalty;
    MockBadRoyaltyNFT public nftBadRoyalty;
    MockNFT public unsupportedNft;

    address public seller = makeAddr("seller");
    address public buyer = makeAddr("buyer");
    address public royaltyReceiver = makeAddr("royaltyReceiver");

    function setUp() public {
        nftNoRoyalty = new MockNFT();
        nftRoyalty = new MockRoyaltyNFT(royaltyReceiver, 500); // 5%
        nftBadRoyalty = new MockBadRoyaltyNFT();
        unsupportedNft = new MockNFT();

        address[] memory cols = new address[](3);
        cols[0] = address(nftNoRoyalty);
        cols[1] = address(nftRoyalty);
        cols[2] = address(nftBadRoyalty);
        market = new PoidhMarketplace(cols);
    }

    function test_ConstructorValidation() public {
        address[] memory empty = new address[](0);
        vm.expectRevert(PoidhMarketplace.EmptyCollections.selector);
        new PoidhMarketplace(empty);

        address[] memory withZero = new address[](1);
        withZero[0] = address(0);
        vm.expectRevert(PoidhMarketplace.ZeroAddress.selector);
        new PoidhMarketplace(withZero);
    }

    function test_ListBuyWithdraw_NoRoyalty() public {
        nftNoRoyalty.mint(seller, 1);

        vm.startPrank(seller);
        nftNoRoyalty.approve(address(market), 1);
        market.list(address(nftNoRoyalty), 1, 1 ether);
        vm.stopPrank();

        assertEq(nftNoRoyalty.ownerOf(1), address(market));
        assertEq(market.getActiveListingsCount(), 1);

        vm.deal(buyer, 2 ether);
        uint256 sellerBalBefore = seller.balance;
        vm.prank(buyer);
        market.buy{value: 1 ether}(address(nftNoRoyalty), 1);

        // Pull payment: seller balance unchanged until withdraw()
        assertEq(nftNoRoyalty.ownerOf(1), buyer);
        assertEq(seller.balance, sellerBalBefore);
        assertEq(market.pendingWithdrawals(seller), 1 ether);
        assertEq(market.getActiveListingsCount(), 0);

        vm.prank(seller);
        market.withdraw();
        assertEq(seller.balance, sellerBalBefore + 1 ether);
        assertEq(market.pendingWithdrawals(seller), 0);
    }

    function test_ListBuyWithdraw_WithRoyalty() public {
        nftRoyalty.mint(seller, 10);

        vm.startPrank(seller);
        nftRoyalty.approve(address(market), 10);
        market.list(address(nftRoyalty), 10, 2 ether);
        vm.stopPrank();

        vm.deal(buyer, 2 ether);
        vm.prank(buyer);
        market.buy{value: 2 ether}(address(nftRoyalty), 10);

        // 5% of 2 ETH = 0.1 ETH royalty, 1.9 ETH seller
        assertEq(market.pendingWithdrawals(royaltyReceiver), 0.1 ether);
        assertEq(market.pendingWithdrawals(seller), 1.9 ether);

        vm.prank(royaltyReceiver);
        market.withdraw();
        assertEq(royaltyReceiver.balance, 0.1 ether);

        vm.prank(seller);
        market.withdraw();
        assertEq(seller.balance, 1.9 ether);
    }

    function test_CancelListing() public {
        nftNoRoyalty.mint(seller, 5);
        vm.startPrank(seller);
        nftNoRoyalty.approve(address(market), 5);
        market.list(address(nftNoRoyalty), 5, 0.5 ether);

        vm.stopPrank();
        vm.prank(buyer);
        vm.expectRevert(PoidhMarketplace.NotSeller.selector);
        market.cancel(address(nftNoRoyalty), 5);

        vm.prank(seller);
        market.cancel(address(nftNoRoyalty), 5);

        assertEq(nftNoRoyalty.ownerOf(5), seller);
        assertEq(market.getActiveListingsCount(), 0);
    }

    function test_ActiveListingsSwapAndPop() public {
        nftNoRoyalty.mint(seller, 1);
        nftNoRoyalty.mint(seller, 2);
        nftNoRoyalty.mint(seller, 3);

        vm.startPrank(seller);
        nftNoRoyalty.setApprovalForAll(address(market), true);
        market.list(address(nftNoRoyalty), 1, 1 ether);
        market.list(address(nftNoRoyalty), 2, 2 ether);
        market.list(address(nftNoRoyalty), 3, 3 ether);
        // Cancel middle element (id 2), id 3 should swap into index 1
        market.cancel(address(nftNoRoyalty), 2);
        vm.stopPrank();

        PoidhMarketplace.ListingView[] memory active = market.getActiveListings(0, 10);
        assertEq(active.length, 2);
        assertEq(active[0].tokenId, 1);
        assertEq(active[1].tokenId, 3);

        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        market.buy{value: 1 ether}(address(nftNoRoyalty), 1);

        active = market.getActiveListings(0, 10);
        assertEq(active.length, 1);
        assertEq(active[0].tokenId, 3);
    }

    function test_RevertCasesAndBadRoyalty() public {
        unsupportedNft.mint(seller, 1);
        vm.startPrank(seller);
        unsupportedNft.approve(address(market), 1);
        vm.expectRevert(PoidhMarketplace.UnsupportedCollection.selector);
        market.list(address(unsupportedNft), 1, 1 ether);
        vm.stopPrank();

        nftBadRoyalty.mint(seller, 99);
        vm.startPrank(seller);
        nftBadRoyalty.approve(address(market), 99);
        market.list(address(nftBadRoyalty), 99, 1 ether);
        vm.stopPrank();

        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        market.buy{value: 1 ether}(address(nftBadRoyalty), 99);
        // Safe fallback: royalty > price ignored, seller gets full 1 ETH
        assertEq(market.pendingWithdrawals(seller), 1 ether);

        // Direct ETH send must revert
        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        (bool ok, ) = address(market).call{value: 0.1 ether}("");
        assertFalse(ok);
    }

    function test_ReentrancyBlockedOnWithdraw() public {
        ReentrantSeller attacker = new ReentrantSeller(market);
        nftNoRoyalty.mint(address(attacker), 77);
        attacker.listToken(nftNoRoyalty, 77, 1 ether);

        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        market.buy{value: 1 ether}(address(nftNoRoyalty), 77);

        vm.deal(address(market), 5 ether); // extra ETH inside contract
        vm.expectRevert(PoidhMarketplace.TransferFailed.selector);
        attacker.triggerWithdraw();
    }

    function testFuzz_BuyAndWithdraw(uint96 price) public {
        vm.assume(price > 0);
        nftRoyalty.mint(seller, 55);

        vm.startPrank(seller);
        nftRoyalty.approve(address(market), 55);
        market.list(address(nftRoyalty), 55, price);
        vm.stopPrank();

        vm.deal(buyer, price);
        vm.prank(buyer);
        market.buy{value: price}(address(nftRoyalty), 55);

        uint256 total = market.pendingWithdrawals(seller) + market.pendingWithdrawals(royaltyReceiver);
        assertEq(total, price);
    }
}
