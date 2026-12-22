"use client";

/**
 * Prototype components for the Stage 0 Design System Preview.
 * Stage 1 turns the approved ones into src/components/ui (shadcn on base-ui, Tailwind tokens).
 */

import { createContext, useContext, type ReactNode, type RefObject } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { Toast } from "@base-ui/react/toast";
import { CircleAlert, Inbox, Info, RefreshCw, X } from "lucide-react";

/** Popups are portalled into the preview root so they inherit its fonts. */
export const PortalRoot = createContext<RefObject<HTMLDivElement | null> | null>(null);
const usePortal = () => useContext(PortalRoot) ?? undefined;

const nf = (d: number) =>
  new Intl.NumberFormat("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Signed money, Vietnamese grouping, real minus sign. null -> "—" (never 0). */
export function money(v: number | null | undefined, opts: { sign?: boolean; d?: number } = {}) {
  if (v == null || !Number.isFinite(v)) return "—";
  const s = nf(opts.d ?? 2).format(Math.abs(v));
  if (opts.sign === false) return (v < 0 ? "−" : "") + s;
  return (v > 0 ? "+" : v < 0 ? "−" : "") + s;
}

export function pct(v: number | null | undefined, opts: { sign?: boolean; d?: number } = {}) {
  if (v == null || !Number.isFinite(v)) return "—";
  return money(v, { sign: opts.sign ?? false, d: opts.d ?? 1 }) + "%";
}

export const tone = (v: number | null | undefined) =>
  v == null || v === 0 ? "" : v > 0 ? "c-gain" : "c-loss";

export function Hint({ children, label = "Giải thích" }: { children: ReactNode; label?: string }) {
  const container = usePortal();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger aria-label={label} className="inline-flex text-[var(--text-3)] hover:text-[var(--text-2)]"
        render={<button type="button" />}>
        <Info size={14} strokeWidth={1.75} />
      </Tooltip.Trigger>
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner sideOffset={6}>
          <Tooltip.Popup className="ds-pop ds-tooltip">{children}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <Tooltip.Provider delay={150}>{children}</Tooltip.Provider>;
}

export function ConfirmDialog(props: {
  trigger: ReactNode;
  title: string;
  description: string;
  confirm: string;
  danger?: boolean;
}) {
  const container = usePortal();
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<button type="button" className={`btn ${props.danger ? "btn-danger" : "btn-secondary"}`} />}>
        {props.trigger}
      </Dialog.Trigger>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="ds-backdrop" />
        <Dialog.Popup className="ds-pop ds-dialog">
          <Dialog.Title className="t-section" style={{ margin: 0 }}>{props.title}</Dialog.Title>
          <Dialog.Description className="t-small" style={{ marginTop: 8 }}>{props.description}</Dialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Dialog.Close render={<button type="button" className="btn btn-ghost" />}>Huỷ</Dialog.Close>
            <Dialog.Close render={<button type="button" className={`btn ${props.danger ? "btn-danger" : "btn-primary"}`} />}>
              {props.confirm}
            </Dialog.Close>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ActionMenu({ trigger, items }: { trigger: ReactNode; items: string[] }) {
  const container = usePortal();
  return (
    <Menu.Root>
      <Menu.Trigger render={<button type="button" className="btn btn-secondary" />}>{trigger}</Menu.Trigger>
      <Menu.Portal container={container}>
        <Menu.Positioner sideOffset={6} align="start">
          <Menu.Popup className="ds-pop ds-menu">
            {items.map((i) => (
              <Menu.Item key={i} className="ds-menu-item">{i}</Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ToastHost({ children }: { children: ReactNode }) {
  return <Toast.Provider timeout={4000}>{children}<ToastList /></Toast.Provider>;
}

function ToastList() {
  const { toasts } = Toast.useToastManager();
  const container = usePortal();
  return (
    <Toast.Portal container={container}>
      <Toast.Viewport className="fixed bottom-6 right-6 z-[70] flex w-[340px] flex-col gap-2">
        {toasts.map((t) => (
          <Toast.Root key={t.id} toast={t} className="ds-pop flex items-start gap-3 p-4">
            <span className={`mt-1.5 dot ${t.type === "error" ? "c-loss" : "c-gain"}`} aria-hidden />
            <div className="min-w-0 flex-1">
              <Toast.Title className="font-medium" />
              <Toast.Description className="text-[13px] text-[#a1a7b3]" />
            </div>
            <Toast.Close aria-label="Đóng" className="text-[#7e8696] hover:text-[#f3f4f6]"><X size={16} /></Toast.Close>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

export const useToast = Toast.useToastManager;

export function Skeleton({ w, h }: { w: number | string; h: number }) {
  return <div className="skel" style={{ width: w, height: h }} aria-hidden />;
}

export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <Inbox size={20} strokeWidth={1.5} className="c-3" aria-hidden />
      <div className="t-body font-medium">{title}</div>
      <div className="t-small max-w-[340px]">{text}</div>
    </div>
  );
}

export function ErrorState({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[10px] border border-[rgba(248,113,113,0.25)] bg-[rgba(248,113,113,0.06)] p-4">
      <CircleAlert size={18} strokeWidth={1.75} className="c-loss mt-0.5 flex-none" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="t-body font-medium">{title}</div>
        <div className="t-small">{text}</div>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-secondary" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden /> Thử lại
        </button>
      )}
    </div>
  );
}

/** Small secondary KPI: label, value, one line of context. No card. */
export function Metric(props: { label: string; value: ReactNode; sub?: ReactNode; hint?: ReactNode; valueClass?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="t-label flex items-center gap-1.5">
        {props.label}
        {props.hint && <Hint label={`Giải thích: ${props.label}`}>{props.hint}</Hint>}
      </div>
      <div className={`t-metric num ${props.valueClass ?? ""}`}>{props.value}</div>
      {props.sub && <div className="t-caption">{props.sub}</div>}
    </div>
  );
}
