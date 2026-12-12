import { expect, test } from "@playwright/test";

// Smoke tests for the routes added in the routing split.
//
// These don't exercise full presentation behaviour (that needs a second
// window and OPFS) — they just verify each route renders without crashing,
// which catches import errors, broken route definitions, and missing
// exports that would otherwise only surface at click time.

test.describe("route smoke tests", () => {
  test("workspace (/) renders the toolbar and Present button", async ({ page }) => {
    await page.goto("/");
    // The toolbar's "Present" button is the primary CTA — if it renders, the
    // workspace shell mounted successfully. Use exact match to distinguish
    // from the "Present window" button next to it.
    await expect(page.getByRole("button", { name: "Present", exact: true })).toBeVisible({
      timeout: 15000,
    });
    // The present-window button should also be present.
    await expect(page.getByRole("button", { name: /present window/i })).toBeVisible();
  });

  test("song library (/library/songs) renders the catalogue", async ({ page }) => {
    await page.goto("/library/songs");
    await expect(page.getByRole("heading", { name: /song library/i })).toBeVisible({
      timeout: 15000,
    });
    // The "New song" button is always present in the header.
    await expect(page.getByRole("button", { name: /new song/i })).toBeVisible();
  });

  test("scripture library (/library/scripture) renders", async ({ page }) => {
    await page.goto("/library/scripture");
    await expect(page.getByRole("heading", { name: /scripture library/i })).toBeVisible({
      timeout: 15000,
    });
  });

  test("present (/present) renders full-screen output", async ({ page }) => {
    await page.goto("/present");
    // The present route either shows a slide (full-screen black div) or the
    // "No slides" fallback. Either way, the page should navigate without a
    // 500 and the body should be non-empty.
    await expect(page.locator("body")).not.toBeEmpty({ timeout: 15000 });
    // The present view fills the viewport with a black background.
    const overlay = page.locator(
      ".fixed.inset-0.bg-black, .grid.min-h-screen.place-items-center.bg-black",
    );
    await expect(overlay).toBeVisible();
  });

  test("service item detail (/services/$id) renders the item", async ({ page }) => {
    // Use a known seed service item id ("amazing-grace" is in serviceItems).
    await page.goto("/services/amazing-grace");
    await expect(page.getByRole("heading", { name: /amazing grace/i })).toBeVisible({
      timeout: 15000,
    });
  });

  test("service item detail shows not-found for an unknown id", async ({ page }) => {
    await page.goto("/services/does-not-exist");
    await expect(page.getByText(/not found/i)).toBeVisible({ timeout: 15000 });
  });
});
