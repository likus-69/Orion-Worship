import { _electron as electron, expect, test } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Starts the real desktop app from the built files in dist/ (run `bun run build`
// first). On a machine with no display, run it under `xvfb-run`.
test("desktop app opens the workspace and the output window", async () => {
  const app = await electron.launch({
    args: [".", "--no-sandbox", `--user-data-dir=${mkdtempSync(join(tmpdir(), "orion-"))}`],
  });
  try {
    const workspace = await app.firstWindow();
    await expect(workspace.getByRole("button", { name: "Present", exact: true })).toBeVisible({
      timeout: 20000,
    });
    expect(workspace.url()).toBe("orion://app/");

    await workspace.getByRole("button", { name: /present window/i }).click();
    await expect.poll(() => app.windows().length).toBe(2);
    expect(app.windows().some((window) => window.url() === "orion://app/present")).toBe(true);
  } finally {
    await app.close();
  }
});
