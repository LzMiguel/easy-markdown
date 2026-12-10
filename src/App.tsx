import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EditorView } from '@codemirror/view'
import { undo, redo } from '@codemirror/commands'
import {
  IconArrowsDownUp,
  IconEye,
  IconLayoutBottombar,
  IconLayoutColumns,
  IconLayoutNavbar,
  IconMenu2,
  IconPencil,
} from '@tabler/icons-react'
import { headings, renderBlocks, stats, type Block } from './markdown'
import { cleanAnchors, interpolate, type Anchor } from './scrollSync'
import type { FormatKind } from './format'
import * as fsApi from './services/fs'
import {
  basename,
  dirname,
  ext,
  isWithin,
  message,
  samePath,
  stem,
  type FileContent,
  type FileNode,
  type LineEnding,
  type Recent,
} from './services/fs'
import { exportDocument, type ExportFormat } from './services/export'
import {
  isTauri,
  onCloseRequested,
  onFsChanged,
  onPathsDropped,
} from './services/events'
import { Editor, runFormat } from './components/Editor'
import { Explorer, findParent } from './components/Explorer'
import { Menu, type MenuView, type Theme } from './components/Menu'
import { NavBar } from './components/NavBar'
import { Preview, previewAnchors } from './components/Preview'
import { StartScreen } from './components/StartScreen'
import {
  button,
  ConfirmDialog,
  EMPTY_NOTE,
  IconButton,
  Toast,
  type ConfirmState,
  type ToastState,
} from './components/ui'

type View = 'editor' | 'split' | 'preview'
type Layout = {
  explorer: boolean
  view: View
  scrollSync: boolean
  statusBar: boolean
  navbar: boolean
  theme: Theme
  autosave: boolean
}
const DEFAULT_LAYOUT: Layout = {
  explorer: true,
  view: 'split',
  scrollSync: true,
  statusBar: true,
  navbar: true,
  theme: 'dark', // Design-System.md: dark is the default
  autosave: true,
}
const loadLayout = (): Layout => {
  try {
    const saved: Partial<Layout> & { reader?: boolean; preview?: boolean } =
      JSON.parse(localStorage.getItem('em.layout') ?? '{}')
    // layouts saved before the segmented control had `reader` and `preview` flags
    const view: View =
      saved.view ??
      (saved.reader ? 'preview' : saved.preview === false ? 'editor' : 'split')
    return { ...DEFAULT_LAYOUT, ...saved, view }
  } catch {
    return DEFAULT_LAYOUT
  }
}

/**
 * The open document. `path` null = not saved to disk yet. `saved` is the text as last read or written.
 * `lossy`: read from a file that was not UTF-8, so saving changes bytes: only an explicit save may do that.
 */
type Doc = {
  path: string | null
  name: string
  saved: string
  lineEnding: LineEnding
  mtime: number | null
  lossy: boolean
}
type Workspace = { root: string; tree: FileNode[] }

const NARROW = '(max-width: 760px)'
const AUTOSAVE_MS = 1000
const RENDER_MS = 150

const VIEWS = [
  ['editor', 'Editor', IconPencil],
  ['split', 'Dividido', IconLayoutColumns],
  ['preview', 'Pré-visualização', IconEye],
] as const

/** Relative images in the preview resolve against the open file's folder. */
const baseDir = (path: string | null) => (path ? dirname(path) : null)

function findNode(tree: FileNode[], path: string): FileNode | undefined {
  for (const n of tree) {
    if (samePath(n.path, path)) return n
    const inner = n.isDir ? findNode(n.children, path) : undefined
    if (inner) return inner
  }
}

function uniqueName(base: string, extension: string, siblings: FileNode[]) {
  const taken = new Set(siblings.map((s) => s.name.toLowerCase()))
  let name = base + extension
  for (let i = 2; taken.has(name.toLowerCase()); i++)
    name = `${base} ${i}${extension}`
  return name
}

export default function App() {
  // ---------- state ----------
  const [workspace, setWorkspaceState] = useState<Workspace | null>(null)
  const [doc, setDocState] = useState<Doc | null>(null)
  const [loadKey, setLoadKey] = useState(0)
  const [initial, setInitial] = useState('')
  const [text, setText] = useState('')
  const [blocks, setBlocks] = useState<Block[]>([])
  const [st, setSt] = useState(() => stats(''))
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'error'>(
    'idle',
  )
  const [recents, setRecents] = useState<Recent[]>([])
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  const [cursor, setCursor] = useState({ line: 1, col: 1 })
  const [hist, setHist] = useState({ undo: false, redo: false })
  const [layout, setLayout] = useState<Layout>(loadLayout)
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches)
  const [menu, setMenu] = useState<MenuView | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [confirm, setConfirm] = useState<ConfirmState>(null)
  const [toast, setToast] = useState<ToastState>(null)
  const [loading, setLoading] = useState(0) // opens in flight

  // Refs mirror state for async flows and event listeners that outlive a render.
  const docRef = useRef<Doc | null>(null)
  const textRef = useRef('')
  const wsRef = useRef<Workspace | null>(null)
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const setDoc = (d: Doc | null) => {
    docRef.current = d
    setDocState(d)
  }
  const setWorkspace = (w: Workspace | null) => {
    wsRef.current = w
    setWorkspaceState(w)
  }

  const viewRef = useRef<EditorView | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const autoTimer = useRef<number | undefined>(undefined)
  const saveChain = useRef<Promise<boolean>>(Promise.resolve(true))
  const conflictOpen = useRef(false)
  const driver = useRef<{ pane: 'editor' | 'preview'; until: number } | null>(
    null,
  )
  const blocksRef = useRef(blocks)
  blocksRef.current = blocks
  const anchorCache = useRef<{
    blocks: Block[]
    height: number
    lines: number
    anchors: Anchor[]
  } | null>(null)
  const confirmRef = useRef<ConfirmState>(null)

  /** One question at a time: a new one cancels the one on screen, so whoever waits on it is never stuck. */
  const ask = (q: NonNullable<ConfirmState>) => {
    const prev = confirmRef.current
    confirmRef.current = q
    setConfirm(q)
    prev?.onCancel?.()
  }
  const closeConfirm = useCallback(() => {
    confirmRef.current = null
    setConfirm(null)
  }, [])

  const dirty = !!doc && text !== doc.saved
  const outline = useMemo(
    () => (menu === 'toc' ? headings(text) : []),
    [menu, text],
  )
  const closeToast = useCallback(() => setToast(null), [])
  const fail = (e: unknown) =>
    setToast({ kind: 'error', sticky: true, text: message(e) })

  // ---------- loading documents ----------
  const load = (d: Doc, content: string) => {
    setDoc(d)
    setInitial(content)
    setText(content)
    textRef.current = content
    setBlocks(renderBlocks(content, baseDir(d.path)))
    setSt(stats(content))
    setLoadKey((k) => k + 1)
    setSaveState('idle')
  }

  const loadFile = (f: FileContent) => {
    load(
      {
        path: f.path,
        name: f.name,
        saved: f.content,
        lineEnding: f.lineEnding,
        mtime: f.modifiedMs,
        lossy: f.lossy,
      },
      f.content,
    )
    if (f.lossy) {
      setToast({
        kind: 'error',
        sticky: true,
        text: `"${f.name}" não está em UTF-8: alguns caracteres não puderam ser lidos e serão trocados ao salvar. O salvamento automático fica desligado para este arquivo; salve com Ctrl+S só se quiser.`,
      })
    }
  }

  const closeDoc = () => {
    setDoc(null)
    setInitial('')
    setText('')
    textRef.current = ''
    setBlocks([])
    setSt(stats(''))
    setLoadKey((k) => k + 1)
  }

  const refreshRecents = useCallback(async () => {
    try {
      setRecents(await fsApi.recentList())
    } catch {
      /* the list is a convenience */
    }
  }, [])
  const refreshTree = useCallback(async () => {
    const ws = wsRef.current
    if (!ws) return
    try {
      setWorkspace({ root: ws.root, tree: await fsApi.readTree(ws.root) })
    } catch (e) {
      fail(e)
    }
  }, [])

  /** Ask what to do when the file on disk changed under unsaved edits. */
  const askConflict = (d: Doc): Promise<'mine' | 'disk' | 'cancel'> => {
    conflictOpen.current = true
    return new Promise((resolve) => {
      const done = (r: 'mine' | 'disk' | 'cancel') => {
        conflictOpen.current = false
        resolve(r)
      }
      ask({
        title: `"${d.name}" mudou no disco`,
        body: 'Ele foi alterado fora do Easy Markdown depois que você o abriu, e há alterações não salvas aqui.',
        confirm: 'Manter minha versão',
        alt: { label: 'Carregar a versão do disco', run: () => done('disk') },
        onConfirm: () => done('mine'),
        onCancel: () => done('cancel'),
      })
    })
  }

  const reloadFromDisk = async (path: string) => {
    try {
      loadFile(await fsApi.readFile(path))
    } catch (e) {
      fail(e)
    }
  }

  // ---------- saving ----------
  const doSave = async (as: boolean): Promise<boolean> => {
    clearTimeout(autoTimer.current)
    const d = docRef.current
    if (!d) return true
    const content = textRef.current
    if (!as && d.path && content === d.saved) return true

    let path = as ? null : d.path
    if (path && d.mtime !== null) {
      // never silently overwrite edits made in another program
      const m = await fsApi.fileModified(path).catch(() => null)
      if (m === null) {
        setDoc({ ...d, path: null })
        setToast({
          kind: 'error',
          sticky: true,
          text: `"${d.name}" foi excluído ou movido fora do Easy Markdown. Use Salvar como para manter seu texto.`,
        })
        return false
      }
      if (m !== d.mtime) {
        const choice = await askConflict(d)
        if (choice === 'cancel') return false
        if (choice === 'disk') {
          await reloadFromDisk(path)
          return true
        }
      }
    }
    if (!path) {
      try {
        path = await fsApi.pickSavePath(stem(d.name))
      } catch (e) {
        fail(e)
        return false
      }
      if (!path) return false
    }
    setSaveState('saving')
    try {
      const mtime = await fsApi.writeFile(path, content, d.lineEnding)
      const cur = docRef.current ?? d
      setDoc({
        ...cur,
        path,
        name: basename(path),
        saved: content,
        mtime,
        lossy: false,
      }) // now it is UTF-8
      setSaveState('idle')
      if (!d.path || !samePath(d.path, path)) {
        void refreshTree()
        void refreshRecents()
      }
      return true
    } catch (e) {
      setSaveState('error')
      setToast({
        kind: 'error',
        sticky: true,
        text: `Não foi salvo: ${message(e)}`,
      })
      return false
    }
  }
  // one save at a time, in order
  const save = (as = false) =>
    (saveChain.current = saveChain.current.then(() => doSave(as)))

  /** Before replacing the open document or closing: true when it is safe to go on. */
  const ensureSaved = async (): Promise<boolean> => {
    const d = docRef.current
    if (!d || textRef.current === d.saved) return true
    if (d.path && layoutRef.current.autosave && !d.lossy) return save()
    return new Promise((resolve) => {
      ask({
        title: `Salvar alterações em "${d.name}"?`,
        body: 'Suas alterações serão perdidas se você não salvar.',
        confirm: 'Salvar',
        onConfirm: async () => resolve(await save()),
        alt: { label: 'Não salvar', run: () => resolve(true) },
        onCancel: () => resolve(false),
      })
    })
  }

  // ---------- opening ----------
  const openFile = async (path: string) => {
    if (docRef.current?.path && samePath(docRef.current.path, path)) return
    if (!(await ensureSaved())) return
    setLoading((n) => n + 1)
    try {
      const f = await fsApi.readFile(path)
      loadFile(f)
      setSelected(f.path)
      if (window.matchMedia(NARROW).matches)
        setLayout((l) => ({ ...l, explorer: false }))
    } catch (e) {
      fail(e)
    } finally {
      setLoading((n) => n - 1)
    }
  }

  const openWorkspace = async (root: string) => {
    setLoading((n) => n + 1)
    try {
      setWorkspace({ root, tree: await fsApi.readTree(root) })
      setExpanded(new Set())
      setSelected(null)
      setLayout((l) => ({ ...l, explorer: true }))
      void refreshRecents()
    } catch (e) {
      fail(e)
    } finally {
      setLoading((n) => n - 1)
    }
  }

  const openOpened = (o: fsApi.Opened) =>
    o.isDir ? openWorkspace(o.path) : openFile(o.path)
  const openFileDialog = async () => {
    try {
      const o = await fsApi.pickFile()
      if (o) await openOpened(o)
    } catch (e) {
      fail(e)
    }
  }
  const openFolderDialog = async () => {
    try {
      const o = await fsApi.pickFolder()
      if (o) await openOpened(o)
    } catch (e) {
      fail(e)
    }
  }
  const openRecent = async (path: string) => {
    try {
      await openOpened(await fsApi.openRecent(path))
    } catch (e) {
      fail(e)
      void refreshRecents()
    }
  }

  const newFile = async () => {
    if (!(await ensureSaved())) return
    load(
      {
        path: null,
        name: 'Sem título.md',
        saved: '',
        lineEnding: 'lf',
        mtime: null,
        lossy: false,
      },
      '',
    )
    focusOnLoad.current = true
  }
  // after the render that mounts the editor: a setTimeout could run before it and find no editor yet
  const focusOnLoad = useRef(false)
  useEffect(() => {
    if (!focusOnLoad.current) return
    focusOnLoad.current = false
    viewRef.current?.focus()
  }, [loadKey])

  // ---------- boot + backend events ----------
  useEffect(() => {
    if (!isTauri()) return
    void refreshRecents()
    void (async () => {
      // the default folder is a convenience: without it the start screen still opens folders and files
      const d = await fsApi.defaultWorkspace().catch(() => null)
      if (!d || wsRef.current || docRef.current) return // the user already opened something
      await openWorkspace(d.root)
      if (d.welcome) await openFile(d.welcome)
    })()
    const unsubs = [
      onFsChanged((paths) => {
        const d = docRef.current
        // our own saves only touch the open file and a hidden temp file: no need to re-read the whole tree
        const isOwnSave = (p: string) =>
          (!!d?.path && samePath(p, d.path)) || basename(p).startsWith('.')
        if (!paths.length || !paths.every(isOwnSave)) void refreshTree()
        if (!d?.path || conflictOpen.current) return
        if (paths.length && !paths.some((p) => samePath(p, d.path!))) return
        void (async () => {
          const m = await fsApi.fileModified(d.path!).catch(() => null)
          if (m === null) {
            setDoc({ ...d, path: null })
            void refreshTree()
            setToast({
              kind: 'error',
              sticky: true,
              text: `"${d.name}" foi excluído ou movido fora do Easy Markdown. Seu texto continua aqui: use Salvar como para mantê-lo.`,
            })
          } else if (m !== d.mtime) {
            if (textRef.current === d.saved) {
              await reloadFromDisk(d.path!)
              setToast({
                kind: 'info',
                text: `"${d.name}" foi recarregado: ele mudou fora do Easy Markdown.`,
              })
            } else {
              const choice = await askConflict(d)
              if (choice === 'disk') await reloadFromDisk(d.path!)
              if (choice === 'mine') {
                setDoc({ ...d, mtime: m })
                void save()
              }
            }
          }
        })()
      }),
      onPathsDropped(async ({ opened, skipped }) => {
        if (skipped)
          setToast({
            kind: 'info',
            text: `${skipped} ${skipped > 1 ? 'itens ignorados' : 'item ignorado'}: só arquivos Markdown e pastas abrem aqui.`,
          })
        const first = opened.find((o) => o.isDir) ?? opened[0]
        if (!first) return
        try {
          await openOpened(await fsApi.activatePath(first.path))
        } catch (e) {
          fail(e)
        }
        if (opened.length > 1)
          setToast({
            kind: 'info',
            text: `"${basename(first.path)}" aberto. Solte um arquivo ou uma pasta por vez.`,
          })
      }),
      onCloseRequested(async () => {
        const d = docRef.current
        if (!d || textRef.current === d.saved) return true
        return ensureSaved()
      }),
    ]
    return () => {
      unsubs.forEach((p) => void p.then((un) => un()))
    }
    // registered once; everything inside reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---------- layout ----------
  useEffect(() => {
    localStorage.setItem('em.layout', JSON.stringify(layout))
  }, [layout])
  useEffect(() => {
    const root = document.documentElement
    if (layout.theme === 'system') delete root.dataset.theme
    else root.dataset.theme = layout.theme
  }, [layout.theme])
  useEffect(() => {
    const mq = matchMedia(NARROW)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const toggle = (k: 'explorer' | 'scrollSync' | 'statusBar' | 'navbar') =>
    setLayout((l) => ({ ...l, [k]: !l[k] }))
  const view: View = narrow && layout.view === 'split' ? 'editor' : layout.view
  const reader = view === 'preview'
  const showPreview = view !== 'editor'

  const docPath = doc?.path ?? null
  useEffect(() => {
    const t = setTimeout(() => {
      setBlocks(renderBlocks(text, baseDir(docPath)))
      setSt(stats(text))
    }, RENDER_MS)
    return () => clearTimeout(t)
  }, [text, docPath])

  const anchors = () => {
    const pv = previewRef.current!
    const lines = viewRef.current!.state.doc.lines
    const c = anchorCache.current
    if (
      c &&
      c.blocks === blocksRef.current &&
      c.height === pv.scrollHeight &&
      c.lines === lines
    )
      return c.anchors
    const fresh = cleanAnchors(previewAnchors(pv), lines, pv.scrollHeight)
    anchorCache.current = {
      blocks: blocksRef.current,
      height: pv.scrollHeight,
      lines,
      anchors: fresh,
    }
    return fresh
  }
  const take = (pane: 'editor' | 'preview') => {
    const d = driver.current
    if (d && d.pane !== pane && performance.now() < d.until) return false
    driver.current = { pane, until: performance.now() + 200 }
    return true
  }
  const syncFromEditor = useCallback(() => {
    const view = viewRef.current
    const pv = previewRef.current
    if (
      !view ||
      !pv ||
      !layout.scrollSync ||
      !showPreview ||
      reader ||
      !take('editor')
    )
      return
    const sd = view.scrollDOM
    let top: number
    if (sd.scrollTop + sd.clientHeight >= sd.scrollHeight - 2)
      top = pv.scrollHeight
    else {
      const y = sd.getBoundingClientRect().top - view.documentTop
      const block = view.lineBlockAtHeight(y)
      const line =
        view.state.doc.lineAt(block.from).number -
        1 +
        Math.min(1, Math.max(0, (y - block.top) / (block.height || 1)))
      top = interpolate(anchors(), line, 'line')
    }
    pv.scrollTop = top
  }, [layout.scrollSync, reader, showPreview])

  const syncFromPreview = () => {
    const view = viewRef.current
    const pv = previewRef.current
    if (!view || !pv || !layout.scrollSync || reader || !take('preview')) return
    const sd = view.scrollDOM
    if (pv.scrollTop + pv.clientHeight >= pv.scrollHeight - 2) {
      sd.scrollTop = sd.scrollHeight
      return
    }
    const line = interpolate(anchors(), pv.scrollTop, 'top')
    const d = view.state.doc
    const n = Math.min(d.lines, Math.floor(line) + 1)
    const block = view.lineBlockAt(d.line(n).from)
    const pad = view.documentTop - sd.getBoundingClientRect().top + sd.scrollTop
    sd.scrollTop = block.top + (line - Math.floor(line)) * block.height + pad
  }
  useEffect(() => {
    syncFromEditor()
  }, [blocks, syncFromEditor])

  const events = {
    onChange: (t: string) => {
      setText(t)
      textRef.current = t
      clearTimeout(autoTimer.current)
      if (
        layoutRef.current.autosave &&
        docRef.current?.path &&
        !docRef.current.lossy
      )
        autoTimer.current = window.setTimeout(() => void save(), AUTOSAVE_MS)
    },
    onCursor: (line: number, col: number) => setCursor({ line, col }),
    onHistory: (u: boolean, r: boolean) =>
      setHist((h) => (h.undo === u && h.redo === r ? h : { undo: u, redo: r })),
    onScroll: syncFromEditor,
  }

  const targetDir = (): string | null => {
    const ws = wsRef.current
    if (!ws) return null
    const sel = selected ? findNode(ws.tree, selected) : undefined
    if (sel?.isDir) return sel.path
    if (sel) return findParent(ws.tree, sel.path) ?? ws.root
    return ws.root
  }
  const createInTree = async (kind: 'file' | 'folder') => {
    const ws = wsRef.current
    const dir = targetDir()
    if (!ws || !dir) return
    const siblings = samePath(dir, ws.root)
      ? ws.tree
      : (findNode(ws.tree, dir)?.children ?? [])
    try {
      const path =
        kind === 'file'
          ? await fsApi.createFile(
              dir,
              uniqueName('Sem título', '.md', siblings),
            )
          : await fsApi.createFolder(
              dir,
              uniqueName('Nova pasta', '', siblings),
            )
      if (!samePath(dir, ws.root)) setExpanded((s) => new Set(s).add(dir))
      await refreshTree()
      if (kind === 'file') await openFile(path)
      setSelected(path)
      setRenaming(path)
    } catch (e) {
      fail(e)
    }
  }

  const rename = async (path: string, name: string) => {
    const old = basename(path)
    const trimmed = name.trim()
    if (!trimmed || trimmed === old) return
    const node = wsRef.current ? findNode(wsRef.current.tree, path) : undefined
    const isFile = !node?.isDir
    const next =
      isFile && ext(old) && !ext(trimmed) ? trimmed + ext(old) : trimmed
    try {
      const newPath = await fsApi.renamePath(path, next)
      const d = docRef.current
      if (d?.path && isWithin(d.path, path)) {
        const moved = newPath + d.path.slice(path.length)
        setDoc({ ...d, path: moved, name: basename(moved) })
      }
      setSelected(newPath)
      await refreshTree()
    } catch (e) {
      fail(e)
    }
  }

  const renameTitle = (name: string) => {
    const d = docRef.current
    if (!d) return
    if (d.path) void rename(d.path, name)
    else setDoc({ ...d, name: ext(name) ? name : `${name}.md` })
  }

  const askTrash = (path: string) => {
    const name = basename(path)
    const isDir = !!findNode(wsRef.current?.tree ?? [], path)?.isDir
    ask({
      title: `Mover "${name}" para a Lixeira?`,
      body: `${isDir ? 'A pasta e tudo o que há nela vão' : 'O arquivo vai'} para a Lixeira do Windows, de onde pode ser restaurado.`,
      confirm: 'Mover para a Lixeira',
      danger: true,
      onConfirm: async () => {
        try {
          await fsApi.deleteToTrash(path)
          const d = docRef.current
          if (d?.path && isWithin(d.path, path)) {
            clearTimeout(autoTimer.current)
            closeDoc()
          }
          setSelected(null)
          await refreshTree()
          setToast({
            kind: 'info',
            text: `"${name}" foi movido para a Lixeira.`,
          })
        } catch (e) {
          fail(e)
        }
      },
    })
  }

  const doExport = async (format: ExportFormat) => {
    const d = docRef.current
    if (!d) return
    setExporting(format)
    try {
      const out = await exportDocument(
        textRef.current,
        format,
        stem(d.name),
        d.path,
      )
      if (out) {
        setMenu(null)
        setToast({ kind: 'info', text: `Exportado para ${out}` })
      }
    } catch (e) {
      fail(e)
    } finally {
      setExporting(null)
    }
  }
  const print = () => {
    setBlocks(
      renderBlocks(textRef.current, baseDir(docRef.current?.path ?? null)),
    )
    setMenu(null)
    requestAnimationFrame(() => window.print())
  }
  const goToLine = (line: number) => {
    setMenu(null)
    if (reader) {
      previewRef.current
        ?.querySelector<HTMLElement>(`[data-line="${line}"]`)
        ?.scrollIntoView({ block: 'start' })
      return
    }
    const view = viewRef.current
    if (!view) return
    const pos = view.state.doc.line(
      Math.min(line + 1, view.state.doc.lines),
    ).from
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
    view.scrollDOM.scrollTop = view.lineBlockAt(pos).top
    view.focus()
  }
  const format = (k: FormatKind) => {
    if (viewRef.current) runFormat(viewRef.current, k)
  }

  // ---------- global keys ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      // a question is on screen: it must be answered first (a second one would replace it)
      const asking = !!document.querySelector('dialog[open]')
      if (
        mod &&
        !e.shiftKey &&
        !e.altKey &&
        (k === 's' || k === 'o' || k === 'n')
      ) {
        e.preventDefault() // Ctrl+N would open a new browser window inside WebView2
        if (asking) return
        if (k === 's') {
          if (docRef.current) void save()
        }
        if (k === 'o') void openFileDialog()
        if (k === 'n') void newFile()
        return
      }
      // a reload would throw away unsaved text
      if (import.meta.env.PROD && (e.key === 'F5' || (mod && k === 'r'))) {
        e.preventDefault()
        return
      }
      if (asking || e.key !== 'Escape') return
      if (menu) {
        setMenu(null)
        document
          .querySelector<HTMLElement>('button[aria-label="Menu"]')
          ?.focus()
      } else if (layout.explorer && narrow) toggle('explorer')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!isTauri()) {
    return (
      <main className="mx-auto my-12 max-w-140 px-4">
        <h1>O Easy Markdown roda como app desktop</h1>
        <p>
          Inicie com <code>npm run tauri dev</code> ou instale a versão para
          Windows.
        </p>
      </main>
    )
  }

  const readMin = Math.max(1, Math.round(st.words / 200))
  const saveLabel = !doc
    ? ''
    : saveState === 'saving'
      ? 'Salvando…'
      : saveState === 'error'
        ? 'Falha ao salvar'
        : dirty
          ? 'Não salvo'
          : doc.path
            ? 'Salvo'
            : 'Arquivo novo'
  const overlay =
    narrow && ((layout.explorer && !!(doc || workspace)) || menu !== null)
  const columns = {
    editor: 'grid-cols-[1fr_32px_0]',
    split: 'grid-cols-[1fr_32px_1fr]',
    preview: 'grid-cols-[0_32px_1fr]',
  }[view]
  const cls = [
    'app relative flex h-full print:block print:h-auto',
    reader && 'is-reader',
    !showPreview && 'no-preview',
    !layout.navbar && 'no-navbar',
    narrow && 'is-narrow',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={cls}>
      {loading > 0 && (
        <div
          role="progressbar"
          aria-label="Abrindo"
          className="absolute inset-x-0 top-0 z-40 h-1 animate-pulse bg-accent print:hidden"
        />
      )}
      {(doc || workspace) && layout.explorer && (
        <Explorer
          root={workspace?.root ?? null}
          tree={workspace?.tree ?? []}
          currentPath={doc?.path ?? null}
          selectedPath={selected}
          renamingPath={renaming}
          expanded={expanded}
          onSelect={setSelected}
          onOpen={(p) => void openFile(p)}
          onToggle={(p) =>
            setExpanded((s) => {
              const n = new Set(s)
              if (n.has(p)) n.delete(p)
              else n.add(p)
              return n
            })
          }
          onCreate={(k) => void createInTree(k)}
          onRenameStart={setRenaming}
          onRename={(p, name) => void rename(p, name)}
          onTrash={askTrash}
          onOpenFolder={() => void openFolderDialog()}
          onClose={() => toggle('explorer')}
        />
      )}

      <main className="relative flex min-w-0 flex-1 flex-col print:block">
        {!doc && !workspace ? (
          <StartScreen
            recents={recents}
            onNew={() => void newFile()}
            onOpenFile={() => void openFileDialog()}
            onOpenFolder={() => void openFolderDialog()}
            onRecent={(p) => void openRecent(p)}
          />
        ) : (
          <>
            <h1 className="sr-only">
              {doc?.name ??
                (workspace ? basename(workspace.root) : 'Easy Markdown')}
            </h1>
            {layout.navbar && (
              <NavBar
                title={doc?.name ?? ''}
                dirty={dirty}
                explorerOpen={layout.explorer}
                menuOpen={menu !== null}
                canUndo={hist.undo}
                canRedo={hist.redo}
                onExplorer={() => toggle('explorer')}
                onMenu={() => setMenu((m) => (m ? null : 'main'))}
                onUndo={() => {
                  if (viewRef.current) {
                    undo(viewRef.current)
                    viewRef.current.focus()
                  }
                }}
                onRedo={() => {
                  if (viewRef.current) {
                    redo(viewRef.current)
                    viewRef.current.focus()
                  }
                }}
                onFormat={format}
                onRename={renameTitle}
              />
            )}

            <div className={`grid min-h-0 flex-1 print:block ${columns}`}>
              <div
                className={`relative col-start-1 min-h-0 min-w-0 bg-bg focus-within:shadow-[inset_2px_0_0_var(--accent-primary)] print:hidden ${reader ? 'hidden' : ''}`}
              >
                <Editor
                  fileId={doc ? String(loadKey) : null}
                  initial={initial}
                  events={events}
                  viewRef={viewRef}
                />
                {!doc && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg text-muted">
                    <p>Escolha um arquivo à esquerda ou comece um novo.</p>
                    <button
                      type="button"
                      className={button.primary}
                      onClick={() => void newFile()}
                    >
                      Novo arquivo
                    </button>
                  </div>
                )}
              </div>

              <div
                className="col-start-2 flex flex-col items-center justify-between border-x border-line bg-panel py-1 print:hidden"
                role="toolbar"
                aria-label="Exibição"
                aria-orientation="vertical"
              >
                <div className="grid gap-1">
                  {/* the top bar holds the menu button; without it, the menu is reached from here */}
                  {!layout.navbar && (
                    <IconButton
                      variant="bar"
                      tipSide="left"
                      icon={IconMenu2}
                      label="Menu"
                      pressed={menu !== null}
                      onClick={() => setMenu((m) => (m ? null : 'main'))}
                    />
                  )}
                  <div
                    role="group"
                    aria-label="Modo de visualização"
                    className="grid gap-1 rounded-md bg-panel-strong py-1"
                  >
                    {VIEWS.map(([v, label, icon]) => (
                      <IconButton
                        key={v}
                        variant="bar"
                        tipSide="left"
                        icon={icon}
                        label={label}
                        pressed={view === v}
                        disabled={narrow && v === 'split'}
                        onClick={() => setLayout((l) => ({ ...l, view: v }))}
                      />
                    ))}
                  </div>
                </div>
                <div className="grid gap-1">
                  <IconButton
                    variant="bar"
                    tipSide="left"
                    icon={IconLayoutNavbar}
                    label="Barra superior"
                    pressed={layout.navbar}
                    onClick={() => toggle('navbar')}
                  />
                  <IconButton
                    variant="bar"
                    tipSide="left"
                    icon={IconArrowsDownUp}
                    label="Rolagem sincronizada"
                    pressed={layout.scrollSync}
                    onClick={() => toggle('scrollSync')}
                  />
                  <IconButton
                    variant="bar"
                    tipSide="left"
                    icon={IconLayoutBottombar}
                    label="Barra de status"
                    pressed={layout.statusBar}
                    onClick={() => toggle('statusBar')}
                  />
                </div>
              </div>

              <div
                className={`relative col-start-3 min-w-0 overflow-auto print:block! print:overflow-visible print:bg-transparent ${showPreview ? '' : 'hidden'}`}
                ref={previewRef}
                onScroll={syncFromPreview}
                role="document"
                aria-label="Pré-visualização"
              >
                {text.trim() === '' ? (
                  <p
                    className={`${EMPTY_NOTE} pt-12 text-center text-[15px]/[1.7]`}
                  >
                    Nada para visualizar ainda.
                  </p>
                ) : (
                  <Preview blocks={blocks} />
                )}
              </div>
            </div>

            {layout.statusBar && (
              <footer className="flex h-6.5 flex-none items-center justify-between overflow-hidden border-t border-line bg-panel px-3 text-xs whitespace-nowrap text-muted tabular-nums print:hidden">
                <div className="flex gap-3">
                  {doc && (
                    <span
                      className={`save-state ${dirty || saveState === 'error' ? 'font-bold' : ''}`}
                    >
                      {saveLabel}
                    </span>
                  )}
                  <span>{st.words.toLocaleString('pt-BR')} palavras</span>
                  <span>{st.lines.toLocaleString('pt-BR')} linhas</span>
                  <span>
                    Ln {cursor.line}, Col {cursor.col}
                  </span>
                </div>
                <div className="flex gap-3">
                  <span>~{readMin} min de leitura</span>
                  <span>{st.chars.toLocaleString('pt-BR')} caracteres</span>
                </div>
              </footer>
            )}
          </>
        )}
      </main>

      {menu && (
        <Menu
          view={menu}
          setView={setMenu}
          onClose={() => setMenu(null)}
          hasDoc={!!doc}
          exporting={exporting}
          headings={outline}
          theme={layout.theme}
          autosave={layout.autosave}
          onTheme={(theme) => setLayout((l) => ({ ...l, theme }))}
          onAutosave={(autosave) => setLayout((l) => ({ ...l, autosave }))}
          onNew={() => {
            setMenu(null)
            void newFile()
          }}
          onOpenFile={() => {
            setMenu(null)
            void openFileDialog()
          }}
          onOpenFolder={() => {
            setMenu(null)
            void openFolderDialog()
          }}
          onSave={() => {
            setMenu(null)
            void save()
          }}
          onSaveAs={() => {
            setMenu(null)
            void save(true)
          }}
          onExport={(f) => void doExport(f)}
          onPrint={print}
          onHeading={goToLine}
        />
      )}

      {overlay && (
        <div
          className="fixed inset-0 z-25 bg-black/30 print:hidden"
          onClick={() => {
            setMenu(null)
            setLayout((l) => ({ ...l, explorer: false }))
          }}
        />
      )}

      <ConfirmDialog
        state={confirm}
        onClose={closeConfirm}
      />
      <Toast
        state={toast}
        onClose={closeToast}
      />
    </div>
  )
}
