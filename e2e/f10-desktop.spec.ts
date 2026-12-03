import { test, expect, editor, fake, fileText, openNotes, openFile, typeAtEnd, setAutosave, queueDialog, NOTES } from './fixtures';

const TODO = `${NOTES}\\todo.md`;

test.describe('F10 desktop: disk changes, new files, closing', () => {
  test('F10-H1 a file changed by another program reloads when there are no edits', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.evaluate((p) => window.__fake.writeOutside(p, '- [ ] changed outside\n'), TODO);
    await expect(editor(page)).toContainText('changed outside');
    await expect(page.getByRole('status')).toContainText('Reloaded');
  });

  test('F10-E1 changed outside while I have unsaved edits: I choose, nothing is lost silently', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'mine');
    await page.evaluate((p) => window.__fake.writeOutside(p, 'theirs\n'), TODO);
    const dialog = page.getByRole('dialog', { name: '"todo.md" changed on disk' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep my version' }).click();
    await expect.poll(() => fileText(page, TODO)).toContain('mine');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('F10-E2 new untitled file, Ctrl+S asks where to save', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'New file' }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('# Fresh');
    await queueDialog(page, 'C:\\notes\\Fresh.md');
    await page.keyboard.press('Control+s');
    await expect.poll(() => fileText(page, 'C:\\notes\\Fresh.md')).toBe('# Fresh');
    await expect(page.getByRole('button', { name: 'Rename file: Fresh.md' })).toBeVisible();
  });

  test('F10-E3 closing with unsaved text asks first', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'unsaved');
    await page.evaluate(() => window.__fake.requestClose());
    const dialog = page.getByRole('dialog', { name: /Save changes/ });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect((await fake(page)).destroyed).toBe(false);
    await page.evaluate(() => window.__fake.requestClose());
    await page.getByRole('button', { name: "Don't save" }).click();
    await expect.poll(async () => (await fake(page)).destroyed).toBe(true);
  });

  test('F10-E4 closing with everything saved closes at once', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.evaluate(() => window.__fake.requestClose());
    await expect.poll(async () => (await fake(page)).destroyed).toBe(true);
  });
});
