# StrixPlaywright XSS Scanner

This project implements a compact Strix-style framework for automated XSS testing in Node.js.

## Architecture

- `src/skills/vulnerabilities/xss.md`: vulnerability knowledge package
- `src/agent/xssAgent.js`: orchestrates skill loading, AI planning, and scanning
- `src/llm/*`: OpenAI-compatible planner for payload and target selection
- `src/tools/browser/browserSession.js`: Playwright runtime with XSS instrumentation
- `src/scanner/xssScanner.js`: executes payloads against URL params, forms, and hash
- `src/reporters/markdownReporter.js`: emits a markdown report

## Install

```bash
npm install
npx playwright install chromium
```

## Run

```bash
node src/cli.js --target "https://example.com/search?q=test" --param q --include-hash
```

Run the included vulnerable demo app:

```bash
npm run demo:app
node src/cli.js --target "http://127.0.0.1:3007/?q=hello" --param q,note --include-hash
```

Use AI planning by setting:

```bash
$env:OPENAI_API_KEY="your-key"
$env:OPENAI_MODEL="gpt-4.1-mini"
node src/cli.js --target "https://example.com/search?q=test" --param q
```

Optional OpenAI-compatible base URL:

```bash
$env:OPENAI_API_BASE="https://your-provider.example/v1"
```

Reuse a locally installed browser instead of Playwright-managed Chromium:

```bash
node src/cli.js --target "http://127.0.0.1:3007/?q=hello" --browser-channel chrome
```

Or point to a specific executable:

```bash
node src/cli.js --target "http://127.0.0.1:3007/?q=hello" --browser-path "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

## Notes

- If no AI key is configured, the scanner falls back to heuristic payload selection.
- Browser startup now prefers local Chrome or Edge before falling back to Playwright-managed Chromium.
- Current coverage focuses on reflected and DOM-style XSS reachable from a single page flow.
- Form scanning assumes a standard submit flow and text-like inputs.
- Findings are only reported when runtime execution signals are observed.
