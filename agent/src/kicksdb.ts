import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;
const BASE = "https://kicksdb.mpp.tempo.xyz";

async function tempoRequest(url: string): Promise<string> {
  const { stdout } = await exec(TEMPO_BIN, ["request", "-X", "GET", url], {
    timeout: 30000,
  });
  return stdout;
}

const searchSneakersTool = tool(
  "search_sneakers",
  `Search sneaker and streetwear prices across StockX and GOAT. Returns product names, prices, and market data. Costs ~$0.0005 per search.`,
  {
    query: z.string().describe("Search query (e.g. 'Jordan 1 Retro High', 'Yeezy 350', 'Nike Dunk Low')"),
    source: z.enum(["stockx", "goat"]).default("stockx").describe("Marketplace to search"),
  },
  async (args) => {
    try {
      const url = `${BASE}/v3/${args.source}/products?query=${encodeURIComponent(args.query)}`;
      const raw = await tempoRequest(url);
      const data = JSON.parse(raw);
      const products = (data.data || data.products || data || []).slice(0, 8);

      const summary = products.map((p: any) => ({
        name: p.name || p.title,
        sku: p.sku || p.styleId,
        brand: p.brand,
        retailPrice: p.retailPrice,
        lastSale: p.lastSale || p.lastSalePrice,
        lowestAsk: p.lowestAsk,
        highestBid: p.highestBid,
        image: p.image || p.thumbnail || p.media?.imageUrl,
      }));

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ results: summary }, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  }
);

export const kicksdbServer = createSdkMcpServer({
  name: "kicksdb",
  tools: [searchSneakersTool],
});
