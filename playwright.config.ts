import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

process.env.MEDFOLIO_BROWSER_PASSWORD ??= randomBytes(32).toString("hex");
const usePipe = process.env.MEDFOLIO_BROWSER_PIPE === "true";
const baseURL=usePipe ? "http://medfolio.test" : "http://127.0.0.1:3188";

process.env.MEDFOLIO_MAIL_OUTBOX ??= mkdtempSync(join(tmpdir(),"medfolio-test-mail-"));
process.env.MEDFOLIO_APP_URL=baseURL;

export default defineConfig({
  testDir:"./tests/e2e",
  workers:1,
  timeout:60000,
  use:{baseURL,actionTimeout:12000,viewport:{width:1440,height:1000},launchOptions:{executablePath:process.env.MEDFOLIO_CHROME_PATH}},
  webServer:usePipe ? undefined : {
    command:"node --import tsx scripts/browser-server.ts",
    url:baseURL+"/health",
    timeout:90000,
    reuseExistingServer:false,
    env:{MEDFOLIO_BROWSER_PASSWORD:process.env.MEDFOLIO_BROWSER_PASSWORD},
  },
});
