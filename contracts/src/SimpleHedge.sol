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
        string description;
        uint256 lockedPrice;   // price in cents (e.g. 200000 = $2000.00)
        uint256 deposit;       // USDC amount (6 decimals)
        uint256 expiry;
        bool accepted;
        bool settled;
    }

    Offer[] public offers;

    event OfferCreated(uint256 indexed offerId, address indexed creator, string description, uint256 lockedPrice, uint256 deposit);
    event OfferAccepted(uint256 indexed offerId, address indexed counterparty);
    event OfferSettled(uint256 indexed offerId, uint256 actualPrice, uint256 creatorPayout, uint256 counterpartyPayout);
    event OfferCancelled(uint256 indexed offerId);

    constructor(address _usdc) {
        usdc = IERC20(_usdc);
    }

    function createOffer(
        string calldata description,
        uint256 lockedPrice,
        uint256 deposit,
        uint256 duration
    ) external returns (uint256 offerId) {
        require(lockedPrice > 0, "lockedPrice must be > 0");
        require(deposit > 0, "deposit must be > 0");

        require(usdc.transferFrom(msg.sender, address(this), deposit), "USDC transfer failed");

        offerId = offers.length;
        offers.push(Offer({
            creator: msg.sender,
            counterparty: address(0),
            description: description,
            lockedPrice: lockedPrice,
            deposit: deposit,
            expiry: block.timestamp + duration,
            accepted: false,
            settled: false
        }));

        emit OfferCreated(offerId, msg.sender, description, lockedPrice, deposit);
    }

    function acceptOffer(uint256 offerId) external {
        Offer storage o = offers[offerId];
        require(o.creator != address(0), "offer does not exist");
        require(!o.accepted, "already accepted");
        require(msg.sender != o.creator, "creator cannot accept own offer");

        require(usdc.transferFrom(msg.sender, address(this), o.deposit), "USDC transfer failed");

        o.counterparty = msg.sender;
        o.accepted = true;

        emit OfferAccepted(offerId, msg.sender);
    }

    function settle(uint256 offerId, uint256 actualPrice) external {
        Offer storage o = offers[offerId];
        require(o.accepted, "offer not accepted");
        require(!o.settled, "already settled");
        require(
            msg.sender == o.creator || msg.sender == o.counterparty,
            "only parties can settle"
        );
        require(actualPrice > 0, "actualPrice must be > 0");

        o.settled = true;

        uint256 totalPool = o.deposit * 2;
        uint256 creatorPayout;
        uint256 counterpartyPayout;

        if (actualPrice == o.lockedPrice) {
            // No price movement — even split
            creatorPayout = o.deposit;
            counterpartyPayout = o.deposit;
        } else if (actualPrice > o.lockedPrice) {
            // Price went UP — creator (hedger) wins
            uint256 diff = actualPrice - o.lockedPrice;
            uint256 winnings = (o.deposit * diff) / o.lockedPrice;
            creatorPayout = o.deposit + winnings;
            if (creatorPayout > totalPool) {
                creatorPayout = totalPool;
            }
            counterpartyPayout = totalPool - creatorPayout;
        } else {
            // Price went DOWN — counterparty wins
            uint256 diff = o.lockedPrice - actualPrice;
            uint256 winnings = (o.deposit * diff) / o.lockedPrice;
            counterpartyPayout = o.deposit + winnings;
            if (counterpartyPayout > totalPool) {
                counterpartyPayout = totalPool;
            }
            creatorPayout = totalPool - counterpartyPayout;
        }

        if (creatorPayout > 0) {
            require(usdc.transfer(o.creator, creatorPayout), "creator transfer failed");
        }
        if (counterpartyPayout > 0) {
            require(usdc.transfer(o.counterparty, counterpartyPayout), "counterparty transfer failed");
        }

        emit OfferSettled(offerId, actualPrice, creatorPayout, counterpartyPayout);
    }

    function cancelOffer(uint256 offerId) external {
        Offer storage o = offers[offerId];
        require(msg.sender == o.creator, "only creator can cancel");
        require(!o.accepted, "cannot cancel accepted offer");
        require(!o.settled, "already settled");

        o.settled = true; // prevent re-entry

        require(usdc.transfer(o.creator, o.deposit), "refund transfer failed");

        emit OfferCancelled(offerId);
    }

    function getOffer(uint256 offerId) external view returns (Offer memory) {
        return offers[offerId];
    }

    function getOfferCount() external view returns (uint256) {
        return offers.length;
    }
}
