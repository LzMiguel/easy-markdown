import { test, expect, editor, preview, openNotes, openFile } from './fixtures';

// PRD: no typing lag in files of up to 50 000 words.
test.use({ trace: 'off' }); // the trace recorder walks the whole DOM on every action and skews timings

test.describe('F01 large documents', () => {
  test('F01-E4 typing at a human pace in 50 000 words never blocks the page for long', async ({ page }) => {
    test.setTimeout(90_000);
    await openNotes(page);
    await openFile(page, 'todo.md');
    await editor(page).click();
    const para = 'The quick brown fox jumps over the lazy dog while the editor keeps **every** word in sync with the preview pane.';
    const doc = Array.from({ length: 2400 }, (_, i) => (i % 20 === 0 ? `## Section ${i}\n\n` : '') + para).join('\n\n');
    expect(doc.split(/\s+/).length).toBeGreaterThan(50_000);
    await editor(page).evaluate((el, text) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, doc);
    await expect(preview(page).getByRole('heading', { name: 'Section 2380' })).toBeAttached({ timeout: 10_000 });
    await page.waitForTimeout(1000);

    // record every task over 50 ms while typing one key every 250 ms, so the preview re-renders in between
    await page.evaluate(() => {
      const w = window as unknown as { __long: number[] };
      w.__long = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__long.push(Math.round(e.duration)); }).observe({ type: 'longtask' });
    });
    await page.keyboard.press('Control+Home');
    for (let i = 0; i < 12; i++) {
      await page.keyboard.type('x');
      await page.waitForTimeout(250);
    }
    const long = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);
    console.log('long tasks (ms):', long.join(' ') || 'none');
    expect(Math.max(0, ...long)).toBeLessThan(150);
    await expect(preview(page).getByText('xxxxxxxxxxxx- [ ] milk')).toBeVisible(); // the preview is current
  });
});
