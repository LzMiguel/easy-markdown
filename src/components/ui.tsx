import { useEffect, useRef, type ComponentType } from 'react';
import { IconAlertCircle, IconInfoCircle } from '@tabler/icons-react';

type IconProps = { size?: number; 'aria-hidden'?: boolean };

/** Icon button with its tooltip (the `data-tip` attribute). `small` is the side bar size. */
export const iconButton = (side: 'below' | 'left' | 'above', small = false) =>
  [
    'relative inline-grid flex-none place-items-center rounded-md text-icon hover:bg-panel-strong aria-pressed:text-accent disabled:opacity-40 disabled:hover:bg-transparent',
    small ? 'size-6' : 'size-8',
    'after:pointer-events-none after:absolute after:z-20 after:rounded-md after:border after:border-line after:bg-panel-strong after:px-2 after:py-1 after:text-sm after:font-normal after:whitespace-pre after:text-fg after:opacity-0 after:shadow-pop after:transition-opacity after:duration-120 after:content-[attr(data-tip)]',
    'hover:after:opacity-100 hover:after:delay-500 focus-visible:after:opacity-100 disabled:after:hidden',
    side === 'left' ? 'after:top-1/2 after:right-[calc(100%+8px)] after:-translate-y-1/2' : 'after:top-[calc(100%+8px)] after:left-1/2 after:-translate-x-1/2',
  ].join(' ');

const BTN = 'inline-flex h-8 flex-none items-center gap-2 rounded-md px-3 text-sm font-semibold active:brightness-95 disabled:opacity-50 disabled:filter-none';
export const button = {
  primary: `${BTN} bg-accent text-on-accent hover:brightness-108`,
  secondary: `${BTN} bg-panel-strong text-fg hover:brightness-108`,
  danger: `${BTN} bg-danger text-on-danger hover:brightness-108`,
  ghost: `${BTN} hover:brightness-108`,
};

// no height: each use sets its own
export const INPUT = 'rounded-md border border-line-input bg-bg px-2 py-0 text-sm text-fg focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent';

/** Side panels (explorer, menu): they float over the content on narrow windows. */
export const SLIDE = 'flex h-full min-h-0 flex-none flex-col bg-panel print:hidden in-[.is-narrow]:fixed in-[.is-narrow]:inset-y-0 in-[.is-narrow]:z-30 in-[.is-narrow]:max-w-[calc(100vw-48px)] in-[.is-narrow]:shadow-panel';
export const SLIDE_HEADER = 'flex h-10 flex-none items-center gap-1 border-b border-line px-2';
export const EMPTY_NOTE = 'm-0 px-4 py-2 text-muted';

export function IconButton(props: {
  label: string;
  icon: ComponentType<IconProps>;
  onClick?: () => void;
  pressed?: boolean;
  disabled?: boolean;
  variant: 'chrome' | 'bar' | 'panel';
  shortcut?: string; // display form, e.g. "Ctrl+Shift+B"
  tipSide?: 'below' | 'left' | 'above';
  tabIndex?: number;
  className?: string;
}) {
  const Icon = props.icon;
  return (
    <button
      type="button"
      className={`${iconButton(props.tipSide ?? 'below', props.variant === 'bar')} ${props.className ?? ''}`}
      aria-label={props.label}
      aria-pressed={props.pressed}
      aria-keyshortcuts={props.shortcut?.replace('Ctrl', 'Control')}
      data-tip={props.shortcut ? `${props.label}  ${props.shortcut}` : props.label}
      disabled={props.disabled}
      tabIndex={props.tabIndex}
      onClick={props.onClick}
    >
      <Icon size={props.variant === 'bar' ? 16 : 18} aria-hidden />
    </button>
  );
}

export type ConfirmState = {
  title: string;
  body: string;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
  /** Optional middle choice, e.g. "Não salvar". */
  alt?: { label: string; run: () => void };
  /** Called on Cancel or Esc. */
  onCancel?: () => void;
} | null;

export function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!state) { if (d.open) d.close(); return; }
    if (!d.open) d.showModal();
    // after showModal, which would otherwise focus the first button; also when a new question replaces one on screen
    (state.danger ? cancelRef : confirmRef).current?.focus();
  }, [state]);
  return (
    // no onClose here: the native close event arrives late and could clear a question asked in the meantime
    <dialog ref={ref} className="w-[min(420px,calc(100vw-32px))] rounded-lg border-0 bg-bg p-6 text-fg shadow-pop backdrop:bg-black/40" aria-labelledby="confirm-title" onCancel={() => { state?.onCancel?.(); onClose(); }}>
      {state && (
        <>
          <h2 id="confirm-title" className="mx-0 mt-0 mb-2 text-lg font-semibold wrap-anywhere">{state.title}</h2>
          <p className="mx-0 mt-0 mb-6">{state.body}</p>
          <div className="flex justify-end gap-2">
            {/* destructive: start on Cancel */}
            <button ref={cancelRef} type="button" className={button.secondary} onClick={() => { state.onCancel?.(); onClose(); }}>Cancelar</button>
            {state.alt && (
              <button type="button" className={button.secondary} onClick={() => { state.alt!.run(); onClose(); }}>{state.alt.label}</button>
            )}
            <button
              type="button"
              ref={confirmRef}
              className={state.danger ? button.danger : button.primary}
              onClick={() => { state.onConfirm(); onClose(); }}
            >
              {state.confirm}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

export type ToastState = { kind: 'info' | 'error'; text: string; sticky?: boolean } | null;

export function Toast({ state, onClose }: { state: ToastState; onClose: () => void }) {
  useEffect(() => {
    if (!state || state.sticky) return;
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [state, onClose]);
  if (!state) return null;
  const Icon = state.kind === 'error' ? IconAlertCircle : IconInfoCircle;
  return (
    <div className="fixed right-4 bottom-12 z-40 flex max-w-[min(480px,calc(100vw-32px))] items-center gap-2 rounded-md border border-line bg-panel-strong py-2 pr-2 pl-3 text-fg shadow-pop print:hidden [&_svg]:flex-none" role={state.kind === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <span>{state.text}</span>
      <button type="button" className={button.ghost} aria-label="Fechar aviso" onClick={onClose}>✕</button>
    </div>
  );
}
