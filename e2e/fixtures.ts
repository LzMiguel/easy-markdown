import { test as base, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

type FakeFile = { content: string; mtime: number; lossy?: boolean };
type FakeState = {
  files: Record<string, FakeFile>;
  dirs: string[];
  trash: string[];
  exports: { content: string; format: string; suggestedName: string; sourcePath: string | null; output: string }[];
  destroyed: boolean;
};
declare global {
  interface Window {
    __fake: {
      state: () => FakeState;
      queueDialog: (answer: string) => void;
      writeOutside: (path: string, content: string) => void;
      emit: (event: string, payload: unknown) => void;
      requestClose: () => void;
    };
  }
}

/** Every test: the fake backend is in place, and any console error fails the test. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript({ path: 'e2e/fake-tauri.js' });
    await use(page);
    expect(errors, 'console errors').toEqual([]);
  },
});
export { expect };

export const NOTES = 'C:\\notes';
export const editor = (page: Page) => page.getByRole('textbox', { name: 'Código Markdown' });
export const files = (page: Page) => page.getByRole('complementary', { name: 'Arquivos' });
export const tree = (page: Page) => page.getByRole('tree', { name: 'Arquivos' });
export const item = (page: Page, name: string) => tree(page).getByRole('treeitem', { name, exact: true });
export const preview = (page: Page) => page.getByRole('document', { name: 'Pré-visualização' });
export const saveState = (page: Page) => page.locator('.save-state'); // status text, no role

export const fake = (page: Page) => page.evaluate(() => window.__fake.state());
export const fileText = async (page: Page, path: string) => (await fake(page)).files[path]?.content;
export const queueDialog = (page: Page, answer: string) => page.evaluate((a) => window.__fake.queueDialog(a), answer);

/** Start screen → reopen the C:\notes folder from Recent. */
export async function openNotes(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^notes/ }).click();
  await expect(tree(page)).toBeVisible();
}

/** Open a file from the tree and wait until the editor shows it. */
export async function openFile(page: Page, name: string) {
  await item(page, name).click();
  await expect(item(page, name)).toHaveAttribute('aria-current', 'page');
}

/** Type at the end of the document. */
export async function typeAtEnd(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(text);
}

export async function setAutosave(page: Page, on: boolean) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const row = page.getByRole('button', { name: /^Salvamento automático/ });
  if ((await row.textContent())?.includes(on ? 'Desligado' : ': Ligado')) await row.click();
  await page.getByRole('button', { name: 'Fechar menu' }).click();
}

export async function expectNoA11yViolations(page: Page) {
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
