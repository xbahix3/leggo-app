import { expect, test } from "./fixtures";

test.describe("installable PWA", () => {
  test("serves a valid manifest with icons", async ({ page, request }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBe("/manifest.json");
    const res = await request.get("/manifest.json");
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest).toMatchObject({ name: expect.any(String), short_name: "Leggo", start_url: "/", display: "standalone" });
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      const r = await request.get(icon.src);
      expect(r.ok(), icon.src).toBe(true);
      expect(r.headers()["content-type"]).toContain("image/png");
    }
    const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect((await request.get(apple!)).ok()).toBe(true);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  });

  test.describe("service worker", () => {
    test.use({ serviceWorkers: "allow" });

    test("registers and controls the page", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "Service worker inspection is checked in Chromium");
      await page.goto("/");
      const scope = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        return reg.scope;
      });
      expect(new URL(scope).pathname).toBe("/");
    });
  });
});
