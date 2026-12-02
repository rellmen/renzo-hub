import { useEffect } from "react";
import { ExternalLink, Wallet } from "lucide-react";
import { MY_FINANCE_PATH, isRiseProduction, myFinanceHref } from "@/lib/my-finance";

/**
 * Aviso en las pantallas antiguas de Money. En producción redirige a My Finance;
 * con ?quedarse=1 se queda en Rise (respaldo si My Finance no respondiera).
 */
export function MovedToMyFinance({ from }: { from: keyof typeof MY_FINANCE_PATH }) {
  const href = myFinanceHref(MY_FINANCE_PATH[from] ?? "/");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const stay = new URLSearchParams(window.location.search).has("quedarse");
    if (isRiseProduction() && !stay) window.location.replace(href);
  }, [href]);
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gold/30 bg-gold/[0.06] px-4 py-3 text-sm">
      <Wallet className="h-4 w-4 shrink-0 text-gold" />
      <p className="min-w-0 flex-1"><strong>Money se ha mudado a My Finance.</strong> Esta pantalla queda solo como respaldo.</p>
      <a href={href} className="btn-gold min-h-10 shrink-0 px-4 text-sm"><ExternalLink className="h-4 w-4" />Abrir My Finance</a>
    </div>
  );
}
