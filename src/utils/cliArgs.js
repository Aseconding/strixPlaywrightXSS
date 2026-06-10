const BOOLEAN_FLAGS = new Set(["headed", "include-hash", "help"]);

export function parseCliArgs(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      continue;
    }

    const key = token.slice(2);
    if (BOOLEAN_FLAGS.has(key)) {
      args[key] = true;
      continue;
    }

    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = "";
      continue;
    }

    args[key] = next;
    index += 1;
  }

  return args;
}

export function printHelp() {
  console.log(`Usage: node src/cli.js --target <url> [options]

Options:
  --target <url>         Target page to scan
  --param <names>        Comma-separated URL parameter names to force test
  --output <file>        Markdown report path, default: reports/xss-report.md
  --api-key <key>        OpenAI-compatible API key
  --api-base <url>       OpenAI-compatible API base URL
  --model <name>         Model name, default: gpt-4.1-mini
  --browser-channel <c>  Prefer installed browser channel, e.g. chrome or msedge
  --browser-path <file>  Use a specific local browser executable
  --max-payloads <n>     Max payloads to try per target class, default: 4
  --headed               Launch browser with UI
  --include-hash         Test location.hash based DOM XSS
  --help                 Show this message

Environment variables:
  OPENAI_API_KEY
  OPENAI_API_BASE
  OPENAI_MODEL
  STRIX_BROWSER_PATH
`);
}
