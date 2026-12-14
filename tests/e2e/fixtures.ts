import { test as base, expect, type Page } from "@playwright/test";

/**
 * Every test fails if the page logs a console error, throws, or gets a failed
 * or 4xx/5xx response from our own origin. Aborted requests are ignored: the
 * router cancels prefetches when a navigation wins the race.
 */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") problems.push(`console: ${msg.text()}`);
      });
      page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
      page.on("requestfailed", (req) => {
        const reason = req.failure()?.errorText ?? "";
        if (/ABORTED|cancelled|canceled|Load request cancelled/i.test(reason)) return;
        problems.push(`requestfailed: ${req.url()} ${reason}`);
      });
      page.on("response", (res) => {
        if (baseURL && res.url().startsWith(baseURL) && res.status() >= 400) {
          problems.push(`http ${res.status()}: ${res.url()}`);
        }
      });
      await use(problems);
      expect(problems, "console, network and runtime errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** No horizontal scrolling anywhere on the page (or inside an open sheet). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders: string[] = [];
    if (document.documentElement.scrollWidth > vw + 1) offenders.push(`document ${document.documentElement.scrollWidth}>${vw}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      // Content inside an intentional horizontal scroller (the filter chips) may extend past the edge.
      if (el.parentElement?.closest("[data-scroll-x]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        const tag = `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : ""}`;
        offenders.push(`${tag} [${Math.round(r.left)},${Math.round(r.right)}]`);
      }
    }
    return offenders.slice(0, 10);
  });
  expect(overflow, "elements wider than the 390px viewport").toEqual([]);
}

/**
 * Every visible control is at least 44×44 CSS px. Words inside running text
 * are exempt (WCAG 2.5.8 inline exception); each sentence has its own 44px
 * translate button instead.
 */
export async function expectTouchTargets(page: Page) {
  const small = await page.evaluate(() => {
    const out: string[] = [];
    const controls = document.querySelectorAll<HTMLElement>("a[href], button, [role=tab], [role=radio], input, select");
    for (const el of Array.from(controls)) {
      if (el.classList.contains("word-btn") || el.tabIndex < 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) continue; // visually hidden (e.g. skip link)
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) {
        out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    }
    return out;
  });
  expect(small, "touch targets smaller than 44px").toEqual([]);
}
