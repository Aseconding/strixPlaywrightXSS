#!/usr/bin/env node
import path from "node:path";
import { parseCliArgs, printHelp } from "./utils/cliArgs.js";
import { XssAgent } from "./agent/xssAgent.js";

function normalizeOptions(rawArgs) {
  const targetUrl = rawArgs.target || "";
  const params = (rawArgs.param || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    targetUrl,
    params,
    apiKey: rawArgs["api-key"] || process.env.OPENAI_API_KEY || "",
    apiBase: rawArgs["api-base"] || process.env.OPENAI_API_BASE || "",
    model: rawArgs.model || process.env.OPENAI_MODEL || "gpt-4.1-mini",
    browserChannel: rawArgs["browser-channel"] || "",
    browserPath: rawArgs["browser-path"] || process.env.STRIX_BROWSER_PATH || "",
    headed: Boolean(rawArgs.headed),
    includeHash: Boolean(rawArgs["include-hash"]),
    maxPayloads: Number.parseInt(rawArgs["max-payloads"] || "4", 10),
    outputPath: path.resolve(rawArgs.output || "reports/xss-report.md"),
  };
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function main() {
  const rawArgs = parseCliArgs(process.argv.slice(2));

  if (rawArgs.help) {
    printHelp();
    return;
  }

  const options = normalizeOptions(rawArgs);
  if (!options.targetUrl) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  if (!isValidHttpUrl(options.targetUrl)) {
    console.error("Target must be a valid http or https URL.");
    process.exitCode = 1;
    return;
  }

  const agent = new XssAgent(options);
  const result = await agent.run();

  console.log(`Target: ${options.targetUrl}`);
  console.log(`Planning mode: ${result.plan.mode}`);
  console.log(`Findings: ${result.findings.length}`);
  console.log(`Report: ${result.outputPath}`);

  if (result.findings.length > 0) {
    process.exitCode = 2;
  }
}

main().catch((error) => {
  console.error(`Scan failed: ${error.message}`);
  process.exitCode = 1;
});
