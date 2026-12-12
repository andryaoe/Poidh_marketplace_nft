// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PoidhMarketplace} from "../src/PoidhMarketplace.sol";

contract DeployPoidhMarketplace is Script {
    address constant ARB_V1 = 0xdfFE8A4a4103f968Ffd61fd082D08c41dCf9b940;
    address constant ARB_V2 = 0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80;
    address constant ARB_V3 = 0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A;

    address constant BASE_V2 = 0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80;
    address constant BASE_V3 = 0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A;

    address constant ETH_V3 = 0x9c5F45D5e1382e4058D334d93C6c01442012a4D9;

    function run() external returns (PoidhMarketplace deployed) {
        address[] memory collections;

        if (block.chainid == 1) {
            collections = new address[](1);
            collections[0] = ETH_V3;
        } else if (block.chainid == 42161) {
            collections = new address[](3);
            collections[0] = ARB_V1;
            collections[1] = ARB_V2;
            collections[2] = ARB_V3;
        } else if (block.chainid == 8453) {
            collections = new address[](2);
            collections[0] = BASE_V2;
            collections[1] = BASE_V3;
        } else {
            revert("Unsupported chainId: use 1 (Ethereum), 42161 (Arbitrum), or 8453 (Base)");
        }

        vm.startBroadcast();
        deployed = new PoidhMarketplace(collections);
        vm.stopBroadcast();

        console2.log("Chain ID:", block.chainid);
        console2.log("PoidhMarketplace deployed at:", address(deployed));
    }
}
