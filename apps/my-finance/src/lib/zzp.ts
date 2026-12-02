// My Finance · ZZP (Nodalys). Lógica pura, sin red ni DOM (tests en src/lib/zzp.test.ts).
// Datos en hub_records (domain "money"), con la RLS por dueño que ya existe. Sin migraciones:
//   zzp_settings (uno), zzp_invoice, zzp_expense, zzp_hours.
// Criterios fiscales NL (comprobados 1 dic 2026):
//   · BTW por trimestre (aangiftetijdvak kwartaal), declarar y pagar hasta el último día del mes siguiente.
//   · Factuurstelsel: el BTW de una factura cuenta en el trimestre de su fecha de emisión.
//   · Urencriterium: 1.225 h/año y más tiempo en la empresa que en otros trabajos (salvo los
//     primeros 5 años sin haber sido ondernemer). Zelfstandigenaftrek 2026: 1.200 €.
// Nada se inventa: sin datos se devuelve 0/null y la interfaz lo dice.

export const VAT_RATES = [21, 9, 0] as const;
export type VatRate = (typeof VAT_RATES)[number];
export const HOURS_TARGET = 1225;
export const ZELFSTANDIGENAFTREK_2026 = 1200;

export type InvoiceStatus = "draft" | "sent" | "paid" | "cancelled";
export type InvoiceLine = { description: string; quantity: number; unit: string; price: number };
export type Client = { name: string; address?: string; kvk?: string; vat?: string; email?: string };
export type Invoice = {
  number: string;
  client: Client;
  issue_date: string; // YYYY-MM-DD
  due_date: string;
  service_period?: string;
  lines: InvoiceLine[];
  vat_rate: VatRate;
  status: InvoiceStatus;
  paid_date?: string | null;
  notes?: string;
};
export type Expense = {
  date: string;
  supplier: string;
  description: string;
  amount_incl: number;
  vat_rate: VatRate;
  vat_amount: number;
  category: string;
};
export type HoursEntry = { date: string; hours: number; kind: HoursKind; client?: string; note?: string; start?: string; end?: string };
/** Temporizador en marcha (uno como máximo). started_at en ISO UTC. */
export type Timer = { started_at: string; kind: HoursKind; note?: string };
export type HoursKind = "facturable" | "administracion" | "captacion" | "formacion" | "otros";
export const HOURS_KINDS: Record<HoursKind, string> = {
  facturable: "Trabajo para clientes",
  administracion: "Administración",
  captacion: "Captación y ventas",
  formacion: "Formación",
  otros: "Otros",
};
export const EXPENSE_CATEGORIES: Record<string, string> = {
  software: "Software y suscripciones",
  equipo: "Equipo y material",
  transporte: "Transporte y kilómetros",
  telefono: "Teléfono e internet",
  formacion: "Formación",
  marketing: "Web y marketing",
  seguros: "Seguros",
  asesoria: "Asesoría y banco",
  otros: "Otros",
};
export type Settings = {
  business_name: string;
  owner_name: string;
  address: string;
  postal_city: string;
  kvk: string;
  vat_id: string;
  iban: string;
  email: string;
  phone: string;
  invoice_prefix: string;
  payment_days: number;
  ib_reserve_pct: number; // % del beneficio que se aparta para inkomstenbelasting
  started: string; // YYYY-MM-DD
  personal_iban: string; // tu cuenta personal (ING): las transferencias de Knab a ella son retiradas, no gastos
  knab_balance: number | null; // saldo puesto a mano si el extracto no lo trae
  knab_balance_date: string;
  notify?: { btw: boolean; payday: boolean; timer: boolean; invoices: boolean };
};
export const DEFAULT_SETTINGS: Settings = {
  business_name: "",
  owner_name: "",
  address: "",
  postal_city: "",
  kvk: "",
  vat_id: "",
  iban: "",
  email: "",
  phone: "",
  invoice_prefix: "NOD",
  payment_days: 14,
  ib_reserve_pct: 30,
  started: "",
  personal_iban: "",
  knab_balance: null,
  knab_balance_date: "",
};

export const round2 = (n: number) => Math.round(Number(((Number(n) || 0) * 100).toFixed(6))) / 100;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = (s: unknown): s is string => {
  if (typeof s !== "string" || !ISO.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === s;
};
export function addDays(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ---------- Facturas ---------- */
export function invoiceTotals(inv: Pick<Invoice, "lines" | "vat_rate">) {
  const net = round2((inv.lines || []).reduce((s, l) => s + round2((Number(l.quantity) || 0) * (Number(l.price) || 0)), 0));
  const vat = round2((net * (Number(inv.vat_rate) || 0)) / 100);
  return { net, vat, total: round2(net + vat) };
}
/** Estado mostrado: una factura enviada y no cobrada después de su vencimiento está "vencida". */
export function invoiceDisplayStatus(inv: Invoice, today: string): InvoiceStatus | "overdue" {
  if (inv.status === "sent" && isIsoDate(inv.due_date) && inv.due_date < today) return "overdue";
  return inv.status;
}
export const STATUS_LABEL: Record<InvoiceStatus | "overdue", string> = {
  draft: "Borrador",
  sent: "Enviada",
  paid: "Cobrada",
  cancelled: "Anulada",
  overdue: "Vencida",
};
/** Código de cliente para la serie: "Evologix B.V." → "EVO". */
export function clientCode(name: string) {
  const clean = String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(b\.?v\.?|v\.?o\.?f\.?|n\.?v\.?|gmbh|s\.?l\.?|ltd)\b/gi, "")
    .replace(/[^a-z]/gi, "")
    .toUpperCase();
  return (clean || "CLI").slice(0, 3).padEnd(3, "X");
}
/** Siguiente número de la serie PREFIJO-CLIENTE-AÑO-NNN (p. ej. NOD-EVO-2026-002). */
export function nextInvoiceNumber(existing: string[], prefix: string, client: string, year: string) {
  const base = `${(prefix || "NOD").toUpperCase()}-${clientCode(client)}-${year}-`;
  let max = 0;
  for (const n of existing) {
    if (!String(n).startsWith(base)) continue;
    const k = Number(String(n).slice(base.length));
    if (Number.isInteger(k) && k > max) max = k;
  }
  return base + String(max + 1).padStart(3, "0");
}
export type InvoiceInputError = string | null;
export function validateInvoice(inv: Invoice, otherNumbers: string[] = []): InvoiceInputError {
  if (!String(inv.number || "").trim()) return "Falta el número de factura.";
  if (otherNumbers.includes(inv.number.trim())) return "Ese número de factura ya existe.";
  if (!String(inv.client?.name || "").trim()) return "Falta el nombre del cliente.";
  if (!isIsoDate(inv.issue_date)) return "Fecha de factura no válida.";
  if (!isIsoDate(inv.due_date) || inv.due_date < inv.issue_date) return "El vencimiento debe ser igual o posterior a la fecha.";
  if (!VAT_RATES.includes(Number(inv.vat_rate) as VatRate)) return "Tipo de BTW no válido.";
  if (!inv.lines?.length) return "Añade al menos una línea.";
  for (const l of inv.lines) {
    if (!String(l.description || "").trim()) return "Cada línea necesita una descripción.";
    if (!(Number(l.quantity) > 0) || !Number.isFinite(Number(l.price))) return "Cantidad y precio deben ser números válidos.";
  }
  if (inv.status === "paid" && !isIsoDate(inv.paid_date || "")) return "Indica la fecha de cobro.";
  return null;
}

/* ---------- Gastos ---------- */
/** BTW incluido en un importe con IVA: 121 € al 21 % → 21 €. */
export const vatFromGross = (gross: number, rate: number) => round2((Number(gross) * rate) / (100 + rate));
export function validateExpense(e: Expense): InvoiceInputError {
  if (!isIsoDate(e.date)) return "Fecha no válida.";
  if (!String(e.supplier || "").trim()) return "Falta el proveedor.";
  if (!(Number(e.amount_incl) > 0)) return "El importe debe ser mayor que 0.";
  if (!VAT_RATES.includes(Number(e.vat_rate) as VatRate)) return "Tipo de BTW no válido.";
  if (Number(e.vat_amount) < 0 || Number(e.vat_amount) > Number(e.amount_incl)) return "El BTW no puede superar el importe.";
  return null;
}

/* ---------- Trimestres y BTW ---------- */
export type Quarter = { year: number; q: 1 | 2 | 3 | 4 };
export const quarterOf = (iso: string): Quarter => ({ year: Number(iso.slice(0, 4)), q: (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1) as Quarter["q"] });
export const quarterKey = (x: Quarter) => `${x.year}-Q${x.q}`;
export const quarterLabel = (x: Quarter) => `T${x.q} ${x.year}`;
export function quarterRange(x: Quarter) {
  const startMonth = (x.q - 1) * 3 + 1;
  const start = `${x.year}-${String(startMonth).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(x.year, startMonth + 2, 0)).toISOString().slice(0, 10);
  return { start, end };
}
/** Plazo de declaración y pago: último día del mes siguiente al trimestre. */
export function quarterDeadline(x: Quarter) {
  const endMonth = x.q * 3; // 3,6,9,12
  return new Date(Date.UTC(x.year, endMonth + 1, 0)).toISOString().slice(0, 10);
}
export const prevQuarter = (x: Quarter): Quarter => (x.q === 1 ? { year: x.year - 1, q: 4 } : { year: x.year, q: (x.q - 1) as Quarter["q"] });
export const nextQuarter = (x: Quarter): Quarter => (x.q === 4 ? { year: x.year + 1, q: 1 } : { year: x.year, q: (x.q + 1) as Quarter["q"] });
export const sameQuarter = (a: Quarter, b: Quarter) => a.year === b.year && a.q === b.q;

export type VatQuarter = {
  key: string;
  label: string;
  start: string;
  end: string;
  deadline: string;
  output: number; // BTW de tus facturas (te lo pagan, lo debes)
  input: number; // BTW de tus gastos (lo recuperas)
  payable: number; // a pagar (+) o a devolver (−)
  revenue: number; // facturado sin BTW
  invoices: number;
  expenses: number;
  filed: boolean;
  status: "open" | "due" | "late" | "filed" | "empty";
};
const counts = (inv: { status: InvoiceStatus }) => inv.status !== "draft" && inv.status !== "cancelled";
export function vatQuarter(x: Quarter, invoices: Invoice[], expenses: Expense[], filedKeys: string[], today: string): VatQuarter {
  const { start, end } = quarterRange(x);
  const inQ = (d: string) => isIsoDate(d) && d >= start && d <= end;
  const invs = invoices.filter((i) => counts(i) && inQ(i.issue_date));
  const exps = expenses.filter((e) => inQ(e.date));
  const output = round2(invs.reduce((s, i) => s + invoiceTotals(i).vat, 0));
  const input = round2(exps.reduce((s, e) => s + (Number(e.vat_amount) || 0), 0));
  const revenue = round2(invs.reduce((s, i) => s + invoiceTotals(i).net, 0));
  const key = quarterKey(x);
  const deadline = quarterDeadline(x);
  const filed = filedKeys.includes(key);
  const empty = !invs.length && !exps.length;
  const status: VatQuarter["status"] = filed ? "filed" : today <= end ? "open" : today <= deadline ? (empty ? "empty" : "due") : empty ? "empty" : "late";
  return { key, label: quarterLabel(x), start, end, deadline, output, input, payable: round2(output - input), revenue, invoices: invs.length, expenses: exps.length, filed, status };
}
/** Trimestres desde el inicio de actividad (o el primer dato) hasta el actual, el más reciente primero. */
export function vatQuarters(invoices: Invoice[], expenses: Expense[], filedKeys: string[], today: string, started?: string) {
  const dates = [...invoices.filter(counts).map((i) => i.issue_date), ...expenses.map((e) => e.date), started || ""].filter(isIsoDate).sort();
  const last = quarterOf(today);
  let cur = dates.length ? quarterOf(dates[0]!) : last;
  const out: VatQuarter[] = [];
  for (let guard = 0; guard < 80; guard++) {
    out.push(vatQuarter(cur, invoices, expenses, filedKeys, today));
    if (sameQuarter(cur, last)) break;
    cur = nextQuarter(cur);
  }
  return out.reverse();
}

/* ---------- Año, beneficio y reserva ---------- */
export type YearSummary = {
  year: string;
  invoiced: number; // sin BTW, facturas emitidas (no borradores ni anuladas)
  collected: number; // cobrado sin BTW
  outstanding: number; // pendiente de cobro con BTW
  outstandingCount: number;
  overdueCount: number;
  costs: number; // gastos sin BTW
  profit: number;
  ibReserve: number;
  vatOwed: number; // BTW de trimestres no declarados (lo que aún debes a Hacienda)
  reserveTotal: number; // dinero de Nodalys que no es tuyo todavía
  hours: number;
  hoursPace: number; // proyección a fin de año
  byMonth: { month: string; invoiced: number; collected: number; costs: number }[];
};
export function yearSummary(year: string, invoices: Invoice[], expenses: Expense[], hours: HoursEntry[], filedKeys: string[], settings: Pick<Settings, "ib_reserve_pct"> & { started?: string }, today: string): YearSummary {
  const iy = invoices.filter((i) => counts(i) && String(i.issue_date).startsWith(year));
  const ey = expenses.filter((e) => String(e.date).startsWith(year));
  const invoiced = round2(iy.reduce((s, i) => s + invoiceTotals(i).net, 0));
  const collected = round2(iy.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i).net, 0));
  const open = invoices.filter((i) => i.status === "sent");
  const outstanding = round2(open.reduce((s, i) => s + invoiceTotals(i).total, 0));
  const overdueCount = open.filter((i) => invoiceDisplayStatus(i, today) === "overdue").length;
  const costs = round2(ey.reduce((s, e) => s + (Number(e.amount_incl) - Number(e.vat_amount)), 0));
  const profit = round2(invoiced - costs);
  const pct = Math.min(60, Math.max(0, Number(settings.ib_reserve_pct) || 0));
  const ibReserve = round2(Math.max(0, profit) * (pct / 100));
  const vatOwed = round2(
    vatQuarters(invoices, expenses, filedKeys, today)
      .filter((q) => !q.filed)
      .reduce((s, q) => s + q.payable, 0),
  );
  const hy = hours.filter((h) => String(h.date).startsWith(year));
  const totalHours = round2(hy.reduce((s, h) => s + (Number(h.hours) || 0), 0));
  // Ritmo desde el inicio de actividad si empezó este año (no desde el 1 de enero), proyectado al 31 de diciembre.
  const from = isIsoDate(settings.started || "") && String(settings.started).startsWith(year) ? String(settings.started) : `${year}-01-01`;
  const span = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5) + 1);
  const elapsed = today.startsWith(year) ? span(from, today) : span(from, `${year}-12-31`);
  const total = span(from, `${year}-12-31`);
  const byMonth = Array.from({ length: 12 }, (_, k) => {
    const month = `${year}-${String(k + 1).padStart(2, "0")}`;
    const mi = iy.filter((i) => i.issue_date.startsWith(month));
    return {
      month,
      invoiced: round2(mi.reduce((s, i) => s + invoiceTotals(i).net, 0)),
      collected: round2(mi.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i).net, 0)),
      costs: round2(ey.filter((e) => e.date.startsWith(month)).reduce((s, e) => s + (Number(e.amount_incl) - Number(e.vat_amount)), 0)),
    };
  });
  return {
    year,
    invoiced,
    collected,
    outstanding,
    outstandingCount: open.length,
    overdueCount,
    costs,
    profit,
    ibReserve,
    vatOwed: Math.max(0, vatOwed),
    reserveTotal: round2(ibReserve + Math.max(0, vatOwed)),
    hours: totalHours,
    hoursPace: round2((totalHours / elapsed) * total),
    byMonth,
  };
}

/** Horas por semana ISO (lunes) en las últimas n semanas, la más antigua primero. */
export function hoursByWeek(hours: HoursEntry[], today: string, n = 12) {
  const monday = (iso: string) => {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  const end = monday(today);
  const weeks = Array.from({ length: n }, (_, k) => addDays(end, -7 * (n - 1 - k)));
  return weeks.map((w) => ({
    week: w,
    hours: round2(hours.filter((h) => isIsoDate(h.date) && monday(h.date) === w).reduce((s, h) => s + (Number(h.hours) || 0), 0)),
  }));
}

/* ---------- Temporizador ---------- */
export const TIMER_MAX_HOURS = 16;
const TZ = "Europe/Amsterdam";
/** Fecha local (Ámsterdam) YYYY-MM-DD de un instante. */
export function localDate(iso: string) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")}`;
}
/** Hora local (Ámsterdam) HH:MM de un instante. */
export function localTime(iso: string) {
  return new Intl.DateTimeFormat("es-ES", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
/** Convierte fecha y hora locales de Ámsterdam ("2026-12-01", "09:30") a ISO UTC, con horario de verano. */
export function fromLocal(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y!, m! - 1, d!, hh!, mm!);
  // Desfase de Ámsterdam en ese momento (1 h en invierno, 2 h en verano).
  const off = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
  };
  let t = guess - off(guess);
  t = guess - off(t);
  return new Date(t).toISOString();
}
/** Horas entre dos instantes, redondeadas a minutos (2 decimales). */
export function hoursBetween(startIso: string, endIso: string) {
  const ms = Date.parse(endIso) - Date.parse(startIso);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return round2(Math.round(ms / 60000) / 60);
}
/** hh:mm:ss transcurrido para el reloj. */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
/** Registro de horas a partir del temporizador (y de las horas corregidas a mano, si las hay). */
export function entryFromTimer(t: Timer, startIso: string, endIso: string): { entry: HoursEntry | null; error: string | null } {
  const hours = hoursBetween(startIso, endIso);
  if (!(hours > 0)) return { entry: null, error: "La hora de fin debe ser posterior a la de inicio." };
  if (hours > TIMER_MAX_HOURS) return { entry: null, error: `Más de ${TIMER_MAX_HOURS} h seguidas: revisa la hora de inicio o de fin.` };
  if (Date.parse(endIso) > Date.now() + 60000) return { entry: null, error: "La hora de fin no puede estar en el futuro." };
  return { entry: { date: localDate(startIso), hours, kind: t.kind, note: t.note || "", start: startIso, end: endIso }, error: null };
}
