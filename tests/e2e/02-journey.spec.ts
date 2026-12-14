import { books } from "../../prisma/content";
import { expect, expectNoHorizontalOverflow, expectTouchTargets, test } from "./fixtures";

const book = books[0]!;
const chapter1 = book.chapters[0]!;
// A different word per attempt, so a CI retry starts from a word that is not saved yet.
const WORDS = [
  { form: "gatto", en: "cat", guide: "GAT-to", sentence: 2 },
  { form: "piccolo", en: "small", guide: "PIC-co-lo", sentence: 2 },
];

test.describe.configure({ mode: "serial" });

test.describe("a learner's first chapter", () => {
  test("read, look words up in English and Arabic, save one, review it and pass the quiz", async ({ page }, info) => {
    const word = WORDS[Math.min(info.retry, WORDS.length - 1)]!;

    await test.step("open chapter 1 from the library", async () => {
      await page.goto("/");
      await page.getByTestId(`book-${book.slug}`).click();
      await page.getByTestId("chapter-1").click();
      await expect(page.getByRole("heading", { level: 1, name: chapter1.title })).toBeVisible();
      await expect(page.getByTestId("reader-text")).toBeVisible();
      // Punctuation stays attached to its word, so a full stop never wraps onto a line alone.
      await expect(page.getByTestId("sentence-4").locator("span.whitespace-nowrap", { hasText: /^Sofia\.$/ })).toHaveCount(1);
      await expect(page.getByTestId("sentence-4").locator("span.whitespace-nowrap", { hasText: /^«Ciao,$/ })).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
      await expectTouchTargets(page);
    });

    await test.step("tap a word: English, cognate, Arabic RTL, grammar and stress guide", async () => {
      await page.getByTestId(`sentence-${word.sentence}`).locator(`button.word-btn[data-form="${word.form}"]`).first().click();
      const sheet = page.getByRole("dialog", { name: "Word details" });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByTestId("word-en")).toContainText(word.en);
      const ar = sheet.getByTestId("word-ar");
      await expect(ar).toHaveAttribute("dir", "rtl");
      await expect(ar).toHaveAttribute("lang", "ar");
      await expect(ar).toHaveText(/[؀-ۿ]/);
      await expect(sheet.getByTestId("word-grammar")).not.toBeEmpty();
      await expect(sheet.getByTestId("pronunciation")).toContainText(word.guide);
      await expectNoHorizontalOverflow(page);
      await expectTouchTargets(page);

      await sheet.getByTestId("save-word").click();
      await expect(sheet.getByTestId("word-saved")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(
        page.getByTestId(`sentence-${word.sentence}`).locator(`button.word-btn[data-form="${word.form}"]`).first(),
      ).toHaveAttribute("data-saved", "true");
    });

    await test.step("tap a sentence: English and Arabic translation", async () => {
      const s = chapter1.sentences[3]!;
      await page.getByTestId("translate-3").click();
      const sheet = page.getByRole("dialog", { name: "Sentence translation" });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByTestId("sentence-en")).toHaveText(s.en);
      await expect(sheet.getByTestId("sentence-ar")).toHaveAttribute("dir", "rtl");
      await expect(sheet.getByTestId("sentence-ar")).toHaveText(s.ar);
      await expectNoHorizontalOverflow(page);
      await sheet.getByRole("button", { name: "Close panel" }).click();
      await expect(sheet).toBeHidden();
    });

    await test.step("the saved word appears in My words with its sentence", async () => {
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Words/ }).click();
      const item = page.getByTestId(`vocab-${word.form}`);
      await expect(item).toBeVisible();
      await expect(item.locator('[lang="ar"]')).toHaveAttribute("dir", "rtl");
      await expectNoHorizontalOverflow(page);
      await expectTouchTargets(page);
    });

    await test.step("review the flashcards until none are due", async () => {
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Review/ }).click();
      await expect(page.getByTestId("flashcards")).toBeVisible();
      await expect(page.getByTestId("card-front")).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expectTouchTargets(page);

      for (let i = 0; i < 10; i++) {
        if (await page.getByTestId("review-done").isVisible()) break;
        await page.getByTestId("reveal").click();
        await expect(page.getByTestId("card-back")).toBeVisible();
        await expect(page.getByTestId("card-en")).not.toBeEmpty();
        await expect(page.getByTestId("card-ar")).toHaveAttribute("dir", "rtl");
        await expectNoHorizontalOverflow(page);
        await page.getByTestId("grade-good").click();
        await expect(page.getByTestId("card-back")).toBeHidden();
      }
      await expect(page.getByTestId("review-done")).toBeVisible();
      await expect(page.getByTestId("review-tally")).toContainText("good");
    });

    await test.step("finish the chapter and pass its quiz", async () => {
      await page.goto("/");
      await page.getByTestId(`book-${book.slug}`).click();
      await page.getByTestId("chapter-1").click();
      await page.getByTestId("finish-chapter").click();
      await expect(page).toHaveURL(/\/quiz$/);

      for (const [i, q] of chapter1.quiz.entries()) {
        await expect(page.getByTestId("quiz-prompt")).toHaveText(q.prompt);
        await page.getByRole("radio", { name: q.answer, exact: true }).click();
        await expectTouchTargets(page);
        const last = i === chapter1.quiz.length - 1;
        await page.getByTestId(last ? "quiz-submit" : "quiz-next").click();
      }
      await expect(page.getByTestId("quiz-results")).toBeVisible();
      const total = chapter1.quiz.length;
      await expect(page.getByTestId("quiz-score")).toHaveText(`${total} / ${total}`);
      await expect(page.getByTestId("next-chapter")).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });

    await test.step("the library shows the progress", async () => {
      await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Library/ }).click();
      await expect(page.getByTestId("stat-chapters")).toHaveText(/[1-9]\d*\/6/);
      await expect(page.getByTestId("stat-saved")).not.toHaveText(/^\D*0$/);
      await expect(page.getByTestId("stat-streak")).toHaveText(/[1-9]/);
    });
  });
});
