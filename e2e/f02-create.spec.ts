import { test, expect, NOTES, files, item, editor, fake, openNotes } from './fixtures';

const newFile = (page: import('@playwright/test').Page) => files(page).getByRole('button', { name: 'Novo arquivo' }).click();

test.describe('F02 create a file', () => {
  test('F02-H1 new file, name it, it opens', async ({ page }) => {
    await openNotes(page);
    await newFile(page);
    const name = page.getByRole('textbox', { name: 'Novo nome' });
    await expect(name).toBeFocused();
    await name.fill('Ideas');
    await name.press('Enter');
    await expect(item(page, 'Ideas.md')).toHaveAttribute('aria-current', 'page');
    expect(Object.keys((await fake(page)).files)).toContain(`${NOTES}\\Ideas.md`);
    await expect(editor(page)).toBeVisible();
  });

  test('F02-E1 a second new file gets a free name', async ({ page }) => {
    await openNotes(page);
    await newFile(page);
    await page.getByRole('textbox', { name: 'Novo nome' }).press('Enter');
    await newFile(page);
    await page.getByRole('textbox', { name: 'Novo nome' }).press('Enter');
    await expect(item(page, 'Sem título.md')).toBeVisible();
    await expect(item(page, 'Sem título 2.md')).toBeVisible();
  });

  test('F02-E2 created inside the selected folder', async ({ page }) => {
    await openNotes(page);
    await item(page, 'projects').click();
    await newFile(page);
    await page.getByRole('textbox', { name: 'Novo nome' }).press('Enter');
    expect(Object.keys((await fake(page)).files)).toContain(`${NOTES}\\projects\\Sem título.md`);
  });

  test('F02-E3 an empty name keeps the old one', async ({ page }) => {
    await openNotes(page);
    await newFile(page);
    const name = page.getByRole('textbox', { name: 'Novo nome' });
    await name.fill('   ');
    await name.press('Enter');
    await expect(item(page, 'Sem título.md')).toBeVisible();
  });

  test('F02-E4 new folder', async ({ page }) => {
    await openNotes(page);
    await files(page).getByRole('button', { name: 'Nova pasta' }).click();
    const name = page.getByRole('textbox', { name: 'Novo nome' });
    await name.fill('Archive');
    await name.press('Enter');
    await expect(item(page, 'Archive')).toBeVisible();
    expect((await fake(page)).dirs).toContain(`${NOTES}\\Archive`);
  });
});
