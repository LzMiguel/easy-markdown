// Drives the whole App in jsdom on top of the fake backend, by the same roles and Portuguese labels a user sees.
import { expect } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import App from '../App';

export { NOTES, installFakeTauri, type Fake } from './fakeTauri';

export const editor = () => screen.getByRole('textbox', { name: 'Código Markdown' });
export const view = () => EditorView.findFromDOM(editor())!;
export const editorText = () => view().state.doc.toString();
export const files = () => screen.getByRole('complementary', { name: 'Arquivos' });
export const tree = () => screen.getByRole('tree', { name: 'Arquivos' });
export const item = (name: string) => within(tree()).getByRole('treeitem', { name });
export const queryItem = (name: string) => within(tree()).queryByRole('treeitem', { name });
export const isCurrent = (name: string) => item(name).getAttribute('aria-current') === 'page';
export const preview = () => screen.getByRole('document', { name: 'Pré-visualização' });
export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const saveState = () => document.querySelector('.save-state')?.textContent;
export const appClass = (c: string) => document.querySelector('.app')!.classList.contains(c);
export const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

/** A shortcut the app handles on the window, e.g. ctrl('s'). */
export const ctrl = (key: string) => fireEvent.keyDown(window, { key, ctrlKey: true });

/** Start screen → reopen the C:\notes folder from Recent. */
export async function openNotes() {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /^notes/ }));
  await screen.findByRole('tree', { name: 'Arquivos' });
}

/** Open a file from the tree and wait until the editor shows it. */
export async function openFile(name: string) {
  fireEvent.click(item(name));
  await waitFor(() => expect(isCurrent(name)).toBe(true));
}

/** Type at the end of the document, as one edit. */
export function typeAtEnd(text: string) {
  const v = view();
  const end = v.state.doc.length;
  act(() => v.dispatch({ changes: { from: end, insert: text }, selection: { anchor: end + text.length }, userEvent: 'input.type' }));
}

export function select(anchor: number, head: number) {
  const v = view();
  act(() => v.dispatch({ selection: { anchor, head } }));
}

/** A key on the editor itself (CodeMirror keymaps), e.g. editorKey('b', { ctrlKey: true }). */
export const editorKey = (key: string, mods: { ctrlKey?: boolean; shiftKey?: boolean }) =>
  fireEvent.keyDown(editor(), { key, keyCode: key.toUpperCase().charCodeAt(0), ...mods });

export function setAutosave(on: boolean) {
  fireEvent.click(button('Menu'));
  const row = button(/^Salvamento automático/);
  if (row.textContent?.includes(on ? 'Desligado' : ': Ligado')) fireEvent.click(row);
  fireEvent.click(button('Fechar menu'));
}

/** Type a name in the tree's rename box and press Enter. */
export async function nameIt(name?: string) {
  const input = await screen.findByRole('textbox', { name: 'Novo nome' });
  if (name !== undefined) fireEvent.change(input, { target: { value: name } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

export const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name });
export const inDialog = async (name: string | RegExp, choice: string) =>
  fireEvent.click(within(await dialog(name)).getByRole('button', { name: choice }));
