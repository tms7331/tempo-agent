// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/SimpleHedge.sol";

contract MockUSDC {
    string public name = "USD Coin";
    uint8 public decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "insufficient balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(balanceOf[from] >= amount, "insufficient balance");
        require(allowance[from][msg.sender] >= amount, "insufficient allowance");
        balanceOf[from] -= amount;
        allowance[from][msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract SimpleHedgeTest is Test {
    SimpleHedge public hedge;
    MockUSDC public usdc;

    address creator = address(0xA);
    address counterparty = address(0xB);

    uint256 constant DEPOSIT = 200e6; // 200 USDC
    uint256 constant LOCKED_PRICE = 200000; // $2000.00 in cents
    uint256 constant DURATION = 30 days;

    function setUp() public {
        usdc = new MockUSDC();
        hedge = new SimpleHedge(address(usdc));

        usdc.mint(creator, 1000e6);
        usdc.mint(counterparty, 1000e6);

        vm.prank(creator);
        usdc.approve(address(hedge), type(uint256).max);

        vm.prank(counterparty);
        usdc.approve(address(hedge), type(uint256).max);
    }

    function testCreateOffer() public {
        vm.prank(creator);
        uint256 id = hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        assertEq(id, 0);
        assertEq(hedge.getOfferCount(), 1);

        SimpleHedge.Offer memory o = hedge.getOffer(0);
        assertEq(o.creator, creator);
        assertEq(o.counterparty, address(0));
        assertEq(o.lockedPrice, LOCKED_PRICE);
        assertEq(o.deposit, DEPOSIT);
        assertFalse(o.accepted);
        assertFalse(o.settled);

        assertEq(usdc.balanceOf(creator), 800e6);
        assertEq(usdc.balanceOf(address(hedge)), 200e6);
    }

    function testAcceptOffer() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        SimpleHedge.Offer memory o = hedge.getOffer(0);
        assertEq(o.counterparty, counterparty);
        assertTrue(o.accepted);

        assertEq(usdc.balanceOf(address(hedge)), 400e6);
    }

    function testCreatorCannotAcceptOwn() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(creator);
        vm.expectRevert("creator cannot accept own offer");
        hedge.acceptOffer(0);
    }

    function testSettlePriceUp() public {
        // Price goes from $2000 to $2400 (20% up) — creator wins
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        uint256 actualPrice = 240000; // $2400.00

        vm.prank(creator);
        hedge.settle(0, actualPrice);

        // creator gets 200 + 200*20% = 240, counterparty gets 160
        assertEq(usdc.balanceOf(creator), 800e6 + 240e6);
        assertEq(usdc.balanceOf(counterparty), 800e6 + 160e6);
    }

    function testSettlePriceDown() public {
        // Price goes from $2000 to $1800 (10% down) — counterparty wins
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        uint256 actualPrice = 180000; // $1800.00

        vm.prank(counterparty);
        hedge.settle(0, actualPrice);

        // counterparty gets 200 + 200*10% = 220, creator gets 180
        assertEq(usdc.balanceOf(creator), 800e6 + 180e6);
        assertEq(usdc.balanceOf(counterparty), 800e6 + 220e6);
    }

    function testSettleNoChange() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        vm.prank(creator);
        hedge.settle(0, LOCKED_PRICE);

        // Even split
        assertEq(usdc.balanceOf(creator), 800e6 + 200e6);
        assertEq(usdc.balanceOf(counterparty), 800e6 + 200e6);
    }

    function testSettleCapped() public {
        // Price doubles — creator gets entire pool (capped)
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        uint256 actualPrice = 400000; // $4000.00 (100% up)

        vm.prank(creator);
        hedge.settle(0, actualPrice);

        assertEq(usdc.balanceOf(creator), 800e6 + 400e6);
        assertEq(usdc.balanceOf(counterparty), 800e6);
    }

    function testSettleMoreThanDouble() public {
        // Price triples — still capped at pool
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        uint256 actualPrice = 600000; // $6000.00 (200% up)

        vm.prank(creator);
        hedge.settle(0, actualPrice);

        assertEq(usdc.balanceOf(creator), 800e6 + 400e6);
        assertEq(usdc.balanceOf(counterparty), 800e6);
    }

    function testCancelOffer() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(creator);
        hedge.cancelOffer(0);

        assertEq(usdc.balanceOf(creator), 1000e6); // full refund
        assertTrue(hedge.getOffer(0).settled); // marked settled to prevent reuse
    }

    function testCannotCancelAccepted() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        vm.prank(creator);
        vm.expectRevert("cannot cancel accepted offer");
        hedge.cancelOffer(0);
    }

    function testCannotSettleTwice() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        vm.prank(creator);
        hedge.settle(0, 240000);

        vm.prank(creator);
        vm.expectRevert("already settled");
        hedge.settle(0, 240000);
    }

    function testOnlyPartiesCanSettle() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        address rando = address(0xC);
        vm.prank(rando);
        vm.expectRevert("only parties can settle");
        hedge.settle(0, 240000);
    }

    function testCannotAcceptTwice() public {
        vm.prank(creator);
        hedge.createOffer("SF 1BR rent", LOCKED_PRICE, DEPOSIT, DURATION);

        vm.prank(counterparty);
        hedge.acceptOffer(0);

        address other = address(0xC);
        usdc.mint(other, 1000e6);
        vm.prank(other);
        usdc.approve(address(hedge), type(uint256).max);

        vm.prank(other);
        vm.expectRevert("already accepted");
        hedge.acceptOffer(0);
    }
}
