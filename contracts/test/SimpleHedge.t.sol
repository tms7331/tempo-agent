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
    event OfferSettled(uint256 indexed offerId, uint256 actualPrice, uint256 creatorPayout, uint256 counterpartyPayout, uint256 premiumPaid);

    SimpleHedge public hedge;
    MockUSDC public usdc;

    address creator = address(0xA);
    address counterparty = address(0xB);
    address counterparty2 = address(0xC);
    address counterparty3 = address(0xD);

    uint256 constant DEPOSIT = 200e6; // 200 USDC
    uint256 constant LOCKED_PRICE = 200000; // $2000.00 in cents
    uint256 constant DURATION = 30 days;
    uint256 constant MAX_RATE_BPS = 500; // 5%

    function setUp() public {
        usdc = new MockUSDC();
        hedge = new SimpleHedge(address(usdc));
    }

    // --- Helpers ---

    function _createOffer() internal returns (uint256) {
        vm.prank(creator);
        return hedge.createOffer("https://api.example.com/price", "SF 1BR rent", LOCKED_PRICE, DEPOSIT, MAX_RATE_BPS, DURATION);
    }

    bytes constant FAKE_TEE_ATTESTATION = hex"deadbeefcafebabe";

    function _claimOffer(uint256 offerId, address cp, uint256 rateBps, uint256 price) internal {
        vm.prank(cp);
        hedge.claimOffer(offerId, rateBps, price, FAKE_TEE_ATTESTATION);
    }

    function _claimOffer(uint256 offerId, address cp, uint256 rateBps) internal {
        _claimOffer(offerId, cp, rateBps, LOCKED_PRICE);
    }

    // --- 1. Create offer ---

    function testCreateOffer() public {
        uint256 id = _createOffer();

        assertEq(id, 0);
        assertEq(hedge.getOfferCount(), 1);

        SimpleHedge.Offer memory o = hedge.getOffer(0);
        assertEq(o.creator, creator);
        assertEq(o.counterparty, address(0));
        assertEq(o.lockedPrice, LOCKED_PRICE);
        assertEq(o.deposit, DEPOSIT);
        assertEq(o.maxRateBps, MAX_RATE_BPS);
        assertFalse(o.matched);
        assertFalse(o.settled);
    }

    // --- 2. Claim at valid rate; claim above max rate ---

    function testClaimAtValidRate() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        SimpleHedge.Offer memory o = hedge.getOffer(0);
        assertEq(o.counterparty, counterparty);
        assertEq(o.currentRateBps, 400);
        assertEq(o.counterpartyDeposit, DEPOSIT);
        assertTrue(o.matched);
    }

    function testClaimAboveMaxRateReverts() public {
        uint256 id = _createOffer();

        vm.prank(counterparty);
        vm.expectRevert("rate exceeds max");
        hedge.claimOffer(id, 501, LOCKED_PRICE, FAKE_TEE_ATTESTATION);
    }

    // --- 3. Undercut with lower rate ---

    function testUndercutDisplacesPreviousCounterparty() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        _claimOffer(id, counterparty2, 300);

        SimpleHedge.Offer memory o = hedge.getOffer(0);
        assertEq(o.counterparty, counterparty2);
        assertEq(o.currentRateBps, 300);
    }

    // --- 5. Undercut with same or higher rate reverts ---

    function testUndercutSameRateReverts() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        vm.prank(counterparty2);
        vm.expectRevert("must undercut current rate");
        hedge.claimOffer(id, 400, LOCKED_PRICE, FAKE_TEE_ATTESTATION);
    }

    function testUndercutHigherRateReverts() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        vm.prank(counterparty2);
        vm.expectRevert("must undercut current rate");
        hedge.claimOffer(id, 450, LOCKED_PRICE, FAKE_TEE_ATTESTATION);
    }

    // --- 6. Cannot claim expired or settled offer ---

    function testCannotClaimExpiredOffer() public {
        uint256 id = _createOffer();

        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(counterparty);
        vm.expectRevert("offer expired");
        hedge.claimOffer(id, 400, LOCKED_PRICE, FAKE_TEE_ATTESTATION);
    }

    function testCannotClaimSettledOffer() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        vm.prank(creator);
        hedge.settle(id);

        vm.prank(counterparty2);
        vm.expectRevert("offer already settled");
        hedge.claimOffer(id, 300, LOCKED_PRICE, FAKE_TEE_ATTESTATION);
    }

    // --- 7. Settle price up/down/unchanged ---

    function testSettlePriceUp() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 0, 240000); // $2400 (20% up)

        vm.prank(creator);
        hedge.settle(id);

        SimpleHedge.Offer memory o = hedge.getOffer(id);
        assertTrue(o.settled);
    }

    function testSettlePriceDown() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 0, 180000); // $1800 (10% down)

        vm.prank(counterparty);
        hedge.settle(id);

        assertTrue(hedge.getOffer(id).settled);
    }

    function testSettleNoChange() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 0);

        vm.prank(creator);
        hedge.settle(id);

        assertTrue(hedge.getOffer(id).settled);
    }

    // --- 8. Premium calculation ---

    function testPremiumCalculation() public {
        // 500 bps (5%) on 200 USDC for 1 year = 10 USDC
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 500);

        vm.warp(block.timestamp + 365 days);

        // Settle at same price so only premium matters
        vm.expectEmit(true, false, false, true);
        // premium = 200e6 * 500 * 365 days / (10000 * 365 days) = 10e6
        emit OfferSettled(id, LOCKED_PRICE, 190e6, 210e6, 10e6);

        vm.prank(creator);
        hedge.settle(id);
    }

    function testPremiumPartialYear() public {
        // 500 bps on 200 USDC for half a year = 5 USDC
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 500);

        vm.warp(block.timestamp + 365 days / 2);

        vm.expectEmit(true, false, false, true);
        emit OfferSettled(id, LOCKED_PRICE, 195e6, 205e6, 5e6);

        vm.prank(creator);
        hedge.settle(id);
    }

    // --- 9. Premium capped ---

    function testPremiumCappedWhenCreatorPayoutWouldGoNegative() public {
        // Price drops 90%, creator payout from price = 20e6
        // Premium for 1 year at 500 bps = 10e6, well under 20e6
        // But let's use extreme: 10 years at 500 bps = 100e6 premium, exceeds 20e6
        uint256 id = _createOffer();
        uint256 claimPrice = 20000; // $200 (90% down)
        _claimOffer(id, counterparty, 500, claimPrice);

        vm.warp(block.timestamp + 3650 days); // 10 years

        // Price dropped 90%: creator gets 200e6 - 180e6 = 20e6 from price movement
        // Premium would be 200e6 * 500 * 3650 days / (10000 * 365 days) = 100e6
        // Capped at 20e6 (creator's price payout)

        vm.expectEmit(true, false, false, true);
        emit OfferSettled(id, claimPrice, 0, 400e6, 20e6);

        vm.prank(creator);
        hedge.settle(id);
    }

    // --- 10. Cancel ---

    function testCancelUnmatchedOffer() public {
        uint256 id = _createOffer();

        vm.prank(creator);
        hedge.cancelOffer(id);

        assertTrue(hedge.getOffer(id).settled);
    }

    function testCannotCancelMatchedOffer() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        vm.prank(creator);
        vm.expectRevert("cannot cancel matched offer");
        hedge.cancelOffer(id);
    }

    // --- 11. Multiple sequential undercuts ---

    function testMultipleSequentialUndercuts() public {
        uint256 id = _createOffer();

        _claimOffer(id, counterparty, 400);
        SimpleHedge.Offer memory o = hedge.getOffer(id);
        assertEq(o.counterparty, counterparty);
        assertEq(o.currentRateBps, 400);

        _claimOffer(id, counterparty2, 300);
        o = hedge.getOffer(id);
        assertEq(o.counterparty, counterparty2);
        assertEq(o.currentRateBps, 300);

        _claimOffer(id, counterparty3, 200);
        o = hedge.getOffer(id);
        assertEq(o.counterparty, counterparty3);
        assertEq(o.currentRateBps, 200);
    }

    // --- Extra edge cases ---

    function testSelfUndercut() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        // Same counterparty lowers their own rate
        _claimOffer(id, counterparty, 300);

        SimpleHedge.Offer memory o = hedge.getOffer(id);
        assertEq(o.counterparty, counterparty);
        assertEq(o.currentRateBps, 300);
    }

    function testMatchedAtResetsOnUndercut() public {
        uint256 id = _createOffer();

        _claimOffer(id, counterparty, 400);
        uint256 firstMatchedAt = hedge.getOffer(id).matchedAt;

        vm.warp(block.timestamp + 1 days);

        _claimOffer(id, counterparty2, 300);
        uint256 secondMatchedAt = hedge.getOffer(id).matchedAt;

        assertGt(secondMatchedAt, firstMatchedAt);
    }

    function testCannotSettleTwice() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        vm.prank(creator);
        hedge.settle(id);

        vm.prank(creator);
        vm.expectRevert("already settled");
        hedge.settle(id);
    }

    function testOnlyPartiesCanSettle() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 400);

        address rando = address(0xE);
        vm.prank(rando);
        vm.expectRevert("only parties can settle");
        hedge.settle(id);
    }

    function testClaimAtExactMaxRate() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, MAX_RATE_BPS);

        SimpleHedge.Offer memory o = hedge.getOffer(id);
        assertEq(o.currentRateBps, MAX_RATE_BPS);
        assertTrue(o.matched);
    }

    function testSettleBeforeExpiry() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 0);

        // Don't warp past expiry
        vm.prank(creator);
        hedge.settle(id);

        assertTrue(hedge.getOffer(id).settled);
    }

    function testSettleAfterExpiry() public {
        uint256 id = _createOffer();
        _claimOffer(id, counterparty, 0);

        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(creator);
        hedge.settle(id);

        assertTrue(hedge.getOffer(id).settled);
    }
}
