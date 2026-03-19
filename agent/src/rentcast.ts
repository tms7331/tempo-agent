import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;
const BASE = "https://rentcast.mpp.paywithlocus.com";

async function tempoRequest(
  method: string,
  url: string,
  body?: object
): Promise<string> {
  const args = ["request", "-X", method];
  if (body) {
    args.push("--json", JSON.stringify(body));
  }
  args.push(url);
  const { stdout } = await exec(TEMPO_BIN, args, { timeout: 30000 });
  return stdout;
}

const rentEstimateTool = tool(
  "rent_estimate",
  `Get a rental price estimate for an address. Returns estimated rent and comparable rentals nearby. Costs ~$0.03 per request.`,
  {
    address: z.string().describe("Full street address (e.g. '123 Main St, San Francisco, CA 94105')"),
    propertyType: z.enum(["Single Family", "Condo", "Townhouse", "Apartment"]).optional().describe("Property type filter"),
    bedrooms: z.number().optional().describe("Number of bedrooms"),
    bathrooms: z.number().optional().describe("Number of bathrooms"),
  },
  async (args) => {
    try {
      const body: Record<string, unknown> = { address: args.address };
      if (args.propertyType) body.propertyType = args.propertyType;
      if (args.bedrooms) body.bedrooms = args.bedrooms;
      if (args.bathrooms) body.bathrooms = args.bathrooms;

      const raw = await tempoRequest("POST", `${BASE}/rentcast/rent-estimate`, body);
      const data = JSON.parse(raw);

      const summary: Record<string, unknown> = {
        rent: data.rent,
        rentRangeLow: data.rentRangeLow,
        rentRangeHigh: data.rentRangeHigh,
      };
      if (data.comparables) {
        summary.comparables = data.comparables.slice(0, 5).map((c: any) => ({
          address: c.formattedAddress || c.addressLine1,
          rent: c.price,
          bedrooms: c.bedrooms,
          bathrooms: c.bathrooms,
          sqft: c.squareFootage,
          distance: c.distance,
        }));
      }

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

const rentalListingsTool = tool(
  "search_rental_listings",
  `Search active rental listings by city/state or zip code. Returns available rentals with prices. Costs ~$0.03 per request.`,
  {
    city: z.string().optional().describe("City name (e.g. 'San Francisco')"),
    state: z.string().optional().describe("State code (e.g. 'CA')"),
    zipCode: z.string().optional().describe("ZIP code (e.g. '94105')"),
    bedrooms: z.number().optional().describe("Filter by bedrooms"),
    maxRent: z.number().optional().describe("Maximum monthly rent"),
  },
  async (args) => {
    try {
      const body: Record<string, unknown> = {};
      if (args.city) body.city = args.city;
      if (args.state) body.state = args.state;
      if (args.zipCode) body.zipCode = args.zipCode;
      if (args.bedrooms) body.bedrooms = args.bedrooms;
      if (args.maxRent) body.maxPrice = args.maxRent;

      const raw = await tempoRequest("POST", `${BASE}/rentcast/rental-listings`, body);
      const listings = JSON.parse(raw);
      const arr = Array.isArray(listings) ? listings : listings.data || [];

      const summary = arr.slice(0, 10).map((l: any) => ({
        address: l.formattedAddress || l.addressLine1,
        rent: l.price,
        bedrooms: l.bedrooms,
        bathrooms: l.bathrooms,
        sqft: l.squareFootage,
        propertyType: l.propertyType,
        daysOnMarket: l.daysOnMarket,
      }));

      return {
        content: [{ type: "text" as const, text: JSON.stringify({ total: arr.length, listings: summary }, null, 2) }],
      };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  }
);

const marketStatsTool = tool(
  "rental_market_stats",
  `Get rental market statistics for a zip code — median rent, trends, vacancy rates. Costs ~$0.03 per request.`,
  {
    zipCode: z.string().describe("ZIP code to get market stats for"),
  },
  async (args) => {
    try {
      const raw = await tempoRequest("POST", `${BASE}/rentcast/markets`, { zipCode: args.zipCode });
      return {
        content: [{ type: "text" as const, text: raw }],
      };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
        isError: true,
      };
    }
  }
);

export const rentcastServer = createSdkMcpServer({
  name: "rentcast",
  tools: [rentEstimateTool, rentalListingsTool, marketStatsTool],
});
