import { expect, expectNoHorizontalOverflow, expectTouchTargets, test } from "./fixtures";

test.describe("library", () => {
  test("shows the books by level with progress and an empty B1 shelf", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Leggo" })).toBeVisible();
    await expect(page.getByTestId("book-il-gatto-di-sofia")).toBeVisible();
    await expect(page.getByTestId("book-il-viaggio-di-karim")).toBeVisible();
    await expect(page.getByTestId("empty-B1")).toBeVisible();
    await expect(page.getByTestId("stat-saved")).toHaveText(/\d+/);
    await expect(page.getByTestId("stat-chapters")).toHaveText(/\d+\/6/);
    await expect(page.getByTestId("continue-reading")).toBeVisible();

    // Arabic titles are isolated right-to-left runs.
    const arabic = page.locator('[lang="ar"]').first();
    await expect(arabic).toHaveAttribute("dir", "rtl");

    await expectNoHorizontalOverflow(page);
    await expectTouchTargets(page);
  });

  test("opens a book and lists its chapters", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("book-il-gatto-di-sofia").click();
    await expect(page).toHaveURL(/\/books\/il-gatto-di-sofia$/);
    await expect(page.getByTestId("chapter-1")).toBeVisible();
    await expect(page.getByTestId("chapter-3")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectTouchTargets(page);
  });

  test("shows friendly not-found pages", async ({ page, problems }) => {
    const res = await page.goto("/books/no-such-book");
    expect([200, 404]).toContain(res?.status());
    await expect(page.getByText("Pagina non trovata.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to the library" })).toBeVisible();
    // The missing document's own 404 (and the browser's log line for it) are expected.
    const expected = (p: string) => /no-such-book|404/.test(p);
    problems.splice(0, problems.length, ...problems.filter((p) => !expected(p)));
  });
});
