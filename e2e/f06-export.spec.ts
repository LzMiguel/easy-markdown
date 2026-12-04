import { test, expect, fake, openNotes, openFile, queueDialog, NOTES, expectNoA11yViolations } from './fixtures';

test.describe('F06 export the current file', () => {
  test('F06-H1 export HTML sends the text and the file name to the backend', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await queueDialog(page, 'C:\\out\\Welcome.html');
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    await expectNoA11yViolations(page);
    await page.getByRole('button', { name: /^Página HTML/ }).click();
    await expect(page.getByRole('status')).toContainText('Exportado para C:\\out\\Welcome.html');
    const [e] = (await fake(page)).exports;
    expect(e).toMatchObject({ format: 'html', suggestedName: 'Welcome', sourcePath: `${NOTES}\\Welcome.md` });
    expect(e.content).toContain('# Welcome');
  });

  test('F06-E1 cancelling the save dialog does nothing', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    await page.getByRole('button', { name: /^PDF/ }).click();
    await expect(page.getByRole('button', { name: /^PDF/ })).toBeEnabled();
    expect((await fake(page)).exports).toEqual([]);
    await expect(page.getByRole('status')).toHaveCount(0);
  });

  test('F06-E2 Save as writes a copy and switches to it', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await queueDialog(page, `${NOTES}\\copy.md`);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar como…' }).click();
    await expect.poll(async () => (await fake(page)).files[`${NOTES}\\copy.md`]?.content).toContain('milk');
    await expect(page.getByRole('button', { name: 'Renomear arquivo: copy.md' })).toBeVisible();
  });
});
