import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../lib/utils';

export function ToastHost() {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 right-4 z-[90] flex flex-col gap-2.5 md:bottom-5 md:right-5 max-w-sm w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'error'
              ? AlertCircle
              : t.variant === 'warning'
                ? AlertTriangle
                : Info;
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              'flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg transition-all',
              'bg-white text-[#0F172A] border-[#E5E7EB] dark:bg-[#111520] dark:text-[#F1F5F9] dark:border-[#252D42]'
            )}
          >
            <Icon
              className={cn(
                'h-5 w-5 shrink-0 mt-0.5',
                t.variant === 'success' && 'text-[#2553EB]',
                t.variant === 'error' && 'text-[#EF4444]',
                t.variant === 'warning' && 'text-[#F59E0B]',
                t.variant === 'info' && 'text-[#6366F1]'
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">{t.title}</p>
              {t.description && (
                <p className="mt-1 text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-[#64748B] hover:text-[#0F172A] dark:hover:text-white shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
