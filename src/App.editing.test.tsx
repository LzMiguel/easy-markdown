import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  NOTES, installFakeTauri, type Fake, button, ctrl, editorKey, editorText, inDialog, isCurrent, item,
  openFile, openNotes, preview, saveState, select, setAutosave, typeAtEnd, view, wait,
} from './test/app';

let fake: Fake;
beforeEach(() => { fake = installFakeTauri(); });

describe('F01 write with a live preview', () => {
  it('F01-H1 typing updates the preview and autosaves to disk', async () => {
    await openNotes();
    await openFile('Welcome.md');
    typeAtEnd('\n## Added heading\n');
    await within(preview()).findByRole('heading', { name: 'Added heading' });
    await waitFor(() => expect(fake.text(`${NOTES}\\Welcome.md`)).toContain('## Added heading'));
    await waitFor(() => expect(saveState()).toBe('Salvo'));
  });

  it('F01-E1 accents and emoji are saved as typed', async () => {
    await openNotes();
    await openFile('todo.md');
    typeAtEnd('Ação rápida 🚀 – “aspas”');
    await waitFor(() => expect(fake.text(`${NOTES}\\todo.md`)).toContain('Ação rápida 🚀 – “aspas”'));
  });

  it('F01-E2 with autosave off, the dot shows and Ctrl+S saves', async () => {
    await openNotes();
    await openFile('todo.md');
    setAutosave(false);
    typeAtEnd('unsaved line');
    expect(screen.getByRole('img', { name: 'Alterações não salvas' })).toBeTruthy();
    expect(saveState()).toBe('Não salvo');
    await wait(1500); // longer than the autosave delay
    expect(fake.text(`${NOTES}\\todo.md`)).not.toContain('unsaved line');
    ctrl('s');
    await waitFor(() => expect(fake.text(`${NOTES}\\todo.md`)).toContain('unsaved line'));
    await waitFor(() => expect(screen.queryByRole('img', { name: 'Alterações não salvas' })).toBeNull());
  });

  it('F01-E3 a long document still previews and saves', async () => {
    await openNotes();
    await openFile('todo.md');
    typeAtEnd('\n' + Array.from({ length: 3000 }, (_, i) => `Line ${i} with some **bold** words.`).join('\n'));
    typeAtEnd('\nTHE END');
    await within(preview()).findByText(/THE END/); // the last line of one long paragraph
    await waitFor(() => expect(fake.text(`${NOTES}\\todo.md`)).toContain('THE END'));
  });
});

describe('F03 switch to another file', () => {
  it('F03-H1 click a file to open it', async () => {
    await openNotes();
    await openFile('Welcome.md');
    await openFile('todo.md');
    expect(editorText()).toContain('milk');
  });

  it('F03-E1 a file in a collapsed folder, by keyboard', async () => {
    await openNotes();
    item('projects').focus();
    fireEvent.keyDown(item('projects'), { key: 'ArrowRight' });
    fireEvent.keyDown(item('projects'), { key: 'ArrowDown' });
    fireEvent.keyDown(item('plan.md'), { key: 'Enter' });
    await waitFor(() => expect(isCurrent('plan.md')).toBe(true));
    expect(editorText()).toContain('# Plan');
  });

  it('F03-E2 unsaved changes ask before switching (autosave off)', async () => {
    await openNotes();
    await openFile('todo.md');
    setAutosave(false);
    typeAtEnd('pending');
    fireEvent.click(item('Welcome.md'));
    await inDialog(/Salvar alterações em "todo.md"/, 'Cancelar');
    expect(isCurrent('todo.md')).toBe(true);
    expect(editorText()).toContain('pending');

    fireEvent.click(item('Welcome.md'));
    await inDialog(/Salvar alterações/, 'Salvar');
    await waitFor(() => expect(isCurrent('Welcome.md')).toBe(true));
    expect(fake.text(`${NOTES}\\todo.md`)).toContain('pending');
  });

  it("F03-E3 Don't save drops the edits", async () => {
    await openNotes();
    await openFile('todo.md');
    setAutosave(false);
    typeAtEnd('throwaway');
    fireEvent.click(item('Welcome.md'));
    await inDialog(/Salvar alterações/, 'Não salvar');
    await waitFor(() => expect(isCurrent('Welcome.md')).toBe(true));
    expect(fake.text(`${NOTES}\\todo.md`)).not.toContain('throwaway');
  });
});

describe('F08 format with the toolbar or a shortcut', () => {
  it('F08-H1 select a word, Bold', async () => {
    await openNotes();
    await openFile('Welcome.md');
    const at = editorText().indexOf('Some');
    select(at, at + 4);
    fireEvent.click(button('Negrito'));
    expect(editorText()).toContain('**Some** **bold** text.');
  });

  it('F08-E1 no selection inserts a placeholder; Ctrl+B toggles it off again', async () => {
    await openNotes();
    await openFile('todo.md');
    select(view().state.doc.length, view().state.doc.length);
    editorKey('b', { ctrlKey: true });
    expect(editorText()).toContain('**texto em negrito**');
    editorKey('b', { ctrlKey: true });
    expect(editorText()).not.toContain('**texto em negrito**');
  });

  it('F08-E2 undo and redo from the toolbar', async () => {
    await openNotes();
    await openFile('todo.md');
    select(6, 10); // "milk"
    editorKey('B', { ctrlKey: true, shiftKey: true });
    expect(editorText()).toContain('**milk**');
    fireEvent.click(button('Desfazer'));
    expect(editorText()).not.toContain('**milk**');
    fireEvent.click(button('Refazer'));
    expect(editorText()).toContain('**milk**');
  });
});
