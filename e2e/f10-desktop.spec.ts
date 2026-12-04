import { test, expect, editor, fake, fileText, openNotes, openFile, typeAtEnd, setAutosave, queueDialog, NOTES } from './fixtures';

const TODO = `${NOTES}\\todo.md`;

test.describe('F10 desktop: disk changes, new files, closing', () => {
  test('F10-H1 a file changed by another program reloads when there are no edits', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.evaluate((p) => window.__fake.writeOutside(p, '- [ ] changed outside\n'), TODO);
    await expect(editor(page)).toContainText('changed outside');
    await expect(page.getByRole('status')).toContainText('recarregado');
  });

  test('F10-E1 changed outside while I have unsaved edits: I choose, nothing is lost silently', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'mine');
    await page.evaluate((p) => window.__fake.writeOutside(p, 'theirs\n'), TODO);
    const dialog = page.getByRole('dialog', { name: '"todo.md" mudou no disco' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Manter minha versão' }).click();
    await expect.poll(() => fileText(page, TODO)).toContain('mine');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('F10-E2 new untitled file, Ctrl+S asks where to save', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Novo arquivo' }).click();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('# Fresh');
    await queueDialog(page, 'C:\\notes\\Fresh.md');
    await page.keyboard.press('Control+s');
    await expect.poll(() => fileText(page, 'C:\\notes\\Fresh.md')).toBe('# Fresh');
    await expect(page.getByRole('button', { name: 'Renomear arquivo: Fresh.md' })).toBeVisible();
  });

  test('F10-E3 closing with unsaved text asks first', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'unsaved');
    await page.evaluate(() => window.__fake.requestClose());
    const dialog = page.getByRole('dialog', { name: /Salvar alterações/ });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    expect((await fake(page)).destroyed).toBe(false);
    await page.evaluate(() => window.__fake.requestClose());
    await page.getByRole('button', { name: 'Não salvar' }).click();
    await expect.poll(async () => (await fake(page)).destroyed).toBe(true);
  });

  test('F10-E4 closing with everything saved closes at once', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.evaluate(() => window.__fake.requestClose());
    await expect.poll(async () => (await fake(page)).destroyed).toBe(true);
  });

  test('F10-E5 a question on screen blocks shortcuts, and saving still works after it', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'mine');
    await page.evaluate((p) => window.__fake.writeOutside(p, 'theirs\n'), TODO);
    const conflict = page.getByRole('dialog', { name: '"todo.md" mudou no disco' });
    await expect(conflict).toBeVisible();
    await page.keyboard.press('Control+n'); // used to replace the question and leave every later save waiting
    await expect(conflict).toBeVisible();
    await conflict.getByRole('button', { name: 'Cancelar' }).click();
    await page.keyboard.press('Control+s');
    await conflict.getByRole('button', { name: 'Manter minha versão' }).click();
    await expect.poll(() => fileText(page, TODO)).toContain('mine');
  });

  test('F10-E6 closing during a question replaces it, and the close still works', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'mine');
    await page.evaluate((p) => window.__fake.writeOutside(p, 'theirs\n'), TODO);
    await expect(page.getByRole('dialog', { name: '"todo.md" mudou no disco' })).toBeVisible();
    await page.evaluate(() => window.__fake.requestClose());
    await page.getByRole('dialog', { name: /Salvar alterações/ }).getByRole('button', { name: 'Não salvar' }).click();
    await expect.poll(async () => (await fake(page)).destroyed).toBe(true);
  });

  test('F10-E7 a file that is not UTF-8 is never autosaved, only on Ctrl+S', async ({ page }) => {
    await openNotes(page);
    await page.evaluate((p) => { window.__fake.state().files[p].lossy = true; }, TODO);
    await openFile(page, 'todo.md');
    await expect(page.getByRole('alert')).toContainText('não está em UTF-8');
    await typeAtEnd(page, 'acentuação');
    await page.waitForTimeout(1500); // longer than the autosave delay
    expect(await fileText(page, TODO)).toBe('- [ ] milk\n- [x] bread\n');
    await page.keyboard.press('Control+s');
    await expect.poll(() => fileText(page, TODO)).toContain('acentuação');
  });
});
