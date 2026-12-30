import { defineConfig, devices } from "@playwright/test";

const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const baseURL = externalBaseURL || "http://localhost:3000";
const isCI = !!process.env.CI;
// Port of the second server, the one with maintenance on (see `webServer`).
const MAINTENANCE_PORT = 3100;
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
      // In pixels, not a ratio: a ratio grows with the image and hid #955 (#957).
      maxDiffPixels: 40,
      animations: "disabled",
    },
  },
  use: {
    baseURL,
    trace: isCI ? "retain-on-failure" : "off",
    screenshot: isCI ? "only-on-failure" : "off",
    // The app registers a service worker (#148) that answers navigations, and
    // `page.route` does not see what goes through it. A spec that needs the
    // worker turns it on with `test.use({ serviceWorkers: "allow" })`.
    serviceWorkers: "block",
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
    // They run test after test (`fullyParallel` off, `workers: 1`), once (no
    // desktop/mobile pair: each test sets its own viewport). There is no
    // `dependencies`: Playwright would run the other two projects in full in
    // the shard that takes this one. Isolation comes from the data instead: a
    // test gives the release an old date and its own user an old last opening,
    // so the release is new for that user only and no other test sees a dot.
    {
      name: "novita",
      testMatch: NOVITA_SPECS,
      workers: 1,
      fullyParallel: false,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: externalBaseURL
    ? undefined
    : [
        {
          command: "npm run build && npm run start",
          url: baseURL,
          reuseExistingServer: !isCI,
          timeout: 300_000,
        },
        // Second server with maintenance on (A23 #556 §5, #868): same build,
        // another port, `MAINTENANCE_UNTIL` one hour ahead. Started after the
        // first, so the build is there. Tests reach it at `http://localhost:3100`.
        {
          command: `npm run start -- --port ${MAINTENANCE_PORT}`,
          // Answers 503 on purpose, so ready means «the port is open»
          port: MAINTENANCE_PORT,
          reuseExistingServer: !isCI,
          timeout: 120_000,
          env: {
            MAINTENANCE_UNTIL: new Date(
              Date.now() + 60 * 60 * 1000,
            ).toISOString(),
          },
        },
      ],
});
