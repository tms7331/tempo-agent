import express from "express";
import cors from "cors";
import { execFile } from "child_process";
import { promisify } from "util";
import { query } from "@anthropic-ai/claude-agent-sdk";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;
import { craigslistServer } from "./craigslist.js";
import { walletServer } from "./wallet.js";
import { flightsServer } from "./flights.js";
import { rentcastServer } from "./rentcast.js";
import { kicksdbServer } from "./kicksdb.js";
import { googlemapsServer } from "./googlemaps.js";
import { hedgeRouter } from "./hedge.js";

const app = express();
app.use(cors());
app.use(express.json());

// Session store: maps sessionId -> last Claude session ID for resumption
const sessions = new Map<string, string>();

const systemPrompts: Record<string, string> = {
  save: `You are a personal savings advisor on the Tempo blockchain. Help users:
- Understand their spending patterns
- Recommend how much to save each month
- Check their Tempo wallet balance using the check_wallet_balance tool
When users tell you about their expenses, analyze them and suggest a savings plan. Savings are held as USDC in their Tempo wallet.
Keep responses concise and actionable.`,

  spend: `You are a smart shopping assistant. Help users find the best deals using these tools:
- search_craigslist: Search Craigslist for used items, apartments, cars, etc.
- search_flights: Search for flights between airports (uses IATA codes like SFO, JFK, LAX). Costs ~$0.05 per search.
- lookup_airport: Look up IATA codes when user gives city names instead of airport codes. Costs ~$0.005.
- rent_estimate: Get rental price estimates for a specific address. Costs ~$0.03.
- search_rental_listings: Search active rental listings by city/state or zip. Costs ~$0.03.
- rental_market_stats: Get rental market statistics for a zip code. Costs ~$0.03.
- search_sneakers: Search sneaker/streetwear prices on StockX and GOAT. Costs ~$0.0005.
- search_places: Search Google Maps for stores, restaurants, services nearby. Costs ~$0.032.
- get_directions: Get directions between two locations. Costs ~$0.005.
When a user wants to find something, use the appropriate tool. For flights, if the user gives city names, look up the IATA codes first. For rentals, use rent_estimate for specific addresses or search_rental_listings for browsing. For sneakers/streetwear, search across StockX and GOAT for market prices. For finding local stores or services, use search_places.
Summarize results clearly with prices. Provide your opinion on whether prices are good deals.
Keep responses concise.`,

  hedge: `You are a DeFi hedging advisor on the Tempo blockchain. Help users understand hedging concepts and create simple peer-to-peer hedge contracts. Explain how users can lock in prices for things like rent or housing costs. For now, walk users through the concept — smart contract deployment is coming soon.
Keep responses concise.`,
};

// SSE endpoint for agent chat
app.post("/api/chat", async (req, res) => {
  const { message, sessionId, context } = req.body as {
    message: string;
    sessionId?: string;
    context?: string;
  };

  if (!message) {
    res.status(400).json({ error: "message is required" });
    return;
  }

  // Set up SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Look up existing Claude session for resumption
  const clientSessionId = sessionId || crypto.randomUUID();
  const resumeId = sessions.get(clientSessionId);

  const systemPrompt =
    systemPrompts[context || "spend"] || systemPrompts.spend;

  try {
    let claudeSessionId: string | undefined;

    for await (const msg of query({
      prompt: message,
      options: {
        systemPrompt,
        mcpServers: {
          craigslist: craigslistServer,
          wallet: walletServer,
          flights: flightsServer,
          rentcast: rentcastServer,
          kicksdb: kicksdbServer,
          googlemaps: googlemapsServer,
        },
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        includePartialMessages: true,
        maxTurns: 10,
        ...(resumeId ? { resume: resumeId } : {}),
      },
    })) {
      // Capture session ID for future resumption
      if (msg.type === "system" && "subtype" in msg && msg.subtype === "init") {
        claudeSessionId = msg.session_id;
        send({ type: "session_id", id: clientSessionId });
      }

      // Stream text deltas
      if (msg.type === "stream_event") {
        const event = msg.event;
        if (
          event.type === "content_block_delta" &&
          "delta" in event &&
          event.delta.type === "text_delta"
        ) {
          send({ type: "text", content: event.delta.text });
        }
      }

      // Tool use progress — let the frontend know the agent is working
      if (msg.type === "assistant" && msg.message?.content) {
        for (const block of msg.message.content) {
          if (block.type === "tool_use") {
            send({
              type: "tool_call",
              tool: block.name,
              input: block.input,
            });
          }
        }
      }

      // Final result
      if (msg.type === "result") {
        if ("result" in msg) {
          send({ type: "done", result: msg.result });
        }
        if ("error" in msg && msg.is_error) {
          send({ type: "error", content: String(msg.error) });
        }
      }
    }

    // Store session mapping for resumption
    if (claudeSessionId) {
      sessions.set(clientSessionId, claudeSessionId);
    }
  } catch (err) {
    send({
      type: "error",
      content: err instanceof Error ? err.message : "Unknown error",
    });
  } finally {
    res.write("data: [DONE]\n\n");
    res.end();
  }
});

// Wallet info endpoint (used by navbar + save page)
app.get("/api/wallet", async (_req, res) => {
  try {
    const { stdout } = await exec(TEMPO_BIN, ["wallet", "-j", "whoami"]);
    res.json(JSON.parse(stdout));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to get wallet info" });
  }
});

// Hedge contract endpoints
app.use("/api/hedge", hedgeRouter);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", sessions: sessions.size });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Agent server running on http://localhost:${PORT}`);
});
