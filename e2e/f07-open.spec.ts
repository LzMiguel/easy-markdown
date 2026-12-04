import { test, expect, item, editor, openNotes, queueDialog, expectNoA11yViolations } from './fixtures';

test.describe('F07 open from disk', () => {
  test('F07-H1 start screen, Open file', async ({ page }) => {
    await page.goto('/');
    await expectNoA11yViolations(page);
    await queueDialog(page, 'C:\\notes\\todo.md');
    await page.getByRole('button', { name: 'Abrir arquivo' }).click();
    await expect(editor(page)).toContainText('milk');
    await expect(page.getByRole('button', { name: 'Renomear arquivo: todo.md' })).toBeVisible();
  });

  test('F07-E1 Ctrl+O, then cancel the dialog', async ({ page }) => {
    await openNotes(page);
    await page.keyboard.press('Control+o');
    await expect(item(page, 'Welcome.md')).toBeVisible();
  });

  test('F07-E2 open folder from the start screen', async ({ page }) => {
    await page.goto('/');
    await queueDialog(page, 'C:\\notes\\projects');
    await page.getByRole('button', { name: 'Abrir pasta' }).click();
    await expect(item(page, 'plan.md')).toBeVisible();
  });

  test('F07-E3 dropped folder opens; other items are reported', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.__fake.emit('paths-dropped', { opened: [{ path: 'C:\\notes', isDir: true }], skipped: 2 }));
    await expect(item(page, 'Welcome.md')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('2 itens ignorados');
  });
});
