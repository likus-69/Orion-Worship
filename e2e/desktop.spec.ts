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

test.setTimeout(120000);
test("several named services: create, copy, switch, rename, delete, and keep them after a restart", async () => {
  const { dataRoot, start } = launch();
  const indexFile = join(dataRoot, "data", "service-index.json");
  const readIndex = () => JSON.parse(readFileSync(indexFile, "utf8"));

  let app = await start();
  let page = await app.firstWindow();
  page.on("dialog", (dialog) => void dialog.accept());
  const switcher = () => page.getByTitle("Switch service");
  const planItems = () => page.getByRole("list", { name: "Service plan" }).getByRole("listitem");
  const chooseFromMenu = async (name: RegExp | string, role: "menuitem" | "menuitemradio") => {
    // Wait out the previous menu's closing animation, then open it.
    await expect(page.getByRole("menu")).toHaveCount(0);
    await switcher().click();
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByRole(role, { name }).click();
  };
  const nameService = async (name: string) => {
    await page.fill("#service-name", name);
    await page.keyboard.press("Enter");
  };

  await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
    timeout: 20000,
  });
  await expect(switcher()).toContainText("Sunday service");
  await expect.poll(() => planItems().count()).toBeGreaterThan(1);
  const exampleCount = await planItems().count();

  // A new service starts empty; songs added to it stay in it.
  await chooseFromMenu(/new service/i, "menuitem");
  await nameService("Youth night");
  await expect(switcher()).toContainText("Youth night");
  await expect(page.getByText("This service is empty")).toBeVisible();
  await expect(planItems()).toHaveCount(0);

  await page
    .getByRole("button", { name: /library/i })
    .first()
    .click();
  await page
    .getByRole("button", { name: /new song/i })
    .first()
    .click();
  await page.fill("#song-title", "Youth Song");
  await page.fill("#song-author", "Me");
  await page.fill("#song-lyrics", "Verse 1:\nHello youth");
  await page.getByRole("button", { name: /create song/i }).click();
  await page
    .getByRole("button", { name: /add to service/i })
    .first()
    .click();
  await closeDialogs(page);
  await expect(planItems()).toHaveCount(1);

  // The first service is untouched.
  await chooseFromMenu("Sunday service", "menuitemradio");
  await expect(switcher()).toContainText("Sunday service");
  await expect(planItems()).toHaveCount(exampleCount);

  // Copy it, and rename the copy.
  await chooseFromMenu(/copy this service/i, "menuitem");
  await expect(page.locator("#service-name")).toHaveValue("Copy of Sunday service");
  await nameService("Copy of Sunday service");
  await expect(switcher()).toContainText("Copy of Sunday service");
  await expect(planItems()).toHaveCount(exampleCount);
  await chooseFromMenu(/rename/i, "menuitem");
  await nameService("Sunday 4 Jan");
  await expect(switcher()).toContainText("Sunday 4 Jan");

  // Each service is its own file, and the list is saved.
  await expect.poll(() => readIndex().services.length).toBe(3);
  const youth = readIndex().services.find((s: { name: string }) => s.name === "Youth night");
  const youthFile = join(dataRoot, "data", `service-plan-${youth.id}.json`);
  await expect.poll(() => existsSync(youthFile)).toBe(true);
  expect(readFileSync(youthFile, "utf8")).toContain("Youth Song");
  // The copy has its own file too (the example plan itself is only saved once edited).
  const copy = readIndex().services.find((s: { name: string }) => s.name === "Sunday 4 Jan");
  expect(existsSync(join(dataRoot, "data", `service-plan-${copy.id}.json`))).toBe(true);

  // Close and reopen: the same service is active and nothing is lost.
  await app.close();
  app = await start();
  page = await app.firstWindow();
  page.on("dialog", (dialog) => void dialog.accept());
  await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
    timeout: 20000,
  });
  await expect(switcher()).toContainText("Sunday 4 Jan");
  await expect(planItems()).toHaveCount(exampleCount);
  await chooseFromMenu("Youth night", "menuitemradio");
  await expect(planItems()).toHaveCount(1);

  // Deleting removes the service and its file.
  await chooseFromMenu(/delete this service/i, "menuitem");
  await expect(switcher()).not.toContainText("Youth night");
  await expect.poll(() => readIndex().services.length).toBe(2);
  await expect.poll(() => existsSync(youthFile)).toBe(false);
  await expect(planItems()).toHaveCount(exampleCount);
  await app.close();
});
