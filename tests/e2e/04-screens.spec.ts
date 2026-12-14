import { books } from "../../prisma/content";
import { expect, expectNoHorizontalOverflow, test } from "./fixtures";

/**
 * Captures each screen at 390×844 so layouts (and mixed LTR/RTL text) can be
 * checked by eye. CI uploads them as the "iphone-screens" artifact.
 */
const book = books[0]!;

test("capture iPhone screenshots of every screen", async ({ page }, info) => {
  const dir = `test-results/screens/${info.project.name}`;
  // What the phone shows: the top of the screen, plus the bottom when the page scrolls.
  // (Full-page captures misplace the fixed bottom bar, so they are not used.)
  const shot = async (name: string) => {
    await expectNoHorizontalOverflow(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${dir}/${name}.png` });
    const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 8);
    if (scrolls) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${dir}/${name}-end.png` });
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  };

  await page.goto("/");
  await expect(page.getByTestId(`book-${book.slug}`)).toBeVisible();
  await shot("01-library");

  await page.getByTestId(`book-${book.slug}`).click();
  await expect(page.getByTestId("chapter-1")).toBeVisible();
  await shot("02-book");

  await page.getByTestId("chapter-1").click();
  await expect(page.getByTestId("reader-text")).toBeVisible();
  await shot("03-reader");

  await page.getByTestId("sentence-3").locator('button.word-btn[data-form="nero"]').click();
  const wordSheet = page.getByRole("dialog", { name: "Word details" });
  await expect(wordSheet).toBeVisible();
  await page.waitForTimeout(400); // let the sheet animation settle
  await page.screenshot({ path: `${dir}/04-word-sheet.png` });
  const save = wordSheet.getByTestId("save-word");
  if (await save.isVisible()) await save.click();
  await expect(wordSheet.getByTestId("word-saved")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByTestId("translate-4").click();
  await expect(page.getByRole("dialog", { name: "Sentence translation" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/05-sentence-sheet.png` });
  await page.keyboard.press("Escape");

  await page.goto("/vocab");
  await expect(page.getByTestId("vocab-list")).toBeVisible();
  await shot("06-words");

  await page.goto("/review");
  await expect(page.getByTestId("flashcards").or(page.getByTestId("review-done"))).toBeVisible();
  await shot("07-review-front");
  if (await page.getByTestId("reveal").isVisible()) {
    await page.getByTestId("reveal").click();
    await expect(page.getByTestId("card-back")).toBeVisible();
    await shot("08-review-back");
  }

  await page.goto("/");
  await page.getByTestId(`book-${book.slug}`).click();
  await page.getByTestId("chapter-2").click();
  await page.getByTestId("finish-chapter").click();
  await expect(page.getByTestId("quiz-prompt")).toBeVisible();
  await page.getByRole("radio").first().click();
  await shot("09-quiz");
});
