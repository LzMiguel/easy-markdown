import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import {
  NOTES, installFakeTauri, type Fake, button, ctrl, dialog, editorText, files, inDialog, isCurrent, item,
  nameIt, openFile, openNotes, queryItem, typeAtEnd,
} from './test/app';

let fake: Fake;
beforeEach(() => { fake = installFakeTauri(); });

const newFile = () => fireEvent.click(within(files()).getByRole('button', { name: 'Novo arquivo' }));

describe('F02 create a file', () => {
  it('F02-H1 new file, name it, it opens', async () => {
    await openNotes();
    newFile();
    const input = await screen.findByRole('textbox', { name: 'Novo nome' });
    expect(document.activeElement).toBe(input);
    await nameIt('Ideas');
    await waitFor(() => expect(isCurrent('Ideas.md')).toBe(true));
    expect(Object.keys(fake.state.files)).toContain(`${NOTES}\\Ideas.md`);
  });

  it('F02-E1 a second new file gets a free name', async () => {
    await openNotes();
    newFile();
    await nameIt();
    await waitFor(() => expect(queryItem('Sem título.md')).not.toBeNull());
    newFile();
    await nameIt();
    await waitFor(() => expect(queryItem('Sem título 2.md')).not.toBeNull());
    expect(queryItem('Sem título.md')).not.toBeNull();
  });

  it('F02-E2 created inside the selected folder', async () => {
    await openNotes();
    fireEvent.click(item('projects'));
    newFile();
    await nameIt();
    expect(Object.keys(fake.state.files)).toContain(`${NOTES}\\projects\\Sem título.md`);
  });

  it('F02-E3 an empty name keeps the old one', async () => {
    await openNotes();
    newFile();
    await nameIt('   ');
    await waitFor(() => expect(queryItem('Sem título.md')).not.toBeNull());
    expect(isCurrent('Sem título.md')).toBe(true);
  });

  it('F02-E4 new folder', async () => {
    await openNotes();
    fireEvent.click(within(files()).getByRole('button', { name: 'Nova pasta' }));
    await nameIt('Archive');
    await waitFor(() => expect(queryItem('Archive')).not.toBeNull());
    expect(fake.state.dirs).toContain(`${NOTES}\\Archive`);
  });
});

describe('F04 rename the current file', () => {
  const renameTitle = async (from: string, to: string, key = 'Enter') => {
    fireEvent.click(button(`Renomear arquivo: ${from}`));
    const input = screen.getByRole('textbox', { name: 'Nome do arquivo' });
    fireEvent.change(input, { target: { value: to } });
    fireEvent.keyDown(input, { key });
  };

  it('F04-H1 rename from the title keeps the extension', async () => {
    await openNotes();
    await openFile('todo.md');
    await renameTitle('todo.md', 'Shopping');
    await waitFor(() => expect(isCurrent('Shopping.md')).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(button('Renomear arquivo: Shopping.md')));
    const paths = Object.keys(fake.state.files);
    expect(paths).toContain(`${NOTES}\\Shopping.md`);
    expect(paths).not.toContain(`${NOTES}\\todo.md`);
  });

  it('F04-E1 Esc cancels', async () => {
    await openNotes();
    await openFile('todo.md');
    await renameTitle('todo.md', 'Nope', 'Escape');
    expect(button('Renomear arquivo: todo.md')).toBeTruthy();
    expect(isCurrent('todo.md')).toBe(true);
  });

  it('F04-N1 a name that is taken shows an error and changes nothing', async () => {
    await openNotes();
    await openFile('todo.md');
    await renameTitle('todo.md', 'Welcome');
    expect((await screen.findByRole('alert')).textContent).toContain('já existe');
    expect(isCurrent('todo.md')).toBe(true);
  });

  it('F04-E2 F2 renames a folder in the tree; the open file inside follows', async () => {
    await openNotes();
    fireEvent.click(item('projects'));
    await openFile('plan.md');
    item('projects').focus();
    fireEvent.keyDown(item('projects'), { key: 'F2' });
    await nameIt('work');
    await waitFor(() => expect(queryItem('work')).not.toBeNull());
    typeAtEnd('!');
    await waitFor(() => expect(fake.text(`${NOTES}\\work\\plan.md`)).toContain('!'));
  });
});

describe('F05 delete to the Recycle Bin', () => {
  const trashDialog = 'Mover "todo.md" para a Lixeira?';

  it('F05-H1 select, Delete, confirm', async () => {
    await openNotes();
    fireEvent.click(item('todo.md'));
    fireEvent.keyDown(item('todo.md'), { key: 'Delete' });
    const d = await dialog(trashDialog);
    expect(document.activeElement).toBe(within(d).getByRole('button', { name: 'Cancelar' })); // destructive: Cancel first
    fireEvent.click(within(d).getByRole('button', { name: 'Mover para a Lixeira' }));
    await waitFor(() => expect(queryItem('todo.md')).toBeNull());
    expect((await screen.findByRole('status')).textContent).toContain('Lixeira');
    expect(fake.state.trash).toEqual([`${NOTES}\\todo.md`]);
  });

  it('F05-E1 deleting the open file clears the editor', async () => {
    await openNotes();
    await openFile('todo.md');
    fireEvent.click(within(files()).getByRole('button', { name: 'Mover para a Lixeira' }));
    await inDialog(trashDialog, 'Mover para a Lixeira');
    await screen.findByText('Escolha um arquivo à esquerda ou comece um novo.');
    expect(editorText()).not.toContain('milk');
  });

  it('F05-E2 Esc keeps the file', async () => {
    await openNotes();
    fireEvent.click(item('todo.md'));
    fireEvent.keyDown(item('todo.md'), { key: 'Delete' });
    fireEvent(await dialog(trashDialog), new Event('cancel')); // what the browser sends on Esc
    expect(queryItem('todo.md')).not.toBeNull();
    expect(fake.state.trash).toEqual([]);
  });
});

describe('F07 open from disk', () => {
  it('F07-H1 start screen, Open file', async () => {
    render(<App />);
    fake.queueDialog(`${NOTES}\\todo.md`);
    fireEvent.click(button('Abrir arquivo'));
    await screen.findByRole('button', { name: 'Renomear arquivo: todo.md' });
    expect(editorText()).toContain('milk');
  });

  it('F07-E1 Ctrl+O, then cancel the dialog', async () => {
    await openNotes();
    ctrl('o');
    await act(async () => {}); // the cancelled pick resolves
    expect(queryItem('Welcome.md')).not.toBeNull();
  });

  it('F07-E2 open folder from the start screen', async () => {
    render(<App />);
    fake.queueDialog(`${NOTES}\\projects`);
    fireEvent.click(button('Abrir pasta'));
    await waitFor(() => expect(queryItem('plan.md')).not.toBeNull());
  });

  it('F07-E3 dropped folder opens; other items are reported', async () => {
    render(<App />);
    await screen.findByRole('button', { name: /^notes/ }); // booted: listeners are registered
    act(() => fake.emit('paths-dropped', { opened: [{ path: NOTES, isDir: true }], skipped: 2 }));
    await waitFor(() => expect(queryItem('Welcome.md')).not.toBeNull());
    expect((await screen.findByRole('status')).textContent).toContain('2 itens ignorados');
  });
});
