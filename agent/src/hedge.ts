import { Router } from "express";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);

const CAST = `${process.env.HOME}/.foundry/bin/cast`;
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;
const RPC = "https://rpc.testnet.tempo.xyz";
const CONTRACT = "0x2C9B1F7b76EB81DDFbddB9E336AbbF1a033769f7";
const TOKEN = "0x20c000000000000000000000b9537d11c60e8b50"; // USDC
const PRIVATE_KEY =
  process.env.HEDGE_PRIVATE_KEY ||
  "0x0e86bac7d7314aae86292f13e63341ef0f6c15ad7d423c3910d895622c53ceec";

async function cast(args: string[]): Promise<string> {
  const { stdout } = await exec(CAST, args, { timeout: 30000 });
  return stdout.trim();
}

export const hedgeRouter = Router();

// Create a new hedge offer
hedgeRouter.post("/create", async (req, res) => {
  const { url, description, lockedPrice, deposit, maxRateBps, duration } = req.body as {
    url: string;
    description: string;
    lockedPrice: number; // dollars, e.g. 2000
    deposit: number; // USDC amount, e.g. 200
    maxRateBps: number; // basis points, e.g. 500 = 5%
    duration: number; // seconds
  };

  if (!url || !description || !lockedPrice || !deposit || !maxRateBps || !duration) {
    res.status(400).json({ error: "Missing required fields" });
    return;
  }

  const priceCents = Math.round(lockedPrice * 100);
  const depositRaw = BigInt(Math.round(deposit * 1e6)).toString();
  const durationSecs = String(duration);

  try {
    // No token approval needed — deposits are fake in auction model

    const createOut = await cast([
      "send", CONTRACT,
      "createOffer(string,string,uint256,uint256,uint256,uint256)",
      url, description, String(priceCents), depositRaw, String(maxRateBps), durationSecs,
      "--rpc-url", RPC,
      "--private-key", PRIVATE_KEY,
      "--json",
    ]);

    const receipt = JSON.parse(createOut);
    res.json({
      success: true,
      txHash: receipt.transactionHash,
      blockNumber: parseInt(receipt.blockNumber, 16),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Transaction failed",
    });
  }
});

// Get all offers
hedgeRouter.get("/offers", async (_req, res) => {
  try {
    const countRaw = await cast([
      "call", CONTRACT, "getOfferCount()(uint256)",
      "--rpc-url", RPC,
    ]);
    const count = parseInt(countRaw);

    const offers = [];
    for (let i = 0; i < count; i++) {
      const raw = await cast([
        "call", CONTRACT,
        "getOffer(uint256)((address,address,string,string,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,bool,bool))",
        String(i),
        "--rpc-url", RPC,
      ]);
      // Parse tuple fields by splitting on commas, handling quoted strings
      const m = raw.match(
        /\(\s*(0x[a-fA-F0-9]+)\s*,\s*(0x[a-fA-F0-9]+)\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(true|false)\s*,\s*(true|false)\s*\)/
      );
      if (m) {
        offers.push({
          id: i,
          creator: m[1],
          counterparty: m[2],
          url: m[3],
          description: m[4],
          lockedPrice: parseInt(m[5]) / 100,
          deposit: parseInt(m[6]) / 1e6,
          counterpartyDeposit: parseInt(m[7]) / 1e6,
          maxRateBps: parseInt(m[8]),
          currentRateBps: parseInt(m[9]),
          matchedAt: parseInt(m[10]),
          expiry: parseInt(m[11]),
          settlementPrice: parseInt(m[12]) / 100,
          matched: m[13] === "true",
          settled: m[14] === "true",
        });
      } else {
        offers.push({ id: i, raw });
      }
    }

    res.json({ count, offers });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to read offers",
    });
  }
});

// Generate a TEE price proof via tempo request
hedgeRouter.post("/generate-price", async (req, res) => {
  const { url } = req.body as { url: string };

  if (!url) {
    res.status(400).json({ error: "Missing url" });
    return;
  }

  try {
    const fullUrl = `http://13.56.20.90:8080/get_proof?url=${encodeURIComponent(url)}`;
    const { stdout } = await exec(TEMPO_BIN, ["request", "-X", "GET", fullUrl], {
      timeout: 30000,
    });
    const data = JSON.parse(stdout);
    res.json(data);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to generate price",
    });
  }
});

// Claim an offer with TEE price proof
hedgeRouter.post("/claim", async (req, res) => {
  const { offerId, rateBps, price, teeAttestation } = req.body as {
    offerId: number;
    rateBps: number;
    price: number;
    teeAttestation: string;
  };

  if (offerId == null || rateBps == null || price == null || !teeAttestation) {
    res.status(400).json({ error: "Missing required fields: offerId, rateBps, price, teeAttestation" });
    return;
  }

  try {
    const attestationBytes = teeAttestation.startsWith("0x") ? teeAttestation : `0x${teeAttestation}`;
    const claimOut = await cast([
      "send", CONTRACT,
      "claimOffer(uint256,uint256,uint256,bytes)",
      String(offerId), String(rateBps), String(price), attestationBytes,
      "--rpc-url", RPC,
      "--private-key", PRIVATE_KEY,
      "--json",
    ]);

    const receipt = JSON.parse(claimOut);
    res.json({
      success: true,
      txHash: receipt.transactionHash,
      blockNumber: parseInt(receipt.blockNumber, 16),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Claim transaction failed",
    });
  }
});
