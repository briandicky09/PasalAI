import fs from "node:fs";
import { defineConfig } from "@playwright/test";

const SYSTEM_CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

function resolveLocalChromeExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  }
  if (process.env.CI) {
    return undefined;
  }
  return SYSTEM_CHROME_PATHS.find((candidate) => fs.existsSync(candidate));
}

const chromeExecutable = resolveLocalChromeExecutable();
const frontendBaseUrl =
  process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3011";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "./test-results",
  use: {
    baseURL: frontendBaseUrl,
    headless: true,
    screenshot: "off",
    video: "off",
    trace: "retain-on-failure",
    launchOptions: chromeExecutable
      ? {
          executablePath: chromeExecutable,
          args: ["--no-sandbox", "--disable-gpu"],
        }
      : {
          args: ["--no-sandbox", "--disable-gpu"],
        },
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
