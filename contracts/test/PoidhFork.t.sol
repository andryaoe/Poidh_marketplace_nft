// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PoidhMarketplace} from "../src/PoidhMarketplace.sol";

interface IERC721View {
    function ownerOf(uint256 tokenId) external view returns (address);
    function approve(address to, uint256 tokenId) external;
}

contract PoidhForkTest is Test {
    address constant ARB_V1 = 0xdfFE8A4a4103f968Ffd61fd082D08c41dCf9b940;
    address constant ARB_V2 = 0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80;
    address constant ARB_V3 = 0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A;

    address constant BASE_V2 = 0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80;
    address constant BASE_V3 = 0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A;

    address constant ETH_V3 = 0x9c5F45D5e1382e4058D334d93C6c01442012a4D9;

    address constant ARB_ROYALTY = 0x1a706a29822921d6c641E472bD33CF945A13FEF9;
    address constant BASE_ROYALTY = 0xdA0fc970CBa6f541ba39276A46E1118aCeBa3916;

    function _findToken(address nft) internal view returns (uint256 tokenId, address owner) {
        for (uint256 id = 1; id <= 25; ++id) {
            try IERC721View(nft).ownerOf(id) returns (address o) {
                if (o != address(0)) return (id, o);
            } catch {}
        }
        revert("No token found in 1..25");
    }

    function _verifyCollectionLifecycle(
        PoidhMarketplace market,
        address nft,
        address royaltyReceiver
    ) internal {
        (uint256 tokenId, address seller) = _findToken(nft);
        address buyer = makeAddr("forkBuyer");

        vm.startPrank(seller);
        IERC721View(nft).approve(address(market), tokenId);
        market.list(nft, tokenId, 0.5 ether);
        assertEq(IERC721View(nft).ownerOf(tokenId), address(market));
        market.cancel(nft, tokenId);
        assertEq(IERC721View(nft).ownerOf(tokenId), seller);

        IERC721View(nft).approve(address(market), tokenId);
        market.list(nft, tokenId, 1 ether);
        vm.stopPrank();

        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        market.buy{value: 1 ether}(nft, tokenId);
        assertEq(IERC721View(nft).ownerOf(tokenId), buyer);

        if (royaltyReceiver != address(0)) {
            assertEq(market.pendingWithdrawals(royaltyReceiver), 0.05 ether);
            assertEq(market.pendingWithdrawals(seller), 0.95 ether);

            uint256 rBefore = royaltyReceiver.balance;
            vm.prank(royaltyReceiver);
            market.withdraw();
            assertEq(royaltyReceiver.balance, rBefore + 0.05 ether);
        } else {
            assertEq(market.pendingWithdrawals(seller), 1 ether);
        }

        uint256 sBefore = seller.balance;
        vm.prank(seller);
        market.withdraw();
        assertEq(seller.balance, sBefore + (royaltyReceiver != address(0) ? 0.95 ether : 1 ether));
    }

    function test_ArbitrumFork_AllThreeCollections() public {
        vm.createSelectFork("arbitrum");

        address[] memory cols = new address[](3);
        cols[0] = ARB_V1;
        cols[1] = ARB_V2;
        cols[2] = ARB_V3;
        PoidhMarketplace market = new PoidhMarketplace(cols);

        _verifyCollectionLifecycle(market, ARB_V1, ARB_ROYALTY);
        _verifyCollectionLifecycle(market, ARB_V2, ARB_ROYALTY);
        _verifyCollectionLifecycle(market, ARB_V3, address(0));
    }

    function test_BaseFork_AllTwoCollections() public {
        vm.createSelectFork("base");

        address[] memory cols = new address[](2);
        cols[0] = BASE_V2;
        cols[1] = BASE_V3;
        PoidhMarketplace market = new PoidhMarketplace(cols);

        _verifyCollectionLifecycle(market, BASE_V2, BASE_ROYALTY);
        _verifyCollectionLifecycle(market, BASE_V3, address(0));
    }

    function test_EthereumFork_V3Collection() public {
        vm.createSelectFork("mainnet");

        address[] memory cols = new address[](1);
        cols[0] = ETH_V3;
        PoidhMarketplace market = new PoidhMarketplace(cols);

        _verifyCollectionLifecycle(market, ETH_V3, address(0));
    }
}
