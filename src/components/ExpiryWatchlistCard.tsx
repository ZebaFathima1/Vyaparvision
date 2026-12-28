import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ArrowRight } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatINRFromPaise, formatISTDate } from '../lib/utils';

export function ExpiryWatchlistCard() {
  const { workspace } = useAppStore();

  const expiring = useMemo(() => {
    const nowMs = Date.now();
    return workspace.products
      .filter((p) => !p.isArchived && p.expiryDate && p.currentStock > 0)
      .map((p) => {
        const daysLeft = Math.ceil((new Date(p.expiryDate!).getTime() - nowMs) / 86400000);
        return {
          product: p,
          daysLeft,
          valueAtRiskPaise: p.currentStock * p.purchaseCostPaise,
        };
      })
      .filter((x) => x.daysLeft <= 30)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [workspace.products]);

  if (expiring.length === 0) return null;

  const expiredCount = expiring.filter((x) => x.daysLeft < 0).length;
  const totalRiskPaise = expiring.reduce((a, x) => a + x.valueAtRiskPaise, 0);

  return (
    <section className="rounded-3xl border border-amber-300 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/25 p-5 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
            {expiredCount > 0 ? <AlertTriangle className="h-5 w-5" /> : <CalendarClock className="h-5 w-5" />}
          </span>
          <div>
            <h3 className="font-display font-extrabold text-base text-amber-950 dark:text-amber-200">
              Expiry &amp; Clearance Watchlist ({expiring.length})
            </h3>
            <p className="text-xs text-amber-800/90 dark:text-amber-300/80">
              {expiredCount > 0 ? `${expiredCount} already expired · ` : ''}
              Stock cost at risk: <strong className="font-mono">{formatINRFromPaise(totalRiskPaise)}</strong>
            </p>
          </div>
        </div>
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 dark:text-amber-200 hover:underline"
        >
          <span>Manage stock</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {expiring.slice(0, 6).map(({ product, daysLeft, valueAtRiskPaise }) => {
          const isExpired = daysLeft < 0;
          return (
            <Link
              key={product.id}
              to={`/products/${product.id}`}
              className="rounded-2xl bg-white/90 dark:bg-[#13241F] border border-amber-200/80 dark:border-amber-900/70 p-3 flex items-center justify-between gap-3 hover:border-[#059669] transition-colors"
            >
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate text-[#073C32] dark:text-white">{product.name}</p>
                <p className="text-[11px] text-[#64748B]">
                  {product.currentStock} {product.unit} · {formatISTDate(product.expiryDate!, { day: 'numeric', month: 'short' })}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span
                  className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                    isExpired
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : daysLeft <= 7
                        ? 'bg-amber-200 text-amber-950 dark:bg-amber-900/60 dark:text-amber-200'
                        : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                  }`}
                >
                  {isExpired ? `Expired ${Math.abs(daysLeft)}d` : `${daysLeft}d left`}
                </span>
                <p className="text-[10.5px] font-mono text-[#64748B] mt-0.5">{formatINRFromPaise(valueAtRiskPaise)}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
