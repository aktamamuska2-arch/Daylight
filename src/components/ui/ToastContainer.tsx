import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useDaylightStore } from '../../stores/useDaylightStore';

export const ToastContainer: React.FC = () => {
  const toasts = useDaylightStore((s) => s.toasts);
  const dismissToast = useDaylightStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-[var(--dl-success)] shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-[var(--dl-warning)] shrink-0 mt-0.5" />,
          error: <AlertCircle className="w-4 h-4 text-[var(--dl-danger)] shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-[var(--dl-accent-secondary)] shrink-0 mt-0.5" />,
        };

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-[12px] border border-[var(--dl-border-strong)] bg-[var(--dl-bg-elevated)] px-3.5 py-3 shadow-lg"
          >
            {iconMap[toast.variant]}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[var(--dl-text-main)]">{toast.title}</p>
              {toast.description ? (
                <p className="text-xs text-[var(--dl-text-secondary)] mt-0.5 leading-snug">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label={`Dismiss notification ${toast.title}`}
              className="text-[var(--dl-text-secondary)] hover:text-[var(--dl-text-main)] p-0.5 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
