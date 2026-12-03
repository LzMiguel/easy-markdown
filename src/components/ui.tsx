import { useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { Info, CircleAlert } from 'lucide-react';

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
  /** Optional middle choice, e.g. "Don't save". */
  alt?: { label: string; run: () => void };
  /** Called on Cancel or Esc. */
  onCancel?: () => void;
} | null;

export function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (state && !d.open) d.showModal();
    if (!state && d.open) d.close();
  }, [state]);
  return (
    <dialog ref={ref} className="modal" aria-labelledby="confirm-title" onClose={onClose} onCancel={() => { state?.onCancel?.(); onClose(); }}>
      {state && (
        <>
          <h2 id="confirm-title">{state.title}</h2>
          <p>{state.body}</p>
          <div className="acts">
            {/* destructive: start on Cancel */}
            <button type="button" className="btn secondary" autoFocus={state.danger} onClick={() => { state.onCancel?.(); onClose(); }}>Cancel</button>
            {state.alt && (
              <button type="button" className="btn secondary" onClick={() => { state.alt!.run(); onClose(); }}>{state.alt.label}</button>
            )}
            <button
              type="button"
              className={`btn ${state.danger ? 'danger' : 'primary'}`}
              autoFocus={!state.danger}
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

export type ToastState = { kind: 'info' | 'error'; text: string; action?: { label: string; run: () => void }; sticky?: boolean } | null;

export function Toast({ state, onClose }: { state: ToastState; onClose: () => void }) {
  useEffect(() => {
    if (!state || state.action || state.sticky) return;
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [state, onClose]);
  if (!state) return null;
  const Icon = state.kind === 'error' ? CircleAlert : Info;
  return (
    <div className="toast" role={state.kind === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <span>{state.text}</span>
      {state.action && (
        <button type="button" className="btn ghost" onClick={() => { state.action!.run(); onClose(); }}>{state.action.label}</button>
      )}
      <button type="button" className="btn ghost" aria-label="Dismiss" onClick={onClose}>✕</button>
    </div>
  );
}

export function Banner({ children }: { children: ReactNode }) {
  return <div className="banner">{children}</div>;
}
