// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/SimpleHedge.sol";

contract Deploy is Script {
    function run() external {
        address token = vm.envAddress("TOKEN");
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(deployerKey);

        SimpleHedge hedge = new SimpleHedge(token);
        console.log("SimpleHedge deployed at:", address(hedge));

        vm.stopBroadcast();
    }
}
