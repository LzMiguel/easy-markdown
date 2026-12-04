import { test, expect, item, editor, openNotes, openFile, typeAtEnd, setAutosave, fileText, NOTES } from './fixtures';

test.describe('F03 switch to another file', () => {
  test('F03-H1 click a file to open it', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await openFile(page, 'todo.md');
    await expect(editor(page)).toContainText('milk');
  });

  test('F03-E1 a file in a collapsed folder, by keyboard', async ({ page }) => {
    await openNotes(page);
    await item(page, 'projects').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(item(page, 'plan.md')).toHaveAttribute('aria-current', 'page');
    await expect(editor(page)).toContainText('# Plan');
  });

  test('F03-E2 unsaved changes ask before switching (autosave off)', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'pending');
    await item(page, 'Welcome.md').click();
    const dialog = page.getByRole('dialog', { name: /Salvar alterações em "todo.md"/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(item(page, 'todo.md')).toHaveAttribute('aria-current', 'page');
    await expect(editor(page)).toContainText('pending');

    await item(page, 'Welcome.md').click();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(item(page, 'Welcome.md')).toHaveAttribute('aria-current', 'page');
    expect(await fileText(page, `${NOTES}\\todo.md`)).toContain('pending');
  });

  test("F03-E3 Don't save drops the edits", async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'throwaway');
    await item(page, 'Welcome.md').click();
    await page.getByRole('button', { name: 'Não salvar' }).click();
    await expect(item(page, 'Welcome.md')).toHaveAttribute('aria-current', 'page');
    expect(await fileText(page, `${NOTES}\\todo.md`)).not.toContain('throwaway');
  });
});
