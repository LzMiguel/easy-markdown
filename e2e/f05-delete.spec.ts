import { test, expect, item, fake, openNotes, openFile, editor, NOTES, expectNoA11yViolations } from './fixtures';

test.describe('F05 delete to the Recycle Bin', () => {
  test('F05-H1 select, Delete, confirm', async ({ page }) => {
    await openNotes(page);
    await item(page, 'todo.md').click();
    await item(page, 'todo.md').press('Delete');
    const dialog = page.getByRole('dialog', { name: 'Mover "todo.md" para a Lixeira?' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused(); // destructive: Cancel first
    await expectNoA11yViolations(page);
    await dialog.getByRole('button', { name: 'Mover para a Lixeira' }).click();
    await expect(item(page, 'todo.md')).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('Lixeira');
    expect((await fake(page)).trash).toEqual([`${NOTES}\\todo.md`]);
  });

  test('F05-E1 deleting the open file clears the editor', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await page.getByRole('button', { name: 'Mover para a Lixeira' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Mover para a Lixeira' }).click();
    await expect(page.getByText('Escolha um arquivo à esquerda ou comece um novo.')).toBeVisible();
    await expect(editor(page)).not.toContainText('milk');
  });

  test('F05-E2 Cancel keeps the file', async ({ page }) => {
    await openNotes(page);
    await item(page, 'todo.md').click();
    await item(page, 'todo.md').press('Delete');
    await page.keyboard.press('Escape');
    await expect(item(page, 'todo.md')).toBeVisible();
    expect((await fake(page)).trash).toEqual([]);
  });
});
