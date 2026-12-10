import { useEffect, useRef, type ComponentType } from 'react';
import { IconAlertCircle, IconInfoCircle } from '@tabler/icons-react';

type IconProps = { size?: number; 'aria-hidden'?: boolean };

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
      className={`ib ${props.variant} ${props.className ?? ''}`}
      aria-label={props.label}
      aria-pressed={props.pressed}
      aria-keyshortcuts={props.shortcut?.replace('Ctrl', 'Control')}
      data-tip={props.shortcut ? `${props.label}  ${props.shortcut}` : props.label}
      data-tip-side={props.tipSide ?? 'below'}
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
            <button ref={cancelRef} type="button" className="btn secondary" onClick={() => { state.onCancel?.(); onClose(); }}>Cancelar</button>
            {state.alt && (
              <button type="button" className="btn secondary" onClick={() => { state.alt!.run(); onClose(); }}>{state.alt.label}</button>
            )}
            <button
              type="button"
              ref={confirmRef}
              className={`btn ${state.danger ? 'danger' : 'primary'}`}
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
      <button type="button" className="btn ghost" aria-label="Fechar aviso" onClick={onClose}>✕</button>
    </div>
  );
}
