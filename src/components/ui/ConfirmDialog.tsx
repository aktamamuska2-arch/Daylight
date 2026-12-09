import React, { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-sm rounded-[14px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-card)] p-5 shadow-xl space-y-4">
        <div className="flex items-start gap-3">
          {destructive ? (
            <AlertTriangle className="w-5 h-5 text-[var(--dl-danger)] shrink-0 mt-0.5" />
          ) : null}
          <div className="space-y-1">
            <h3
              id="confirm-dialog-title"
              className="text-sm font-semibold text-[var(--dl-text-main)]"
            >
              {title}
            </h3>
            <p className="text-xs text-[var(--dl-text-secondary)] leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-[10px] text-xs font-medium border border-[var(--dl-border)] text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] hover:bg-[var(--dl-bg-elevated)] transition-colors whitespace-nowrap shrink-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-2 rounded-[10px] text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 ${
              destructive
                ? 'bg-[var(--dl-danger)] text-[#111218]'
                : 'bg-[var(--dl-accent-primary)] text-[#111218]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
