import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const DEFAULT_SETTLE_MS = 1200;
const TEXT_FIELD_SELECTOR = 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([disabled]), textarea, [contenteditable="true"]';

export class BrowserSession {
  constructor({
    headed = false,
    settleMs = DEFAULT_SETTLE_MS,
    browserChannel = "",
    browserExecutablePath = "",
  } = {}) {
    this.headed = headed;
    this.settleMs = settleMs;
    this.browserChannel = browserChannel;
    this.browserExecutablePath = browserExecutablePath;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.consoleMessages = [];
    this.dialogMessages = [];
  }

  async launch() {
    this.browser = await this.#launchBrowser();
    this.context = await this.browser.newContext({ ignoreHTTPSErrors: true });
    this.context.on("page", (page) => {
      this.#attachPage(page);
    });
    await this.context.addInitScript(() => {
      if (window.__strixXssInstrumented) {
        return;
      }

      window.__strixXssInstrumented = true;
      window.__strixXssSignals = [];
      window.__strixRecordXss = (details) => {
        window.__strixXssSignals.push({
          time: Date.now(),
          ...details,
        });
      };

      const wrapDialog = (name) => {
        const original = window[name];
        window[name] = (...args) => {
          window.__strixRecordXss({ type: "dialog", dialog: name, args: args.map(String) });
          return typeof original === "function" ? original.apply(window, args) : undefined;
        };
      };

      wrapDialog("alert");
      wrapDialog("confirm");
      wrapDialog("prompt");
    });

    this.page = await this.context.newPage();
    this.#attachPage(this.page);
  }

  async #launchBrowser() {
    const attempted = [];
    const launchOptions = {
      headless: !this.headed,
    };

    const preferredStrategies = [];
    if (this.browserExecutablePath) {
      preferredStrategies.push({
        label: `configured executable path: ${this.browserExecutablePath}`,
        options: { executablePath: this.browserExecutablePath },
      });
    }

    if (this.browserChannel) {
      preferredStrategies.push({
        label: `configured browser channel: ${this.browserChannel}`,
        options: { channel: this.browserChannel },
      });
    }

    const autoDetectedExecutablePath = await detectInstalledChromiumBrowser();
    if (autoDetectedExecutablePath && autoDetectedExecutablePath !== this.browserExecutablePath) {
      preferredStrategies.push({
        label: `auto-detected local browser: ${autoDetectedExecutablePath}`,
        options: { executablePath: autoDetectedExecutablePath },
      });
    }

    for (const channel of ["chrome", "msedge"]) {
      if (channel !== this.browserChannel) {
        preferredStrategies.push({
          label: `installed browser channel: ${channel}`,
          options: { channel },
        });
      }
    }

    preferredStrategies.push({
      label: "Playwright managed Chromium",
      options: {},
    });

    for (const strategy of preferredStrategies) {
      try {
        return await chromium.launch({
          ...launchOptions,
          ...strategy.options,
        });
      } catch (error) {
        attempted.push(`${strategy.label} -> ${error.message}`);
      }
    }

    throw new Error(
      `Unable to launch a browser. Tried:\n${attempted.join("\n")}\n` +
      "Tip: install Chrome/Edge locally or pass --browser-path / --browser-channel.",
    );
  }

  #attachPage(page) {
    if (page.__strixListenersAttached) {
      return;
    }

    page.__strixListenersAttached = true;
    page.on("console", (message) => {
      this.consoleMessages.push({
        type: message.type(),
        text: message.text(),
      });
    });

    page.on("dialog", async (dialog) => {
      this.dialogMessages.push({
        type: dialog.type(),
        message: dialog.message(),
      });
      await dialog.dismiss().catch(() => {});
    });
  }

  async goto(url) {
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
    await this.page.waitForTimeout(this.settleMs);
  }

  async collectPageSummary() {
    return this.page.evaluate((textFieldSelector) => {
      const forms = [...document.forms].map((form, formIndex) => {
        const fields = [...form.querySelectorAll(textFieldSelector)].map((field, fieldIndex) => ({
          fieldIndex,
          name: field.getAttribute("name") || "",
          id: field.getAttribute("id") || "",
          type: field.getAttribute("type") || field.tagName.toLowerCase(),
          placeholder: field.getAttribute("placeholder") || "",
          testable: !field.hasAttribute("readonly"),
        }));

        return {
          formIndex,
          action: form.getAttribute("action") || location.href,
          method: (form.getAttribute("method") || "get").toUpperCase(),
          id: form.getAttribute("id") || "",
          name: form.getAttribute("name") || "",
          fields,
        };
      });

      const queryParams = [...new URL(location.href).searchParams.entries()].map(([name, value]) => ({ name, value }));

      return {
        url: location.href,
        title: document.title,
        forms,
        queryParams,
        textFieldCount: document.querySelectorAll(textFieldSelector).length,
        bodyPreview: document.body?.innerText?.slice(0, 600) || "",
      };
    }, TEXT_FIELD_SELECTOR);
  }

  async observeExecution(runAction, marker) {
    const consoleStart = this.consoleMessages.length;
    const dialogStart = this.dialogMessages.length;

    await this.page.evaluate(() => {
      window.__strixXssSignals = [];
    }).catch(() => {});

    await runAction();
    await this.page.waitForTimeout(this.settleMs);

    const runtimeSignals = await this.page.evaluate(() => window.__strixXssSignals || []).catch(() => []);
    const matchedSignals = runtimeSignals.filter((item) => item.marker === marker);
    const consoleMessages = this.consoleMessages.slice(consoleStart);
    const dialogMessages = this.dialogMessages.slice(dialogStart);
    const bodyHtml = await this.page.locator("body").evaluate((body) => body.innerHTML).catch(() => "");

    return {
      triggered: matchedSignals.length > 0,
      matchedSignals,
      consoleMessages,
      dialogMessages,
      reflectedMarker: bodyHtml.includes(marker),
      finalUrl: this.page.url(),
    };
  }

  async testUrlParameter(baseUrl, paramName, payload) {
    const url = new URL(baseUrl);
    url.searchParams.set(paramName, payload.payload);
    return this.observeExecution(async () => {
      await this.goto(url.toString());
    }, payload.marker);
  }

  async testHash(baseUrl, payload) {
    const url = new URL(baseUrl);
    url.hash = payload.payload;
    return this.observeExecution(async () => {
      await this.goto(url.toString());
    }, payload.marker);
  }

  async testFormField(baseUrl, formIndex, fieldIndex, payload) {
    return this.observeExecution(async () => {
      await this.goto(baseUrl);
      const form = this.page.locator("form").nth(formIndex);
      await form.waitFor({ state: "attached", timeout: 4000 });

      const fields = form.locator(TEXT_FIELD_SELECTOR);
      const count = await fields.count();
      for (let index = 0; index < count; index += 1) {
        const field = fields.nth(index);
        const tagName = await field.evaluate((element) => element.tagName.toLowerCase());
        const isTarget = index === fieldIndex;
        const value = isTarget ? payload.payload : "strix-seed";

        if (tagName === "textarea") {
          await field.fill(value);
          continue;
        }

        const contentEditable = await field.evaluate((element) => element.getAttribute("contenteditable") === "true");
        if (contentEditable) {
          await field.click();
          await field.evaluate((element, newValue) => {
            element.textContent = newValue;
          }, value);
          continue;
        }

        await field.fill(value);
      }

      const submitButton = form.locator('button[type="submit"], input[type="submit"]');
      const submitCount = await submitButton.count();
      const maybeNavigation = this.page.waitForLoadState("domcontentloaded", { timeout: 4000 }).catch(() => null);
      if (submitCount > 0) {
        await submitButton.first().click().catch(async () => {
          await form.evaluate((element) => {
            if (typeof element.requestSubmit === "function") {
              element.requestSubmit();
            } else {
              element.submit();
            }
          });
        });
      } else {
        await form.evaluate((element) => {
          if (typeof element.requestSubmit === "function") {
            element.requestSubmit();
          } else {
            element.submit();
          }
        });
      }
      await maybeNavigation;
    }, payload.marker);
  }

  async close() {
    await this.context?.close().catch(() => {});
    await this.browser?.close().catch(() => {});
  }
}

async function detectInstalledChromiumBrowser() {
  const candidates = [
    process.env.STRIX_BROWSER_PATH,
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    buildWindowsPath(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe"),
    buildWindowsPath(process.env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe"),
    buildWindowsPath(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
    buildWindowsPath(process.env.PROGRAMFILES, "Microsoft", "Edge", "Application", "msedge.exe"),
    buildWindowsPath(process.env["PROGRAMFILES(X86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
    buildWindowsPath(process.env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe"),
    buildWindowsPath(process.env.LOCALAPPDATA, "Chromium", "Application", "chrome.exe"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  return "";
}

function buildWindowsPath(basePath, ...segments) {
  if (!basePath) {
    return "";
  }

  return path.join(basePath, ...segments);
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
