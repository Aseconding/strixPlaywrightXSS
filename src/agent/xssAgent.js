import fs from "node:fs/promises";
import path from "node:path";
import { BrowserSession } from "../tools/browser/browserSession.js";
import { OpenAICompatibleClient } from "../llm/openaiCompatibleClient.js";
import { planXssAttack } from "../llm/xssPlanner.js";
import { XssScanner } from "../scanner/xssScanner.js";
import { renderMarkdownReport } from "../reporters/markdownReporter.js";
import { readText } from "../utils/file.js";

export class XssAgent {
  constructor(options) {
    this.options = options;
    this.browserSession = new BrowserSession({
      headed: options.headed,
      browserChannel: options.browserChannel,
      browserExecutablePath: options.browserPath,
    });
    this.aiClient = new OpenAICompatibleClient({
      apiKey: options.apiKey,
      apiBase: options.apiBase,
      model: options.model,
    });
  }

  async run() {
    const skillPath = path.resolve("src/skills/vulnerabilities/xss.md");
    const skillContent = await readText(skillPath);

    await this.browserSession.launch();

    try {
      await this.browserSession.goto(this.options.targetUrl);
      const pageSummary = await this.browserSession.collectPageSummary();
      const plan = await planXssAttack({
        client: this.aiClient,
        skillContent,
        pageSummary,
        forcedParams: this.options.params,
        maxPayloads: this.options.maxPayloads,
        includeHash: this.options.includeHash,
      });

      const scanner = new XssScanner({ browserSession: this.browserSession });
      const findings = await scanner.scan({
        targetUrl: this.options.targetUrl,
        plan,
      });

      const report = renderMarkdownReport({
        targetUrl: this.options.targetUrl,
        pageSummary,
        plan,
        findings,
      });

      await fs.mkdir(path.dirname(this.options.outputPath), { recursive: true });
      await fs.writeFile(this.options.outputPath, report, "utf8");

      return {
        pageSummary,
        plan,
        findings,
        report,
        outputPath: this.options.outputPath,
      };
    } finally {
      await this.browserSession.close();
    }
  }
}
