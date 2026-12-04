import { test, expect, editor, item, preview, openNotes, openFile, expectNoA11yViolations } from './fixtures';

test.describe('F09 change the layout', () => {
  test('F09-H1 reader mode hides the editor; the toggle stays reachable', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await page.getByRole('button', { name: 'Modo leitura' }).click();
    await expect(editor(page)).toBeHidden();
    await expect(preview(page).getByRole('heading', { name: 'Welcome' })).toBeVisible();
    await page.getByRole('button', { name: 'Modo leitura' }).click();
    await expect(editor(page)).toBeVisible();
  });

  test('F09-E1 focus mode, Esc leaves', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await page.getByRole('button', { name: 'Modo foco' }).click();
    await expect(page.getByRole('tree')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Modo foco' })).toBeVisible();
  });

  test('F09-E2 the layout is remembered after a reload', async ({ page }) => {
    await openNotes(page);
    await openFile(page, 'Welcome.md');
    await page.getByRole('button', { name: 'Barra de status' }).click();
    await page.reload();
    await page.getByRole('button', { name: /^notes/ }).click();
    await expect(page.getByRole('button', { name: 'Barra de status' })).toHaveAttribute('aria-pressed', 'false');
  });

  // the window's minimum width is 720 px; narrow mode starts at 760 px
  test('F09-E3 narrow window: the start screen is usable, no side preview, files panel closes on open', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 600 });
    await openNotes(page);
    await item(page, 'Welcome.md').click();
    await expect(page.getByRole('tree')).toBeHidden(); // the panel closes as the file opens
    await expect(editor(page)).toBeVisible();
    await expect(preview(page)).toBeHidden();
    await expectNoA11yViolations(page);
  });
});

test('F09-E4 scroll sync: scrolling the editor to a heading brings it to the top of the preview', async ({ page }) => {
  await openNotes(page);
  await openFile(page, 'todo.md');
  const doc = Array.from({ length: 60 }, (_, i) => `## Part ${i}\n\nSome text for part ${i}.\n\n- a\n- b\n- c`).join('\n\n');
  await editor(page).click();
  await page.keyboard.press('Control+A');
  await editor(page).evaluate((el, text) => {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, doc);
  await expect(preview(page).getByRole('heading', { name: 'Part 59' })).toBeAttached();
  // scroll the editor to about two thirds, then put the first heading in view exactly at its top
  const part = await editor(page).evaluate(async (content) => {
    const scroller = content.closest('.cm-scroller')!;
    scroller.scrollTop = scroller.scrollHeight * 0.66;
    await new Promise((r) => setTimeout(r, 100)); // CodeMirror draws the lines now in view
    const top = scroller.getBoundingClientRect().top;
    const line = [...content.querySelectorAll('.cm-line')].find((l) => /^## Part \d+$/.test(l.textContent ?? '') && l.getBoundingClientRect().top >= top)!;
    scroller.scrollTop += line.getBoundingClientRect().top - top;
    return line.textContent!.slice(3);
  });
  const heading = preview(page).getByRole('heading', { name: part, exact: true });
  await expect.poll(async () => {
    const [h, p] = await Promise.all([heading.boundingBox(), preview(page).boundingBox()]);
    return Math.abs((h?.y ?? 9999) - (p?.y ?? 0));
  }).toBeLessThan(60);
});
