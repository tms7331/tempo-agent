import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";

interface Listing {
  title: string;
  price: string | null;
  city: string | null;
  region: string;
  imageCount: number;
}

interface SearchResult {
  listings: Listing[];
  searchUrl: string;
  totalFound: number;
}

async function searchCraigslist(params: {
  query: string;
  location: string;
  category?: string;
  min_price?: number;
  max_price?: number;
}): Promise<SearchResult> {
  const { query, location, category = "sss", min_price, max_price } = params;

  const url = new URL(`https://${location}.craigslist.org/search/${category}`);
  url.searchParams.set("query", query);
  if (min_price !== undefined)
    url.searchParams.set("min_price", String(min_price));
  if (max_price !== undefined)
    url.searchParams.set("max_price", String(max_price));

  const searchUrl = url.toString();

  const response = await fetch(searchUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Craigslist returned ${response.status}: ${response.statusText}`
    );
  }

  const html = await response.text();

  const jsonLdRegex =
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  const listings: Listing[] = [];
  let match: RegExpExecArray | null;

  while ((match = jsonLdRegex.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      if (data["@type"] !== "ItemList" || !Array.isArray(data.itemListElement))
        continue;

      for (const item of data.itemListElement) {
        const listing = item.item ?? item;
        listings.push({
          title: listing.name ?? "Untitled",
          price: listing.offers?.price ?? listing.price ?? null,
          city: listing.address?.addressLocality ?? null,
          region: location,
          imageCount: Array.isArray(listing.image)
            ? listing.image.length
            : listing.image
              ? 1
              : 0,
        });
      }
    } catch {
      // skip malformed JSON-LD blocks
    }
  }

  return { listings, searchUrl, totalFound: listings.length };
}

const searchTool = tool(
  "search_craigslist",
  `Search Craigslist listings. Common location codes:
- sfbay (San Francisco Bay Area)
- newyork (New York City)
- losangeles (Los Angeles)
- seattle (Seattle)
- chicago (Chicago)
- boston (Boston)
- denver (Denver)
- austin (Austin)
- portland (Portland, OR)
- sandiego (San Diego)
- washingtondc (Washington DC)
- miami (Miami)`,
  {
    query: z.string().describe("Search keywords"),
    location: z
      .string()
      .describe("Craigslist location code (e.g. sfbay, newyork, losangeles)"),
    category: z
      .enum(["sss", "apa", "cta"])
      .optional()
      .describe(
        "Category: sss = for sale, apa = apartments, cta = cars+trucks"
      ),
    min_price: z.number().optional().describe("Minimum price filter"),
    max_price: z.number().optional().describe("Maximum price filter"),
  },
  async (args) => {
    const result = await searchCraigslist(args);
    return {
      content: [
        { type: "text" as const, text: JSON.stringify(result, null, 2) },
      ],
    };
  }
);

export const craigslistServer = createSdkMcpServer({
  name: "craigslist",
  tools: [searchTool],
});
