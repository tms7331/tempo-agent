import { Router } from "express";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);

const CAST = `${process.env.HOME}/.foundry/bin/cast`;
const RPC = "https://rpc.moderato.tempo.xyz";
const CONTRACT = "0x156Cc617Eac6d9DC3B58B9F58d489e8BF999A350";
const TOKEN = "0x20c0000000000000000000000000000000000000"; // pathUSD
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
  const { description, lockedPrice, deposit, duration } = req.body as {
    description: string;
    lockedPrice: number; // dollars, e.g. 2000
    deposit: number; // USDC amount, e.g. 200
    duration: number; // seconds
  };

  if (!description || !lockedPrice || !deposit || !duration) {
    res.status(400).json({ error: "Missing required fields" });
    return;
  }

  const priceCents = Math.round(lockedPrice * 100);
  const depositRaw = BigInt(Math.round(deposit * 1e6)).toString();
  const durationSecs = String(duration);

  try {
    // Step 1: Approve the contract to spend our tokens
    await cast([
      "send", TOKEN,
      "approve(address,uint256)", CONTRACT, depositRaw,
      "--rpc-url", RPC,
      "--private-key", PRIVATE_KEY,
      "--json",
    ]);

    // Step 2: Create the offer
    const createOut = await cast([
      "send", CONTRACT,
      "createOffer(string,uint256,uint256,uint256)",
      description, String(priceCents), depositRaw, durationSecs,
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
        "getOffer(uint256)((address,address,string,uint256,uint256,uint256,bool,bool))",
        String(i),
        "--rpc-url", RPC,
      ]);
      // Output format: (0x..., 0x..., "description", 200000 [2e5], 10000000 [1e7], 17765..., false, false)
      const m = raw.match(
        /\(\s*(0x[a-fA-F0-9]+)\s*,\s*(0x[a-fA-F0-9]+)\s*,\s*"([^"]*)"\s*,\s*(\d+).*?,\s*(\d+).*?,\s*(\d+).*?,\s*(true|false)\s*,\s*(true|false)\s*\)/
      );
      if (m) {
        offers.push({
          id: i,
          creator: m[1],
          counterparty: m[2],
          description: m[3],
          lockedPrice: parseInt(m[4]) / 100,
          deposit: parseInt(m[5]) / 1e6,
          expiry: parseInt(m[6]),
          accepted: m[7] === "true",
          settled: m[8] === "true",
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
