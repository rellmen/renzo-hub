// Money se ha mudado a My Finance (decisión de Renzo, 02-12-2026, opción A).
// Rise conserva las rutas antiguas (/dinero, /gastos, /nominas) solo como redirección y respaldo.
import { backendEnvironmentForHost } from "./nocturne-environment.mjs";

export const MY_FINANCE_PRODUCTION = "https://rise-my-finance.vercel.app";
export const MY_FINANCE_STAGING = "https://rise-my-finance-git-staging-renzojesus99-1996.vercel.app";

/** Ruta equivalente en My Finance para cada pantalla antigua de Money. */
export const MY_FINANCE_PATH: Record<string, string> = {
  "/dinero": "/",
  "/gastos": "/movimientos",
  "/nominas": "/ingresos?t=nominas",
};

function host(): string { return typeof window === "undefined" ? "" : window.location.hostname; }

export function isRiseProduction(hostname = host()): boolean {
  return backendEnvironmentForHost(hostname) === "production";
}

/** Enlace a My Finance del mismo entorno: producción con producción, pruebas con pruebas. */
export function myFinanceHref(path = "/", hostname = host()): string {
  const base = isRiseProduction(hostname) ? MY_FINANCE_PRODUCTION : MY_FINANCE_STAGING;
  return base + (path.startsWith("/") ? path : "/" + path);
}
