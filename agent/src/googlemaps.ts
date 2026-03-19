import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;
const BASE = "https://googlemaps.mpp.tempo.xyz";

async function tempoRequest(url: string): Promise<string> {
  const { stdout } = await exec(TEMPO_BIN, ["request", "-X", "GET", url], {
    timeout: 30000,
  });
  return stdout;
}

const searchPlacesTool = tool(
  "search_places",
  `Search for places using Google Maps — stores, restaurants, services, etc. Costs ~$0.032 per search.`,
  {
    query: z.string().describe("Search query (e.g. 'bike shops near Mission District SF', 'grocery stores 94105')"),
  },
  async (args) => {
    try {
      const url = `${BASE}/maps/place/textsearch/json?query=${encodeURIComponent(args.query)}`;
      const raw = await tempoRequest(url);
      const data = JSON.parse(raw);
      const results = (data.results || []).slice(0, 8);

      const summary = results.map((p: any) => ({
        name: p.name,
        address: p.formatted_address,
        rating: p.rating,
        totalRatings: p.user_ratings_total,
        priceLevel: p.price_level,
        open: p.opening_hours?.open_now,
        types: p.types?.slice(0, 3),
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

const getDirectionsTool = tool(
  "get_directions",
  `Get directions between two locations via Google Maps. Returns route distance, duration, and steps. Costs ~$0.005 per request.`,
  {
    origin: z.string().describe("Starting location (address or place name)"),
    destination: z.string().describe("Destination (address or place name)"),
    mode: z.enum(["driving", "walking", "bicycling", "transit"]).default("driving").describe("Travel mode"),
  },
  async (args) => {
    try {
      const params = new URLSearchParams({
        origin: args.origin,
        destination: args.destination,
        mode: args.mode,
      });
      const url = `${BASE}/maps/directions/json?${params}`;
      const raw = await tempoRequest(url);
      const data = JSON.parse(raw);
      const route = data.routes?.[0];

      if (!route) {
        return { content: [{ type: "text" as const, text: "No route found." }] };
      }

      const leg = route.legs?.[0];
      const summary = {
        distance: leg?.distance?.text,
        duration: leg?.duration?.text,
        startAddress: leg?.start_address,
        endAddress: leg?.end_address,
        steps: leg?.steps?.map((s: any) => ({
          instruction: s.html_instructions?.replace(/<[^>]*>/g, ""),
          distance: s.distance?.text,
          duration: s.duration?.text,
        })),
      };

      return {
        content: [{ type: "text" as const, text: JSON.stringify(summary, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  }
);

export const googlemapsServer = createSdkMcpServer({
  name: "googlemaps",
  tools: [searchPlacesTool, getDirectionsTool],
});
