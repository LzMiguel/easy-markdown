import { beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import {
  NOTES, installFakeTauri, type Fake, appClass, button, ctrl, dialog, editor, editorText, inDialog, item,
  openFile, openNotes, preview, setAutosave, typeAtEnd, wait,
} from './test/app';

let fake: Fake;
beforeEach(() => { fake = installFakeTauri(); });

const TODO = `${NOTES}\\todo.md`;
const status = async () => (await screen.findByRole('status')).textContent;

describe('F06 export the current file', () => {
  it('F06-H1 export HTML sends the text and the file name to the backend', async () => {
    await openNotes();
    await openFile('Welcome.md');
    fake.queueDialog('C:\\out\\Welcome.html');
    fireEvent.click(button('Menu'));
    fireEvent.click(button(/^Exportar/));
    fireEvent.click(button(/^Página HTML/));
    expect(await status()).toContain('Exportado para C:\\out\\Welcome.html');
    const [e] = fake.state.exports;
    expect(e).toMatchObject({ format: 'html', suggestedName: 'Welcome', sourcePath: `${NOTES}\\Welcome.md` });
    expect(e.content).toContain('# Welcome');
  });

  it('F06-E1 cancelling the save dialog does nothing', async () => {
    await openNotes();
    await openFile('Welcome.md');
    fireEvent.click(button('Menu'));
    fireEvent.click(button(/^Exportar/));
    fireEvent.click(button(/^PDF/));
    await waitFor(() => expect(button(/^PDF/).hasAttribute('disabled')).toBe(false));
    expect(fake.state.exports).toEqual([]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('F06-E2 Save as writes a copy and switches to it', async () => {
    await openNotes();
    await openFile('todo.md');
    fake.queueDialog(`${NOTES}\\copy.md`);
    fireEvent.click(button('Menu'));
    fireEvent.click(button('Salvar como…'));
    await waitFor(() => expect(fake.text(`${NOTES}\\copy.md`)).toContain('milk'));
    await screen.findByRole('button', { name: 'Renomear arquivo: copy.md' });
  });
});

describe('F09 change the layout', () => {
  it('F09-H1 preview mode hides the editor; the control stays reachable', async () => {
    await openNotes();
    await openFile('Welcome.md');
    fireEvent.click(button('Pré-visualização'));
    expect(appClass('is-reader')).toBe(true);
    expect(within(preview()).getByRole('heading', { name: 'Welcome' })).toBeTruthy();
    fireEvent.click(button('Dividido'));
    expect(appClass('is-reader')).toBe(false);
  });

  it('F09-E1 the menu opens with the top bar hidden', async () => {
    await openNotes();
    await openFile('Welcome.md');
    fireEvent.click(button('Barra superior'));
    fireEvent.click(button('Menu'));
    expect(screen.getByRole('complementary', { name: 'Menu' })).toBeTruthy();
  });

  it('F09-E2 the layout is remembered after a restart', async () => {
    await openNotes();
    await openFile('Welcome.md');
    fireEvent.click(button('Barra de status'));
    cleanup();
    await openNotes();
    expect(button('Barra de status').getAttribute('aria-pressed')).toBe('false');
  });

  // the window's minimum width is 720 px; narrow mode starts at 760 px
  it('F09-E3 narrow window: no side preview, files panel closes on open', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 740, configurable: true });
    await openNotes();
    fireEvent.click(item('Welcome.md'));
    await waitFor(() => expect(screen.queryByRole('tree')).toBeNull()); // the panel closes as the file opens
    expect(editor()).toBeTruthy();
    expect(appClass('no-preview')).toBe(true);
    expect(button('Dividido').hasAttribute('disabled')).toBe(true);
  });
});

describe('F10 desktop: disk changes, new files, closing', () => {
  /** Unsaved edits in todo.md with autosave off, then another program writes the file. */
  const conflict = async () => {
    await openNotes();
    await openFile('todo.md');
    setAutosave(false);
    typeAtEnd('mine');
    fake.writeOutside(TODO, 'theirs\n');
    return dialog('"todo.md" mudou no disco');
  };

  it('F10-H1 a file changed by another program reloads when there are no edits', async () => {
    await openNotes();
    await openFile('todo.md');
    fake.writeOutside(TODO, '- [ ] changed outside\n');
    await waitFor(() => expect(editorText()).toContain('changed outside'));
    expect(await status()).toContain('recarregado');
  });

  it('F10-E1 changed outside while I have unsaved edits: I choose, nothing is lost silently', async () => {
    fireEvent.click(within(await conflict()).getByRole('button', { name: 'Manter minha versão' }));
    await waitFor(() => expect(fake.text(TODO)).toContain('mine'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('F10-E2 new untitled file, Ctrl+S asks where to save', async () => {
    render(<App />);
    fireEvent.click(button('Novo arquivo'));
    await waitFor(() => expect(document.activeElement).toBe(editor()));
    typeAtEnd('# Fresh');
    fake.queueDialog(`${NOTES}\\Fresh.md`);
    ctrl('s');
    await waitFor(() => expect(fake.text(`${NOTES}\\Fresh.md`)).toBe('# Fresh'));
    await screen.findByRole('button', { name: 'Renomear arquivo: Fresh.md' });
  });

  it('F10-E3 closing with unsaved text asks first', async () => {
    await openNotes();
    await openFile('todo.md');
    setAutosave(false);
    typeAtEnd('unsaved');
    act(() => fake.requestClose());
    await inDialog(/Salvar alterações/, 'Cancelar');
    await act(async () => {});
    expect(fake.state.destroyed).toBe(false);
    act(() => fake.requestClose());
    await inDialog(/Salvar alterações/, 'Não salvar');
    await waitFor(() => expect(fake.state.destroyed).toBe(true));
  });

  it('F10-E4 closing with everything saved closes at once', async () => {
    await openNotes();
    await openFile('todo.md');
    act(() => fake.requestClose());
    await waitFor(() => expect(fake.state.destroyed).toBe(true));
  });

  it('F10-E5 a question on screen blocks shortcuts, and saving still works after it', async () => {
    const d = await conflict();
    ctrl('n'); // used to replace the question and leave every later save waiting
    expect(d.hasAttribute('open')).toBe(true);
    expect(within(d).getByRole('heading').textContent).toBe('"todo.md" mudou no disco');
    fireEvent.click(within(d).getByRole('button', { name: 'Cancelar' }));
    ctrl('s');
    await inDialog('"todo.md" mudou no disco', 'Manter minha versão');
    await waitFor(() => expect(fake.text(TODO)).toContain('mine'));
  });

  it('F10-E6 closing during a question replaces it, and the close still works', async () => {
    await conflict();
    act(() => fake.requestClose());
    await inDialog(/Salvar alterações/, 'Não salvar');
    await waitFor(() => expect(fake.state.destroyed).toBe(true));
  });

  it('F10-E7 a file that is not UTF-8 is never autosaved, only on Ctrl+S', async () => {
    fake.state.files[TODO].lossy = true;
    await openNotes();
    await openFile('todo.md');
    expect((await screen.findByRole('alert')).textContent).toContain('não está em UTF-8');
    typeAtEnd('acentuação');
    await wait(1500); // longer than the autosave delay
    expect(fake.text(TODO)).toBe('- [ ] milk\n- [x] bread\n');
    ctrl('s');
    await waitFor(() => expect(fake.text(TODO)).toContain('acentuação'));
  });
});
