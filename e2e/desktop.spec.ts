import { _electron as electron, expect, test, type Page } from "@playwright/test";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Starts the real desktop app from the built files in dist/ (run `bun run build`
// first). On a machine with no display, run it under `xvfb-run`.

function launch() {
  const temp = mkdtempSync(join(tmpdir(), "orion-"));
  const dataRoot = join(temp, "Orion Worship");
  return {
    temp,
    dataRoot,
    start: () =>
      electron.launch({
        args: [".", "--no-sandbox", `--user-data-dir=${join(temp, "profile")}`],
        env: { ...process.env, ORION_DATA_DIR: dataRoot },
      }),
  };
}

async function addSong(page: Page, title: string) {
  await page
    .getByRole("button", { name: /library/i })
    .first()
    .click();
  await page
    .getByRole("button", { name: /new song/i })
    .first()
    .click();
  await page.fill("#song-title", title);
  await page.fill("#song-author", "Me");
  await page.fill("#song-lyrics", "Verse 1:\nHello from the desktop");
  await page.getByRole("button", { name: /create song/i }).click();
  await closeDialogs(page);
}

async function closeDialogs(page: Page) {
  const dialogs = page.locator("[role=dialog]");
  for (let i = 0; i < 3 && (await dialogs.count()) > 0; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await expect(dialogs).toHaveCount(0);
}

async function libraryHas(page: Page, title: string) {
  await page
    .getByRole("button", { name: /library/i })
    .first()
    .click();
  await page.getByPlaceholder(/search by title/i).fill(title);
  await page.waitForTimeout(400);
  const found = (await page.locator("[role=dialog]").innerText()).includes(title);
  await closeDialogs(page);
  return found;
}

test("desktop app opens the workspace and the output window", async () => {
  const app = await launch().start();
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

test.setTimeout(90000);
test("data is saved as files, survives a restart, and can be backed up and restored", async () => {
  const { dataRoot, temp, start } = launch();
  const songsFile = join(dataRoot, "data", "user-songs.json");

  // 1. A new song becomes a real file.
  let app = await start();
  let page = await app.firstWindow();
  await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
    timeout: 20000,
  });
  await addSong(page, "First Song");
  await expect
    .poll(() => existsSync(songsFile) && readFileSync(songsFile, "utf8"))
    .toContain("First Song");

  // 2. Back up (the save dialog is answered for the test).
  const backupFile = join(temp, "backup.json");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, backupFile);
  await page.getByRole("button", { name: "Data", exact: true }).click();
  await page.getByRole("button", { name: /back up/i }).click();
  await expect.poll(() => existsSync(backupFile)).toBe(true);
  const backup = JSON.parse(readFileSync(backupFile, "utf8"));
  expect(backup.format).toBe("orion-worship-backup");
  expect(Object.keys(backup.files)).toContain("user-songs");
  await closeDialogs(page);

  // 3. Add another song, then close and reopen: both are still there.
  await addSong(page, "Second Song");
  await expect.poll(() => readFileSync(songsFile, "utf8")).toContain("Second Song");
  await app.close();
  app = await start();
  page = await app.firstWindow();
  await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
    timeout: 20000,
  });
  expect(await libraryHas(page, "Second Song")).toBe(true);

  // 4. Restore the backup: the second song goes away, and a safety copy is kept.
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  }, backupFile);
  await page.getByRole("button", { name: "Data", exact: true }).click();
  await page.getByRole("button", { name: /restore/i }).click();
  await expect.poll(() => readFileSync(songsFile, "utf8")).not.toContain("Second Song");
  expect(readFileSync(songsFile, "utf8")).toContain("First Song");
  const safety = readdirSync(join(dataRoot, "backups")).filter((d) =>
    d.startsWith("before-restore-"),
  );
  expect(safety).toHaveLength(1);
  expect(readFileSync(join(dataRoot, "backups", safety[0]!, "user-songs.json"), "utf8")).toContain(
    "Second Song",
  );

  // The window reloaded from the restored files.
  page = await app.firstWindow();
  await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
    timeout: 20000,
  });
  expect(await libraryHas(page, "First Song")).toBe(true);
  expect(await libraryHas(page, "Second Song")).toBe(false);
  await app.close();
});
