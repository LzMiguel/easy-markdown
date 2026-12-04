import { test, expect, NOTES, editor, preview, saveState, fileText, openNotes, openFile, typeAtEnd, setAutosave, expectNoA11yViolations } from './fixtures';

test.describe('F01 write with a live preview', () => {
  test('F01-H1 typing updates the preview and autosaves to disk', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await typeAtEnd(page, '\n## Added heading\n');
    await expect(preview(page).getByRole('heading', { name: 'Added heading' })).toBeVisible();
    await expect.poll(() => fileText(page, `${NOTES}\\Welcome.md`)).toContain('## Added heading');
    await expect(saveState(page)).toHaveText('Salvo');
    await expectNoA11yViolations(page);
  });

  test('F01-E1 accents and emoji are saved as typed', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await typeAtEnd(page, 'Ação rápida 🚀 – “aspas”');
    await expect.poll(() => fileText(page, `${NOTES}\\todo.md`)).toContain('Ação rápida 🚀 – “aspas”');
  });

  test('F01-E2 with autosave off, the dot shows and Ctrl+S saves', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    await setAutosave(page, false);
    await typeAtEnd(page, 'unsaved line');
    await expect(page.getByRole('img', { name: 'Alterações não salvas' })).toBeVisible();
    await expect(saveState(page)).toHaveText('Não salvo');
    await page.waitForTimeout(1500); // longer than the autosave delay
    expect(await fileText(page, `${NOTES}\\todo.md`)).not.toContain('unsaved line');
    await page.keyboard.press('Control+s');
    await expect.poll(() => fileText(page, `${NOTES}\\todo.md`)).toContain('unsaved line');
    await expect(page.getByRole('img', { name: 'Alterações não salvas' })).toHaveCount(0);
  });

  test('F01-E3 a long document stays responsive', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'todo.md');
    const big = Array.from({ length: 3000 }, (_, i) => `Line ${i} with some **bold** words.`).join('\n');
    await editor(page).click();
    await page.keyboard.press('Control+End');
    // a real paste event: keyboard.insertText goes through DOM text input, far slower than a paste
    await editor(page).evaluate((el, text) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, '\n' + big);
    await typeAtEnd(page, '\nTHE END');
    await expect(preview(page).getByText('THE END')).toBeVisible({ timeout: 3000 });
    await expect.poll(() => fileText(page, `${NOTES}\\todo.md`)).toContain('THE END');
  });
});
