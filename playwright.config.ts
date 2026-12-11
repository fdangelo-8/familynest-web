import { defineConfig, devices } from "@playwright/test";

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseURL || "http://localhost:3000";
const isCI = !!process.env.CI;
// Specs of the news (B5 #564): every `novita*.spec.ts`, in their own project.
const NOVITA_SPECS = /[\\/]novita[^\\/]*\.spec\.ts$/;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["html", { open: "never" }], ["list"]] : "list",
  snapshotPathTemplate:
    "{testDir}/visual/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}",
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: "disabled",
    },
  },
  use: {
    baseURL,
    trace: isCI ? "retain-on-failure" : "off",
    screenshot: isCI ? "only-on-failure" : "off",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: NOVITA_SPECS,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "mobile",
      testIgnore: NOVITA_SPECS,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
      },
    },
    // Novità (B5 #564, question 7): the tests create releases, which are
    // global, with the administrative key and delete them in a `finally`.
    // Two of them at once would see each other's release, so they run after
    // all the others (`dependencies`), once (no desktop/mobile pair: each
    // test sets its own viewport) and one after the other (`fullyParallel`
    // off; the specs also use `test.describe.configure({ mode: "serial" })`,
    // which keeps the files of the project on one worker).
    {
      name: "novita",
      testMatch: NOVITA_SPECS,
      fullyParallel: false,
      dependencies: ["desktop", "mobile"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : {
        command: "npm run build && npm run start",
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 300_000,
      },
});
