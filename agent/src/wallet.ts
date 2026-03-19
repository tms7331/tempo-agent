import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod/v4";
import { execFile } from "child_process";
import { promisify } from "util";

const exec = promisify(execFile);
const TEMPO_BIN = `${process.env.HOME}/.local/bin/tempo`;

const balanceTool = tool(
  "check_wallet_balance",
  "Check the user's Tempo wallet balance. Returns wallet address, USDC balance, and spending limit info.",
  {},
  async () => {
    try {
      const { stdout } = await exec(TEMPO_BIN, ["wallet", "-t", "whoami"]);
      return {
        content: [{ type: "text" as const, text: stdout }],
      };
    } catch (err) {
      return {
        content: [
          {
            type: "text" as const,
            text: `Error checking wallet: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
        isError: true,
      };
    }
  }
);

export const walletServer = createSdkMcpServer({
  name: "wallet",
  tools: [balanceTool],
});
