# SSH — Save, Spend, Hedge

A personal DeFi savings agent on the [Tempo](https://tempo.xyz) blockchain. Track your wallet, find deals with an AI shopping assistant, and lock in prices with peer-to-peer hedging contracts.

<p align="center">
  <img src="public/homepage.png" alt="SSH homepage" width="500" />
</p>

## Features

### Save (`/save`)
View your Tempo wallet balance, spending limits, and account details. Funds are held as USDC on the Tempo network.

### Spend (`/spend`)
AI-powered shopping assistant that streams responses via SSE. Searches across multiple data sources through MPP tool servers:

| Tool | Source | What it does |
|------|--------|-------------|
| Craigslist | craigslist.mpp.tempo.xyz | Search used goods by location, category, price |
| Flights | stabletravel.mpp.tempo.xyz | Search flights via Amadeus + IATA airport lookup |
| Rentals | rentcast.mpp.tempo.xyz | Rent estimates, listings, and market stats |
| Places | googlemaps.mpp.tempo.xyz | Google Maps place search and directions |
| Sneakers | kicksdb.mpp.tempo.xyz | StockX & GOAT sneaker pricing |

### Hedge (`/hedge`)
Create and claim peer-to-peer price-locking contracts on-chain. The flow:

1. **Create an offer** — lock a price, deposit amount, max interest rate, and duration
2. **Claim an offer** — generate a TEE price proof, then claim at a rate up to the creator's max
3. **Undercut** — claim a matched offer at a lower rate, displacing the previous counterparty
4. **Settle** — after the period, settle based on actual vs. locked price plus an annualized premium

## Architecture

```
Browser (Next.js)           Express Agent (port 3001)         Tempo Blockchain
─────────────────           ────────────────────────         ─────────────────
/save  ──GET────→  /api/wallet  ──tempo CLI──→               wallet balance
/spend ──SSE────→  /api/chat    ──Claude SDK──→  MCP tools   (external APIs)
/hedge ──POST───→  /api/hedge/* ──cast send──→               SimpleHedge contract
```

## Getting Started

### Prerequisites

- Node.js 18+
- [Tempo CLI](https://docs.tempo.xyz) installed at `~/.local/bin/tempo`
- [Foundry](https://book.getfoundry.sh) installed at `~/.foundry/bin/`
- Tempo wallet configured (`tempo wallet login`)

### Run the frontend

```bash
npm install
npm run dev
```

Opens at [http://localhost:3000](http://localhost:3000).

### Run the agent

```bash
cd agent
npm install
npm run dev
```

Starts the Express server at [http://localhost:3001](http://localhost:3001).

### Deploy the contract

See [`contracts/deploy.md`](contracts/deploy.md) for full instructions.

```bash
cd contracts
TOKEN=<usdc-address> PRIVATE_KEY=<key> \
  forge script script/Deploy.s.sol:Deploy \
  --rpc-url https://rpc.testnet.tempo.xyz \
  --broadcast --skip-simulation
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NEXT_PUBLIC_AGENT_URL` | `http://localhost:3001` | Agent server URL |
| `HEDGE_PRIVATE_KEY` | Key from `tempo wallet` | Private key for contract txs |
| `PORT` | `3001` | Agent server port |

## Smart Contract

**SimpleHedge** — deployed on Tempo testnet (chain 42431)

| Field | Value |
|-------|-------|
| Address | `0x2C9B1F7b76EB81DDFbddB9E336AbbF1a033769f7` |
| USDC Token | `0x20c000000000000000000000b9537d11c60e8b50` |
| RPC | `https://rpc.testnet.tempo.xyz` |

Run tests:

```bash
cd contracts
forge test -vv
```

## Tech Stack

- **Frontend**: Next.js 16, React 19, Tailwind CSS 4, TypeScript
- **Backend**: Express 5, Claude Agent SDK, MCP tool servers
- **Contracts**: Solidity 0.8.20, Foundry
- **Blockchain**: Tempo (USDC-native L1)
