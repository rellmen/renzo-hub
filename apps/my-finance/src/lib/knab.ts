// Extracto de Knab (cuenta de Nodalys) en CSV → movimientos normalizados. Solo lectura y validación; no guarda nada.
// Knab exporta CSV con ";" y a veces una primera línea "KNAB EXPORT". Los nombres de columna varían según la versión
// del banco, así que se reconocen por palabras clave y el signo sale de la columna Credit/Debet si existe.
// Si el archivo no se reconoce, el error dice qué columnas encontró (sin inventar datos).
import {invoiceTotals,isIsoDate,round2,type Invoice,type Expense} from "./zzp";

export type BankTx = { date: string; amount: number; counterparty: string; iban: string; description: string; balance: number | null; key: string };
export class KnabError extends Error {}

const COLS: Record<string, string[]> = {
  date: ["transactiedatum", "boekdatum", "datum", "date", "transaction date", "booking date"],
  amount: ["bedrag", "amount", "transactiebedrag"],
  direction: ["creditdebet", "credit/debet", "debet/credit", "af/bij", "af bij", "debit/credit", "cd"],
  counterparty: ["tegenrekeninghouder", "naam tegenrekening", "naam tegenpartij", "tegenpartij", "counterparty name", "counterparty", "naam / omschrijving", "naam"],
  iban: ["tegenrekeningnummer", "tegenrekening", "iban tegenpartij", "counterparty account", "counterparty iban"],
  description: ["omschrijving", "description", "mededelingen", "betalingskenmerk", "referentie"],
  balance: ["saldo na mutatie", "saldo na transactie", "saldo", "balance", "resulting balance"],
};
const norm = (s: string) => s.replace(/^﻿/, "").trim().replace(/^"|"$/g, "").toLowerCase();

function split(line: string, sep: string) {
  const out: string[] = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}
export function amountOf(text: string): number | null {
  const s = String(text ?? "").trim().replace(/\s|€|EUR/gi, "");
  if (!/^[+-]?[\d.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
  // El separador decimal es el último que aparece; el otro es de miles.
  const normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? round2(n) : null;
}
export function dateOf(text: string): string | null {
  const s = String(text ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/) || s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) { const iso = `${m[1]}-${m[2]}-${m[3]}`; return isIsoDate(iso) ? iso : null; }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) { const iso = `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`; return isIsoDate(iso) ? iso : null; }
  return null;
}

export function parseKnabCsv(text: string): { rows: BankTx[]; from: string; to: string } {
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw new KnabError("El archivo está vacío.");
  // Busca la fila de cabecera entre las 5 primeras (Knab puede empezar con "KNAB EXPORT").
  let headerAt = -1, sep = ";", idx: Record<string, number> = {};
  for (let i = 0; i < Math.min(5, lines.length) && headerAt < 0; i++) {
    for (const s of [";", ",", "\t"]) {
      const cells = split(lines[i]!, s).map(norm);
      const found: Record<string, number> = {};
      for (const [key, names] of Object.entries(COLS)) {
        // Primero coincidencia exacta; si no, la primera cabecera que contenga el nombre.
        let k = cells.findIndex((c) => names.includes(c));
        if (k < 0) k = cells.findIndex((c) => names.some((n) => n.length > 3 && c.includes(n)));
        if (k >= 0 && !Object.values(found).includes(k)) found[key] = k;
      }
      if (found.date !== undefined && found.amount !== undefined) { headerAt = i; sep = s; idx = found; break; }
    }
  }
  if (headerAt < 0) throw new KnabError(`No reconozco las columnas de este archivo. Primera línea: «${lines[0]!.slice(0, 120)}». Descarga el extracto de Knab en formato CSV.`);
  if (lines.length - headerAt - 1 > 5000) throw new KnabError("Demasiadas filas (máximo 5.000). Exporta un periodo más corto.");
  const rows: BankTx[] = []; const seen = new Map<string, number>();
  for (let i = headerAt + 1; i < lines.length; i++) {
    const c = split(lines[i]!, sep);
    const date = dateOf(c[idx.date!] || "");
    let amount = amountOf(c[idx.amount!] || "");
    if (!date || amount == null) throw new KnabError(`Fila ${i + 1}: fecha o importe no válidos.`);
    if (idx.direction !== undefined) {
      const d = norm(c[idx.direction] || "");
      if (/^(d|debet|debit|af)$/.test(d)) amount = -Math.abs(amount);
      else if (/^(c|credit|bij)$/.test(d)) amount = Math.abs(amount);
    }
    const counterparty = (idx.counterparty !== undefined ? c[idx.counterparty] : "") || "";
    const iban = ((idx.iban !== undefined ? c[idx.iban] : "") || "").replace(/\s/g, "").toUpperCase();
    const description = ((idx.description !== undefined ? c[idx.description] : "") || "").slice(0, 300);
    const balance = idx.balance !== undefined ? amountOf(c[idx.balance] || "") : null;
    const base = [date, amount.toFixed(2), counterparty.toLowerCase(), iban, description.toLowerCase()].join("|");
    const n = (seen.get(base) || 0) + 1; seen.set(base, n);
    rows.push({ date, amount, counterparty, iban, description, balance, key: `${base}|${n}` });
  }
  if (!rows.length) throw new KnabError("El archivo no tiene movimientos.");
  const dates = rows.map((r) => r.date).sort();
  return { rows, from: dates[0]!, to: dates.at(-1)! };
}

/* ---------- Emparejar con facturas, gastos y retiradas ---------- */
const words = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\b(b\.?v\.?|v\.?o\.?f\.?|n\.?v\.?)\b/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const sameParty = (a: string, b: string) => { const A = new Set(words(a)); return words(b).some((w) => A.has(w)); };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

export type TxLabel =
  | { kind: "invoice"; number: string; state: "paid" | "suggest" }
  | { kind: "expense"; state: "registered" }
  | { kind: "own"; }
  | { kind: "tax" }
  | { kind: "none" };

/** Clasifica un movimiento: cobro de una factura (ya cobrada o sugerida), gasto ya registrado, retirada a tu cuenta, pago a Hacienda o sin revisar. */
export function labelTx(tx: BankTx, invoices: Invoice[], expenses: Expense[], ownIbans: string[], ownName: string): TxLabel {
  if (tx.amount > 0) {
    const open = invoices.filter((i) => i.status === "sent" || i.status === "paid");
    const byNumber = open.find((i) => tx.description.toUpperCase().includes(i.number.toUpperCase()));
    const byAmount = open.filter((i) => Math.abs(invoiceTotals(i).total - tx.amount) <= 0.05 && daysBetween(i.issue_date, tx.date) >= -3 && daysBetween(i.issue_date, tx.date) <= 120);
    const hit = byNumber || byAmount.find((i) => sameParty(i.client.name, tx.counterparty)) || (byAmount.length === 1 ? byAmount[0] : undefined);
    if (hit && Math.abs(invoiceTotals(hit).total - tx.amount) <= 0.05) return { kind: "invoice", number: hit.number, state: hit.status === "paid" ? "paid" : "suggest" };
  }
  if (tx.amount < 0) {
    if (/belastingdienst/i.test(tx.counterparty + " " + tx.description)) return { kind: "tax" };
    if ((tx.iban && ownIbans.map((x) => x.replace(/\s/g, "").toUpperCase()).includes(tx.iban)) || (ownName && sameParty(ownName, tx.counterparty) && words(ownName).length > 1 && words(tx.counterparty).filter((w) => words(ownName).includes(w)).length >= 2)) return { kind: "own" };
    if (expenses.some((e) => Math.abs(e.amount_incl + tx.amount) <= 0.05 && Math.abs(daysBetween(e.date, tx.date)) <= 7)) return { kind: "expense", state: "registered" };
  }
  return { kind: "none" };
}

/** Saldo de Knab: el último saldo que traiga el extracto, si lo trae. */
export function lastBalance(rows: { date: string; balance: number | null }[]) {
  const withBal = rows.filter((r) => r.balance != null).sort((a, b) => a.date.localeCompare(b.date));
  const last = withBal.at(-1);
  return last ? { amount: last.balance as number, date: last.date } : null;
}
