// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

contract SimpleHedge {
    IERC20 public immutable usdc;

    struct Offer {
        address creator;
        address counterparty;
        string url;
        string description;
        uint256 lockedPrice;
        uint256 deposit;
        uint256 counterpartyDeposit;
        uint256 maxRateBps;
        uint256 currentRateBps;
        uint256 matchedAt;
        uint256 expiry;
        uint256 settlementPrice;
        bool matched;
        bool settled;
    }

    Offer[] public offers;

    event OfferCreated(uint256 indexed offerId, address indexed creator, string url, string description, uint256 deposit, uint256 maxRateBps, uint256 lockedPrice);
    event OfferClaimed(uint256 indexed offerId, address indexed counterparty, uint256 rateBps);
    event OfferUndercut(uint256 indexed offerId, address indexed newCounterparty, address indexed previousCounterparty, uint256 newRateBps, uint256 previousRateBps);
    event OfferSettled(uint256 indexed offerId, uint256 actualPrice, uint256 creatorPayout, uint256 counterpartyPayout, uint256 premiumPaid);
    event OfferCancelled(uint256 indexed offerId);

    constructor(address _usdc) {
        usdc = IERC20(_usdc);
    }

    function createOffer(
        string calldata url,
        string calldata description,
        uint256 lockedPrice,
        uint256 deposit,
        uint256 maxRateBps,
        uint256 duration
    ) external returns (uint256 offerId) {
        require(lockedPrice > 0, "lockedPrice must be > 0");
        require(deposit > 0, "deposit must be > 0");

        offerId = offers.length;
        offers.push(Offer({
            creator: msg.sender,
            counterparty: address(0),
            url: url,
            description: description,
            lockedPrice: lockedPrice,
            deposit: deposit,
            counterpartyDeposit: 0,
            maxRateBps: maxRateBps,
            currentRateBps: 0,
            matchedAt: 0,
            expiry: block.timestamp + duration,
            settlementPrice: 0,
            matched: false,
            settled: false
        }));

        emit OfferCreated(offerId, msg.sender, url, description, deposit, maxRateBps, lockedPrice);
    }

    function claimOffer(uint256 offerId, uint256 rateBps, uint256 price, bytes calldata teeAttestation) external {
        Offer storage o = offers[offerId];
        require(o.creator != address(0), "offer does not exist");
        require(!o.settled, "offer already settled");
        require(block.timestamp <= o.expiry, "offer expired");
        require(rateBps <= o.maxRateBps, "rate exceeds max");
        require(price > 0, "price must be > 0");
        require(teeAttestation.length > 0, "tee attestation required");

        // TODO: verify teeAttestation proves the price is valid

        if (o.matched) {
            require(rateBps < o.currentRateBps, "must undercut current rate");
            address previousCounterparty = o.counterparty;
            uint256 previousRateBps = o.currentRateBps;

            o.counterparty = msg.sender;
            o.counterpartyDeposit = o.deposit;
            o.currentRateBps = rateBps;
            o.matchedAt = block.timestamp;
            o.settlementPrice = price;

            emit OfferUndercut(offerId, msg.sender, previousCounterparty, rateBps, previousRateBps);
        } else {
            o.counterparty = msg.sender;
            o.counterpartyDeposit = o.deposit;
            o.currentRateBps = rateBps;
            o.matchedAt = block.timestamp;
            o.settlementPrice = price;
            o.matched = true;

            emit OfferClaimed(offerId, msg.sender, rateBps);
        }
    }

    function settle(uint256 offerId) external {
        Offer storage o = offers[offerId];
        require(o.matched, "offer not matched");
        require(!o.settled, "already settled");
        require(
            msg.sender == o.creator || msg.sender == o.counterparty,
            "only parties can settle"
        );

        o.settled = true;

        uint256 actualPrice = o.settlementPrice;
        uint256 totalPool = o.deposit * 2;
        uint256 creatorPayout;
        uint256 counterpartyPayout;

        // Price movement payouts
        if (actualPrice == o.lockedPrice) {
            creatorPayout = o.deposit;
            counterpartyPayout = o.deposit;
        } else if (actualPrice > o.lockedPrice) {
            uint256 diff = actualPrice - o.lockedPrice;
            uint256 winnings = (o.deposit * diff) / o.lockedPrice;
            creatorPayout = o.deposit + winnings;
            if (creatorPayout > totalPool) {
                creatorPayout = totalPool;
            }
            counterpartyPayout = totalPool - creatorPayout;
        } else {
            uint256 diff = o.lockedPrice - actualPrice;
            uint256 winnings = (o.deposit * diff) / o.lockedPrice;
            counterpartyPayout = o.deposit + winnings;
            if (counterpartyPayout > totalPool) {
                counterpartyPayout = totalPool;
            }
            creatorPayout = totalPool - counterpartyPayout;
        }

        // Premium: annualized rate on deposit for time elapsed since match
        uint256 timeElapsed = block.timestamp - o.matchedAt;
        uint256 premium = (o.deposit * o.currentRateBps * timeElapsed) / (10000 * 365 days);

        // Cap premium so creator payout doesn't go negative
        if (premium > creatorPayout) {
            premium = creatorPayout;
        }

        creatorPayout -= premium;
        counterpartyPayout += premium;

        emit OfferSettled(offerId, actualPrice, creatorPayout, counterpartyPayout, premium);
    }

    function cancelOffer(uint256 offerId) external {
        Offer storage o = offers[offerId];
        require(msg.sender == o.creator, "only creator can cancel");
        require(!o.matched, "cannot cancel matched offer");
        require(!o.settled, "already settled");

        o.settled = true;

        emit OfferCancelled(offerId);
    }

    function getOffer(uint256 offerId) external view returns (Offer memory) {
        return offers[offerId];
    }

    function getOfferCount() external view returns (uint256) {
        return offers.length;
    }
}
