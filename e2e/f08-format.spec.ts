import { test, expect, editor, openNotes, openFile } from './fixtures';
import type { Page } from '@playwright/test';

/** Select the first word of a line (1-based) with the keyboard. */
const selectFirstWord = async (page: Page, line: number) => {
  await editor(page).click();
  await page.keyboard.press('Control+Home');
  for (let i = 1; i < line; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Home');
  await page.keyboard.press('Control+Shift+ArrowRight');
};

test.describe('F08 format with the toolbar or a shortcut', () => {
  test('F08-H1 select a word, Bold', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await selectFirstWord(page, 3); // "Some"
    await page.getByRole('button', { name: 'Negrito' }).click();
    await expect(editor(page)).toContainText('**Some** **bold** text.');
  });

  test('F08-E1 no selection inserts a placeholder; Ctrl+B toggles it off again', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await editor(page).click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Control+b');
    await expect(editor(page)).toContainText('**texto em negrito**');
    await page.keyboard.press('Control+b');
    await expect(editor(page)).not.toContainText('**texto em negrito**');
  });

  test('F08-E2 undo and redo from the toolbar', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await editor(page).click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Shift+ArrowLeft'); // "milk"
    await page.keyboard.press('Control+Shift+b');
    await expect(editor(page)).toContainText('**milk**');
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(editor(page)).not.toContainText('**milk**');
    await page.getByRole('button', { name: 'Refazer' }).click();
    await expect(editor(page)).toContainText('**milk**');
  });
});
