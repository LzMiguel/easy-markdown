import { test, expect, item, fake, openNotes, openFile, NOTES } from './fixtures';

test.describe('F04 rename the current file', () => {
  test('F04-H1 rename from the title keeps the extension', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.getByRole('button', { name: 'Rename file: todo.md' }).click();
    const input = page.getByRole('textbox', { name: 'File name' });
    await input.fill('Shopping');
    await input.press('Enter');
    await expect(item(page, 'Shopping.md')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Rename file: Shopping.md' })).toBeFocused();
    const paths = Object.keys((await fake(page)).files);
    expect(paths).toContain(`${NOTES}\\Shopping.md`);
    expect(paths).not.toContain(`${NOTES}\\todo.md`);
  });

  test('F04-E1 Esc cancels', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.getByRole('button', { name: 'Rename file: todo.md' }).click();
    await page.getByRole('textbox', { name: 'File name' }).fill('Nope');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Rename file: todo.md' })).toBeVisible();
    await expect(item(page, 'todo.md')).toBeVisible();
  });

  test('F04-N1 a name that is taken shows an error and changes nothing', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.getByRole('button', { name: 'Rename file: todo.md' }).click();
    const input = page.getByRole('textbox', { name: 'File name' });
    await input.fill('Welcome');
    await input.press('Enter');
    await expect(page.getByRole('alert')).toContainText('already exists');
    await expect(item(page, 'todo.md')).toHaveAttribute('aria-current', 'page');
  });

  test('F04-E2 F2 renames a folder in the tree; the open file inside follows', async ({ page }) => {
    await openNotes(page);
    await item(page, 'projects').click();
    await openFile(page, 'plan.md');
    await item(page, 'projects').focus();
    await page.keyboard.press('F2');
    const input = page.getByRole('textbox', { name: 'New name' });
    await input.fill('work');
    await input.press('Enter');
    await expect(item(page, 'work')).toBeVisible();
    await page.getByRole('textbox', { name: 'Markdown source' }).click();
    await page.keyboard.type('!');
    await expect.poll(async () => (await fake(page)).files[`${NOTES}\\work\\plan.md`]?.content).toContain('!');
  });
});
