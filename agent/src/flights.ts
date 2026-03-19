import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;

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

const searchFlightsTool = tool(
  "search_flights",
  `Search for flight offers via StableTravel (Amadeus). Costs ~$0.05 per search.
Use IATA airport codes (e.g. SFO, JFK, LAX, LHR, NRT).
Returns flight offers with prices, airlines, duration, and stops.`,
  {
    origin: z.string().describe("Origin IATA airport code (e.g. SFO, JFK)"),
    destination: z
      .string()
      .describe("Destination IATA airport code (e.g. LAX, LHR)"),
    date: z.string().describe("Departure date in YYYY-MM-DD format"),
    return_date: z
      .string()
      .optional()
      .describe("Return date in YYYY-MM-DD for round trips"),
    max_results: z
      .number()
      .optional()
      .describe("Max flight offers to return (default 5)"),
  },
  async (args) => {
    const originDestinations: object[] = [
      {
        id: "1",
        originLocationCode: args.origin.toUpperCase(),
        destinationLocationCode: args.destination.toUpperCase(),
        departureDateTimeRange: { date: args.date },
      },
    ];

    if (args.return_date) {
      originDestinations.push({
        id: "2",
        originLocationCode: args.destination.toUpperCase(),
        destinationLocationCode: args.origin.toUpperCase(),
        departureDateTimeRange: { date: args.return_date },
      });
    }

    const body = {
      originDestinations,
      travelers: [{ id: "1", travelerType: "ADULT" }],
      sources: ["GDS"],
      searchCriteria: {
        maxFlightOffers: args.max_results || 5,
      },
    };

    try {
      const raw = await tempoRequest(
        "POST",
        "https://stabletravel.dev/api/flights/search",
        body
      );
      // Parse and summarize to keep token count manageable
      const data = JSON.parse(raw);
      const offers = data.data || [];

      const summary = offers.map((offer: any, i: number) => {
        const price = offer.price;
        const segments = offer.itineraries?.flatMap(
          (it: any) => it.segments || []
        );
        return {
          rank: i + 1,
          price: `${price?.total} ${price?.currency}`,
          segments: segments?.map((seg: any) => ({
            flight: `${seg.carrierCode}${seg.number}`,
            from: seg.departure?.iataCode,
            to: seg.arrival?.iataCode,
            depart: seg.departure?.at,
            arrive: seg.arrival?.at,
            duration: seg.duration,
          })),
          numberOfStops:
            (segments?.length || 1) - (offer.itineraries?.length || 1),
        };
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              { totalOffers: offers.length, offers: summary },
              null,
              2
            ),
          },
        ],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error searching flights: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

const lookupLocationTool = tool(
  "lookup_airport",
  "Look up IATA airport/city codes by name. Use this when the user gives a city name instead of an airport code. Costs ~$0.005.",
  {
    keyword: z
      .string()
      .describe("City or airport name to search (e.g. 'San Francisco', 'Tokyo')"),
  },
  async (args) => {
    try {
      const url = `https://stabletravel.dev/api/reference/locations?keyword=${encodeURIComponent(args.keyword)}&subType=AIRPORT,CITY`;
      const raw = await tempoRequest("GET", url);
      return {
        content: [{ type: "text" as const, text: raw }],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error looking up location: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

export const flightsServer = createSdkMcpServer({
  name: "flights",
  tools: [searchFlightsTool, lookupLocationTool],
});
