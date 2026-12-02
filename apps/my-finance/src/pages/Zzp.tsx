import {useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {CheckCircle2,Clock,Download,FilePlus2,Pencil,Plus,Receipt,Trash2,Building2,Send,Ban} from "lucide-react";
import {useSession,useZzp} from "~/hooks/data";
import {Badge,Card,Empty,Kpi,Loading,Notice,PageTitle,Progress,Segmented,Sheet,Tabs,useTab} from "~/components/ui";
import {Bars,CumulativeLine,Legend,PairBars} from "~/components/charts";
import {cn,dayLong,dayShort,daysUntil,euro,monthShort,todayAms} from "~/lib/format";
import {addDays,DEFAULT_SETTINGS,EXPENSE_CATEGORIES,HOURS_KINDS,HOURS_TARGET,invoiceDisplayStatus,invoiceTotals,nextInvoiceNumber,quarterOf,round2,STATUS_LABEL,
  validateExpense,validateInvoice,vatFromGross,vatQuarters,yearSummary,hoursByWeek,ZELFSTANDIGENAFTREK_2026,
  type Expense,type HoursEntry,type HoursKind,type Invoice,type InvoiceLine,type InvoiceStatus,type VatRate} from "~/lib/zzp";
import {deleteZzp,markVatFiled,saveZzp,type Row,type ZzpData} from "~/lib/zzp-records";
import {downloadInvoice} from "~/lib/invoice-pdf";
import {annualData,downloadAnnualReport} from "~/lib/annual-report";
import {FileDown} from "lucide-react";
import {TimerCard} from "~/components/TimerCard";
import {Banco,knabBalance,pendingSuggestions} from "~/pages/ZzpBanco";
import {fromLocal,hoursBetween,localTime} from "~/lib/zzp";

const TAB_IDS=["resumen","facturas","gastos","banco","btw","horas"] as const;
const statusTone=(s:InvoiceStatus|"overdue")=>s==="paid"?"good":s==="overdue"?"bad":s==="sent"?"info":s==="cancelled"?"neutral":"warn";

function useZzpMutation(){
  const {uid}=useSession();const qc=useQueryClient();
  return (fn:()=>Promise<unknown>)=>fn().then(()=>qc.invalidateQueries({queryKey:["zzp",uid]}));
}

export function Zzp(){
  const [tab,setTab]=useTab(TAB_IDS,"resumen");
  const zzp=useZzp();
  const today=todayAms();
  const d=zzp.data;
  const s=d?.settings?.payload||DEFAULT_SETTINGS;
  const derived=useMemo(()=>{
    if(!d)return null;
    const inv=d.invoices.map(r=>r.payload),exp=d.expenses.map(r=>r.payload),hrs=d.hours.map(r=>r.payload),filed=d.filings.map(r=>r.payload.quarter);
    return {inv,exp,hrs,filed,year:yearSummary(today.slice(0,4),inv,exp,hrs,filed,s,today),quarters:vatQuarters(inv,exp,filed,today,s.started)};
  },[d,today,s]);
  const overdue=d?.invoices.filter(r=>invoiceDisplayStatus(r.payload,today)==="overdue").length||0;
  const bankPending=useMemo(()=>d?pendingSuggestions(d).length:0,[d]);
  return <div className="space-y-4">
    <PageTitle eyebrow="ZZP · Nodalys" title={s.business_name||"Tu empresa"} subtitle="Facturas, gastos, BTW trimestral, reserva de impuestos y horas. Solo el dinero: clientes y ventas siguen en Nodalys."/>
    <Tabs label="Apartados ZZP" value={tab} onChange={setTab} tabs={[{id:"resumen",label:"Resumen"},{id:"facturas",label:"Facturas",badge:overdue||null},{id:"gastos",label:"Gastos"},{id:"banco",label:"Banco",badge:bankPending||null},{id:"btw",label:"BTW"},{id:"horas",label:"Horas"}]}/>
    {zzp.isLoading&&<Loading/>}
    {zzp.error&&<Notice tone="error">No se pudieron cargar tus datos ZZP.</Notice>}
    {d&&!d.settings&&<Notice tone="warn">Completa los datos de tu empresa (KVK, btw-id, IBAN) en <Link to="/ajustes" className="text-gold underline">Ajustes</Link> para que tus facturas en PDF salgan completas.</Notice>}
    {d&&derived&&<>
      {(tab==="resumen"||tab==="horas")&&<TimerCard compact={tab==="resumen"}/>}
      {tab==="resumen"&&<Resumen d={d} x={derived} setTab={setTab}/>}
      {tab==="facturas"&&<Facturas d={d}/>}
      {tab==="gastos"&&<Gastos d={d}/>}
      {tab==="banco"&&<Banco d={d}/>}
      {tab==="btw"&&<Btw d={d} quarters={derived.quarters}/>}
      {tab==="horas"&&<Horas d={d} year={derived.year}/>}
    </>}
  </div>;
}

function Resumen({d,x,setTab}:{d:ZzpData;x:{year:ReturnType<typeof yearSummary>;quarters:ReturnType<typeof vatQuarters>};setTab:(t:any)=>void}){
  const today=todayAms();const y=x.year;const q=x.quarters[0]!;
  const empty=!d.invoices.length&&!d.expenses.length;
  if(empty)return <Empty icon={<Building2 className="h-5 w-5"/>} title="Empieza con tu primera factura"
    text="Registra la factura que ya emitiste (NOD-EVO-2026-001) o crea una nueva. Con eso verás el BTW del trimestre y cuánto apartar."
    action={<button type="button" className="btn-gold" onClick={()=>setTab("facturas")}><FilePlus2 className="h-4 w-4"/>Ir a facturas</button>}/>;
  const months=y.byMonth.filter(m=>m.month<=today.slice(0,7)).slice(-8).map(m=>({key:m.month,label:monthShort(m.month),a:m.invoiced,b:m.costs}));
  const left=daysUntil(today,q.deadline);
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Kpi label={`Facturado ${y.year}`} value={euro(y.invoiced,false)} hint={`Cobrado ${euro(y.collected,false)} · sin BTW`}/>
      <Kpi label="Beneficio" value={euro(y.profit,false)} hint={`Gastos ${euro(y.costs,false)}`} tone={y.profit>=0?"good":"bad"}/>
      <Kpi label="Por cobrar" value={euro(y.outstanding,false)} hint={y.overdueCount?`${y.overdueCount} vencida(s)`:`${y.outstandingCount} factura(s)`} tone={y.overdueCount?"bad":"muted"}/>
      <Kpi label="Apartar" value={euro(y.reserveTotal,false)} hint="BTW + impuesto renta" tone="warn"/>
    </div>
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card eyebrow={y.year} title="Facturado y gastos por mes" action={<Legend items={[{color:"var(--series-3)",label:"Facturado"},{color:"var(--series-2)",label:"Gastos"}]}/>}>
        <PairBars data={months} a={{label:"Facturado",color:"var(--series-3)"}} b={{label:"Gastos",color:"var(--series-2)"}} height={210}/>
        <p className="mt-2 text-xs text-muted-foreground">Importes sin BTW. Las facturas en borrador o anuladas no cuentan.</p>
      </Card>
      <Card eyebrow="No es tuyo todavía" title="Lo que tienes que apartar">
        <div className="space-y-4">
          <div><div className="flex justify-between text-sm"><span>BTW pendiente de declarar</span><span className="tabular font-semibold">{euro(y.vatOwed)}</span></div>
            <p className="text-xs text-muted-foreground">Lo cobras a tus clientes, pero es de Hacienda.</p></div>
          <div><div className="flex justify-between text-sm"><span>Reserva impuesto renta ({d.settings?.payload.ib_reserve_pct??30} %)</span><span className="tabular font-semibold">{euro(y.ibReserve)}</span></div>
            <p className="text-xs text-muted-foreground">Sobre el beneficio. Tu sueldo de DHL ya ocupa los tramos bajos, así que este dinero tributa a tu tipo marginal. Ajusta el % con tu asesor.</p></div>
          <div className="rounded-xl border border-gold/35 bg-gold/[0.06] p-3"><div className="flex justify-between text-sm font-semibold"><span>Total a apartar</span><span className="tabular">{euro(y.reserveTotal)}</span></div>
            <p className="mt-1 text-xs text-muted-foreground">Déjalo en la cuenta de Nodalys (Knab) y no lo gastes.</p></div>
          {(()=>{const b=knabBalance(d);if(!b)return <p className="text-xs text-muted-foreground">Importa el extracto de Knab (pestaña Banco) para comparar con tu saldo.</p>;
            const free=round2(b.amount-y.reserveTotal);
            return <div className="space-y-1 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Saldo en Knab ({dayShort(b.date)})</span><span className="tabular">{euro(b.amount)}</span></div>
              <div className="flex justify-between font-semibold"><span>{free>=0?"Libre para ti":"Te falta apartar"}</span><span className={`tabular ${free<0?"text-[color:var(--status-critical)]":"text-[color:var(--status-good)]"}`}>{euro(Math.abs(free))}</span></div></div>;})()}
        </div>
      </Card>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      <Card eyebrow={`BTW ${q.label}`} title={q.payable>=0?`A pagar ${euro(q.payable)}`:`A devolver ${euro(-q.payable)}`}
        action={<Badge tone={q.status==="filed"?"good":q.status==="late"?"bad":left<=14?"warn":"info"}>{q.status==="filed"?"Declarado":q.status==="late"?"Fuera de plazo":`Plazo ${dayShort(q.deadline)}`}</Badge>}>
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">BTW de tus facturas</dt><dd className="tabular">{euro(q.output)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">BTW de tus gastos</dt><dd className="tabular">− {euro(q.input)}</dd></div>
        </dl>
        <button type="button" className="mt-3 text-xs text-gold underline" onClick={()=>setTab("btw")}>Ver todos los trimestres</button>
      </Card>
      <Card eyebrow="Urencriterium" title={`${Math.round(y.hours)} de ${HOURS_TARGET} h`} action={<Badge tone={y.hoursPace>=HOURS_TARGET?"good":"warn"}>{y.hoursPace>=HOURS_TARGET?"En ritmo":"Por debajo"}</Badge>}>
        <Progress value={y.hours} max={HOURS_TARGET} tone={y.hoursPace>=HOURS_TARGET?"good":"warn"} label="Horas del año"/>
        <p className="mt-2 text-xs text-muted-foreground">Ritmo actual: {Math.round(y.hoursPace)} h al año. Sin llegar a {HOURS_TARGET} h no hay zelfstandigenaftrek ({euro(ZELFSTANDIGENAFTREK_2026,false)} en 2026). La app no la descuenta.</p>
        <button type="button" className="mt-2 text-xs text-gold underline" onClick={()=>setTab("horas")}>Registrar horas</button>
      </Card>
    </div>
    <AnnualReport d={d}/>
  </div>;
}

function AnnualReport({d}:{d:ZzpData}){
  const today=todayAms();
  const years=[...new Set([...d.invoices.map(r=>r.payload.issue_date.slice(0,4)),...d.expenses.map(r=>r.payload.date.slice(0,4)),today.slice(0,4)])].sort().reverse();
  // En enero-abril lo normal es preparar el año anterior.
  const [year,setYear]=useState(()=>Number(today.slice(5,7))<=4&&years.includes(String(Number(today.slice(0,4))-1))?String(Number(today.slice(0,4))-1):years[0]!);
  const [busy,setBusy]=useState(false);const [err,setErr]=useState("");
  const s=d.settings?.payload||DEFAULT_SETTINGS;
  const data=useMemo(()=>annualData(year,{invoices:d.invoices.map(r=>r.payload),expenses:d.expenses.map(r=>r.payload),hours:d.hours.map(r=>r.payload),
    filings:d.filings.map(r=>r.payload.quarter),bank:d.bank.map(r=>r.payload),settings:s,today}),[d,year,s,today]);
  return <Card eyebrow="Aangifte inkomstenbelasting" title="Informe anual en PDF"
    action={<select aria-label="Año" className="field min-h-9 w-auto text-xs" value={year} onChange={e=>setYear(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select>}>
    <p className="text-sm text-muted-foreground">Resumen del año, facturas, gastos por categoría, BTW de cada trimestre, horas y cuenta de Knab. Para tu declaración o para tu asesor.</p>
    <div className="mt-3 grid grid-cols-3 gap-2"><Kpi label="Ventas" value={euro(data.summary.invoiced,false)}/><Kpi label="Gastos" value={euro(data.summary.costs,false)}/><Kpi label="Beneficio" value={euro(data.summary.profit,false)}/></div>
    {Number(year)===Number(today.slice(0,4))&&<p className="mt-2 text-xs text-[color:var(--status-warning)]">El año {year} aún no ha terminado: el informe saldrá incompleto.</p>}
    {err&&<Notice tone="error" className="mt-3">{err}</Notice>}
    <button type="button" className="btn-gold mt-3" disabled={busy} onClick={()=>{setBusy(true);setErr("");downloadAnnualReport(data,s,today).catch(()=>setErr("No se pudo generar el PDF.")).finally(()=>setBusy(false));}}>
      <FileDown className="h-4 w-4"/>{busy?"Generando…":`Descargar informe ${year}`}</button>
  </Card>;
}

/* ---------------- Facturas ---------------- */
type Filter="todas"|"pendientes"|"cobradas"|"borradores";
function Facturas({d}:{d:ZzpData}){
  const {client,uid}=useSession();const run=useZzpMutation();
  const today=todayAms();
  const [filter,setFilter]=useState<Filter>("todas");
  const [editing,setEditing]=useState<Row<Invoice>|null|"new">(null);
  const [paying,setPaying]=useState<Row<Invoice>|null>(null);
  const [err,setErr]=useState("");const [ok,setOk]=useState("");
  const s=d.settings?.payload||DEFAULT_SETTINGS;
  const list=d.invoices.filter(r=>{const st=invoiceDisplayStatus(r.payload,today);
    return filter==="todas"||(filter==="pendientes"&&(st==="sent"||st==="overdue"))||(filter==="cobradas"&&st==="paid")||(filter==="borradores"&&st==="draft");})
    .sort((a,b)=>b.payload.issue_date.localeCompare(a.payload.issue_date)||b.payload.number.localeCompare(a.payload.number));
  const act=(fn:()=>Promise<unknown>,msg:string)=>{setErr("");setOk("");run(fn).then(()=>setOk(msg)).catch(e=>setErr(e instanceof Error?e.message:"No se pudo guardar."));};
  const setStatus=(r:Row<Invoice>,status:InvoiceStatus,paid_date?:string)=>act(()=>saveZzp(client!,uid,"zzp_invoice",{...r.payload,status,paid_date:paid_date??(status==="paid"?r.payload.paid_date:null)},r),
    status==="paid"?`${r.payload.number} marcada como cobrada.`:status==="sent"?`${r.payload.number} marcada como enviada.`:`${r.payload.number} anulada.`);
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Segmented label="Filtrar facturas" value={filter} onChange={setFilter} options={[{id:"todas",label:"Todas"},{id:"pendientes",label:"Por cobrar"},{id:"cobradas",label:"Cobradas"},{id:"borradores",label:"Borradores"}]}/>
      <button type="button" className="btn-gold" onClick={()=>setEditing("new")}><Plus className="h-4 w-4"/>Nueva factura</button>
    </div>
    {ok&&<Notice tone="ok">{ok}</Notice>}{err&&<Notice tone="error">{err}</Notice>}
    {!list.length?<Empty icon={<Receipt className="h-5 w-5"/>} title={d.invoices.length?"Nada en este filtro":"Sin facturas"} text={d.invoices.length?"Prueba con otro filtro.":"Crea tu primera factura o registra una que ya enviaste."}/>
    :<ul className="space-y-2">{list.map(r=>{const p=r.payload,t=invoiceTotals(p),st=invoiceDisplayStatus(p,today);
      return <li key={r.id} className="surface p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{p.number}</span><Badge tone={statusTone(st)}>{STATUS_LABEL[st]}</Badge></div>
            <p className="truncate text-sm text-muted-foreground">{p.client.name} · {dayShort(p.issue_date)}{st==="paid"&&p.paid_date?` · cobrada ${dayShort(p.paid_date)}`:st==="sent"||st==="overdue"?` · vence ${dayShort(p.due_date)}`:""}</p>
          </div>
          <div className="text-right"><div className="tabular text-lg font-semibold">{euro(t.total)}</div><div className="text-[11px] text-muted-foreground">{euro(t.net)} + {euro(t.vat)} BTW</div></div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>void downloadInvoice(p,s).catch(()=>setErr("No se pudo generar el PDF."))}><Download className="h-3.5 w-3.5"/>PDF</button>
          {p.status!=="cancelled"&&<button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>setEditing(r)}><Pencil className="h-3.5 w-3.5"/>Editar</button>}
          {p.status==="draft"&&<button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>setStatus(r,"sent")}><Send className="h-3.5 w-3.5"/>Marcar enviada</button>}
          {p.status==="sent"&&<button type="button" className="btn-gold min-h-9 px-3 text-xs" onClick={()=>setPaying(r)}><CheckCircle2 className="h-3.5 w-3.5"/>Cobrada</button>}
          {(p.status==="sent"||p.status==="paid")&&<button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>{if(confirm(`¿Anular ${p.number}? Se conserva en la serie como anulada.`))setStatus(r,"cancelled");}}><Ban className="h-3.5 w-3.5"/>Anular</button>}
          {p.status==="draft"&&<button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>{if(confirm(`¿Borrar el borrador ${p.number}?`))act(()=>deleteZzp(client!,uid,r as Row<unknown>),"Borrador eliminado.");}}><Trash2 className="h-3.5 w-3.5"/>Borrar</button>}
        </div>
      </li>;})}</ul>}
    <InvoiceSheet d={d} editing={editing} onClose={()=>setEditing(null)} onSaved={m=>{setEditing(null);setOk(m);}}/>
    <PaidSheet row={paying} onClose={()=>setPaying(null)} onConfirm={date=>{const r=paying!;setPaying(null);setStatus(r,"paid",date);}}/>
  </div>;
}

function PaidSheet({row,onClose,onConfirm}:{row:Row<Invoice>|null;onClose:()=>void;onConfirm:(d:string)=>void}){
  const [date,setDate]=useState(todayAms());
  return <Sheet open={!!row} onClose={onClose} title="Marcar como cobrada">
    {row&&<div className="space-y-4"><p className="text-sm text-muted-foreground">{row.payload.number} · {euro(invoiceTotals(row.payload).total)}</p>
      <label className="block"><span className="label">Fecha de cobro</span><input type="date" className="field" value={date} max={todayAms()} onChange={e=>setDate(e.target.value)}/></label>
      <button type="button" className="btn-gold w-full" disabled={!date} onClick={()=>onConfirm(date)}>Guardar</button></div>}
  </Sheet>;
}

const emptyLine=():InvoiceLine=>({description:"",quantity:1,unit:"uur",price:0});
function InvoiceSheet({d,editing,onClose,onSaved}:{d:ZzpData;editing:Row<Invoice>|null|"new";onClose:()=>void;onSaved:(m:string)=>void}){
  const open=editing!==null;
  return <Sheet open={open} onClose={onClose} title={editing==="new"?"Nueva factura":"Editar factura"}>
    {open&&<InvoiceForm key={editing==="new"?"new":editing!.id} d={d} original={editing==="new"?null:editing} onSaved={onSaved}/>}
  </Sheet>;
}
function InvoiceForm({d,original,onSaved}:{d:ZzpData;original:Row<Invoice>|null;onSaved:(m:string)=>void}){
  const {client,uid}=useSession();const run=useZzpMutation();
  const s=d.settings?.payload||DEFAULT_SETTINGS;const today=todayAms();
  const clients=useMemo(()=>{const m=new Map<string,Invoice["client"]>();for(const r of d.invoices)m.set(r.payload.client.name,r.payload.client);return [...m.values()];},[d.invoices]);
  const numbers=d.invoices.filter(r=>r.id!==original?.id).map(r=>r.payload.number);
  const [inv,setInv]=useState<Invoice>(()=>original?.payload||{number:"",client:{name:""},issue_date:today,due_date:addDays(today,s.payment_days||14),lines:[emptyLine()],vat_rate:21,status:"draft",paid_date:null});
  const [autoNumber,setAutoNumber]=useState(!original);
  const [err,setErr]=useState("");
  const set=(patch:Partial<Invoice>)=>setInv(v=>{const next={...v,...patch};
    if(autoNumber&&(patch.client||patch.issue_date))next.number=next.client.name?nextInvoiceNumber(numbers,s.invoice_prefix,next.client.name,next.issue_date.slice(0,4)):"";
    return next;});
  const setClient=(name:string)=>{const known=clients.find(c=>c.name===name);set({client:known?{...known}:{...inv.client,name}});};
  const setLine=(i:number,patch:Partial<InvoiceLine>)=>setInv(v=>({...v,lines:v.lines.map((l,k)=>k===i?{...l,...patch}:l)}));
  const t=invoiceTotals(inv);
  const save=useMutation({mutationFn:async()=>{
    const clean:Invoice={...inv,number:inv.number.trim(),client:{...inv.client,name:inv.client.name.trim()},lines:inv.lines.map(l=>({...l,quantity:Number(l.quantity),price:Number(l.price)})),vat_rate:Number(inv.vat_rate) as VatRate,
      paid_date:inv.status==="paid"?inv.paid_date:null};
    const e=validateInvoice(clean,numbers);if(e)throw Error(e);
    await run(()=>saveZzp(client!,uid,"zzp_invoice",clean,original));return clean.number;
  },onSuccess:n=>onSaved(`Factura ${n} guardada.`),onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  return <form className="space-y-4" onSubmit={e=>{e.preventDefault();setErr("");save.mutate();}}>
    <fieldset className="space-y-3"><legend className="eyebrow mb-1">Cliente</legend>
      <label className="block"><span className="label">Nombre</span><input className="field" list="zzp-clients" required value={inv.client.name} onChange={e=>setClient(e.target.value)} placeholder="Empresa B.V."/>
        <datalist id="zzp-clients">{clients.map(c=><option key={c.name} value={c.name}/>)}</datalist></label>
      <label className="block"><span className="label">Dirección</span><input className="field" value={inv.client.address||""} onChange={e=>set({client:{...inv.client,address:e.target.value}})} placeholder="Calle 1, 1234 AB Ciudad"/></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">KVK (opcional)</span><input className="field" value={inv.client.kvk||""} onChange={e=>set({client:{...inv.client,kvk:e.target.value}})}/></label>
        <label className="block"><span className="label">Btw-id (opcional)</span><input className="field" value={inv.client.vat||""} onChange={e=>set({client:{...inv.client,vat:e.target.value}})}/></label>
      </div>
    </fieldset>
    <fieldset className="space-y-3"><legend className="eyebrow mb-1">Factura</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block sm:col-span-1"><span className="label">Número {autoNumber&&"(automático)"}</span><input className="field" required value={inv.number} onChange={e=>{setAutoNumber(false);setInv(v=>({...v,number:e.target.value}));}}/></label>
        <label className="block"><span className="label">Fecha</span><input type="date" className="field" required value={inv.issue_date} onChange={e=>set({issue_date:e.target.value,due_date:addDays(e.target.value,s.payment_days||14)})}/></label>
        <label className="block"><span className="label">Vence</span><input type="date" className="field" required value={inv.due_date} onChange={e=>set({due_date:e.target.value})}/></label>
      </div>
      <label className="block"><span className="label">Periodo del servicio (opcional)</span><input className="field" value={inv.service_period||""} onChange={e=>set({service_period:e.target.value})} placeholder="Semana 48, 2026"/></label>
    </fieldset>
    <fieldset className="space-y-2"><legend className="eyebrow mb-1">Líneas</legend>
      {inv.lines.map((l,i)=><div key={i} className="rounded-xl border border-hairline p-3">
        <div className="flex gap-2"><input className="field flex-1" aria-label="Descripción" placeholder="Descripción del servicio" value={l.description} onChange={e=>setLine(i,{description:e.target.value})}/>
          {inv.lines.length>1&&<button type="button" className="icon-btn" aria-label="Quitar línea" onClick={()=>setInv(v=>({...v,lines:v.lines.filter((_,k)=>k!==i)}))}><Trash2 className="h-4 w-4"/></button>}</div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <label><span className="label">Cantidad</span><input className="field" type="number" inputMode="decimal" step="0.01" min="0" value={l.quantity} onChange={e=>setLine(i,{quantity:Number(e.target.value)})}/></label>
          <label><span className="label">Unidad</span><input className="field" value={l.unit} onChange={e=>setLine(i,{unit:e.target.value})}/></label>
          <label><span className="label">Precio €</span><input className="field" type="number" inputMode="decimal" step="0.01" value={l.price} onChange={e=>setLine(i,{price:Number(e.target.value)})}/></label>
        </div>
      </div>)}
      <button type="button" className="btn-ghost" onClick={()=>setInv(v=>({...v,lines:[...v.lines,emptyLine()]}))}><Plus className="h-4 w-4"/>Añadir línea</button>
    </fieldset>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block"><span className="label">BTW</span><select className="field" value={inv.vat_rate} onChange={e=>set({vat_rate:Number(e.target.value) as VatRate})}>
        <option value={21}>21 % (general)</option><option value={9}>9 % (reducido)</option><option value={0}>0 %</option></select></label>
      <label className="block"><span className="label">Estado</span><select className="field" value={inv.status} onChange={e=>set({status:e.target.value as InvoiceStatus,paid_date:e.target.value==="paid"?(inv.paid_date||today):null})}>
        <option value="draft">Borrador</option><option value="sent">Enviada</option><option value="paid">Cobrada</option></select></label>
      {inv.status==="paid"&&<label className="block"><span className="label">Fecha de cobro</span><input type="date" className="field" value={inv.paid_date||""} onChange={e=>set({paid_date:e.target.value})}/></label>}
    </div>
    <label className="block"><span className="label">Nota en la factura (opcional)</span><textarea className="field" value={inv.notes||""} onChange={e=>set({notes:e.target.value})}/></label>
    <div className="rounded-xl border border-gold/35 bg-gold/[0.05] p-3 text-sm">
      <div className="flex justify-between"><span className="text-muted-foreground">Base</span><span className="tabular">{euro(t.net)}</span></div>
      <div className="flex justify-between"><span className="text-muted-foreground">BTW {inv.vat_rate} %</span><span className="tabular">{euro(t.vat)}</span></div>
      <div className="mt-1 flex justify-between font-semibold"><span>Total</span><span className="tabular">{euro(t.total)}</span></div>
    </div>
    {err&&<Notice tone="error">{err}</Notice>}
    <button type="submit" className="btn-gold w-full" disabled={save.isPending}>{save.isPending?"Guardando…":"Guardar factura"}</button>
  </form>;
}

/* ---------------- Gastos ---------------- */
function Gastos({d}:{d:ZzpData}){
  const {client,uid}=useSession();const run=useZzpMutation();
  const [editing,setEditing]=useState<Row<Expense>|null|"new">(null);
  const [err,setErr]=useState("");
  const list=[...d.expenses].sort((a,b)=>b.payload.date.localeCompare(a.payload.date));
  const byCat=Object.entries(list.reduce<Record<string,number>>((m,r)=>{m[r.payload.category]=round2((m[r.payload.category]||0)+r.payload.amount_incl-r.payload.vat_amount);return m;},{}))
    .sort((a,b)=>b[1]-a[1]).map(([k,v],i)=>({key:k,label:(EXPENSE_CATEGORIES[k]||k).split(" ")[0]!,v,note:EXPENSE_CATEGORIES[k]||k,color:"var(--series-2)"}));
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2"><p className="text-sm text-muted-foreground">Gastos de la empresa con su BTW: lo recuperas en la declaración del trimestre.</p>
      <button type="button" className="btn-gold shrink-0" onClick={()=>setEditing("new")}><Plus className="h-4 w-4"/>Gasto</button></div>
    {err&&<Notice tone="error">{err}</Notice>}
    {byCat.length>0&&<Card eyebrow="Total sin BTW" title="Por categoría"><Bars data={byCat} label="Gasto" height={180}/></Card>}
    {!list.length?<Empty icon={<Receipt className="h-5 w-5"/>} title="Sin gastos" text="Software, teléfono, material, kilómetros… Todo lo que pagas para Nodalys."/>
    :<ul className="surface divide-y divide-hairline">{list.map(r=>{const e=r.payload;return <li key={r.id} className="flex items-center gap-3 px-4 py-3">
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.supplier}</span>
        <span className="block truncate text-xs text-muted-foreground">{dayShort(e.date)} · {EXPENSE_CATEGORIES[e.category]||e.category}{e.description?` · ${e.description}`:""}</span></span>
      <span className="text-right"><span className="tabular block text-sm">{euro(e.amount_incl)}</span><span className="text-[11px] text-muted-foreground">BTW {euro(e.vat_amount)}</span></span>
      <button type="button" className="icon-btn h-9 w-9" aria-label="Editar" onClick={()=>setEditing(r)}><Pencil className="h-3.5 w-3.5"/></button>
      <button type="button" className="icon-btn h-9 w-9" aria-label="Borrar" onClick={()=>{if(confirm("¿Borrar este gasto?"))run(()=>deleteZzp(client!,uid,r as Row<unknown>)).catch(e=>setErr(e.message));}}><Trash2 className="h-3.5 w-3.5"/></button>
    </li>;})}</ul>}
    <Sheet open={editing!==null} onClose={()=>setEditing(null)} title={editing==="new"?"Nuevo gasto":"Editar gasto"}>
      {editing!==null&&<ExpenseForm key={editing==="new"?"n":editing.id} original={editing==="new"?null:editing} onSaved={()=>setEditing(null)}/>}
    </Sheet>
  </div>;
}
export function ExpenseForm({original,initial,onSaved}:{original:Row<Expense>|null;initial?:Partial<Expense>;onSaved:()=>void}){
  const {client,uid}=useSession();const run=useZzpMutation();
  const [e,setE]=useState<Expense>(()=>original?.payload||{date:todayAms(),supplier:"",description:"",amount_incl:0,vat_rate:21,vat_amount:0,category:"software",...initial});
  const [manualVat,setManualVat]=useState(false);const [err,setErr]=useState("");
  const set=(p:Partial<Expense>)=>setE(v=>{const n={...v,...p};if(!manualVat&&(p.amount_incl!==undefined||p.vat_rate!==undefined))n.vat_amount=vatFromGross(n.amount_incl,n.vat_rate);return n;});
  const save=useMutation({mutationFn:async()=>{const c={...e,supplier:e.supplier.trim(),amount_incl:round2(e.amount_incl),vat_amount:round2(e.vat_amount)};const x=validateExpense(c);if(x)throw Error(x);
    await run(()=>saveZzp(client!,uid,"zzp_expense",c,original));},onSuccess:onSaved,onError:x=>setErr(x instanceof Error?x.message:"No se pudo guardar.")});
  return <form className="space-y-3" onSubmit={x=>{x.preventDefault();setErr("");save.mutate();}}>
    <div className="grid grid-cols-2 gap-3">
      <label><span className="label">Fecha</span><input type="date" className="field" required value={e.date} onChange={x=>set({date:x.target.value})}/></label>
      <label><span className="label">Categoría</span><select className="field" value={e.category} onChange={x=>set({category:x.target.value})}>
        {Object.entries(EXPENSE_CATEGORIES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    </div>
    <label className="block"><span className="label">Proveedor</span><input className="field" required value={e.supplier} onChange={x=>set({supplier:x.target.value})} placeholder="KPN, Figma, Shell…"/></label>
    <label className="block"><span className="label">Concepto (opcional)</span><input className="field" value={e.description} onChange={x=>set({description:x.target.value})}/></label>
    <div className="grid grid-cols-3 gap-3">
      <label><span className="label">Total con BTW €</span><input className="field" type="number" inputMode="decimal" step="0.01" min="0" value={e.amount_incl||""} onChange={x=>set({amount_incl:Number(x.target.value)})}/></label>
      <label><span className="label">Tipo</span><select className="field" value={e.vat_rate} onChange={x=>set({vat_rate:Number(x.target.value) as VatRate})}><option value={21}>21 %</option><option value={9}>9 %</option><option value={0}>0 %</option></select></label>
      <label><span className="label">BTW €</span><input className="field" type="number" inputMode="decimal" step="0.01" min="0" value={e.vat_amount} onChange={x=>{setManualVat(true);setE(v=>({...v,vat_amount:Number(x.target.value)}));}}/></label>
    </div>
    <p className="text-xs text-muted-foreground">El BTW se calcula solo a partir del total. Cámbialo si el ticket dice otra cosa.</p>
    {err&&<Notice tone="error">{err}</Notice>}
    <button type="submit" className="btn-gold w-full" disabled={save.isPending}>{save.isPending?"Guardando…":"Guardar gasto"}</button>
  </form>;
}

/* ---------------- BTW ---------------- */
function Btw({d,quarters}:{d:ZzpData;quarters:ReturnType<typeof vatQuarters>}){
  const {client,uid}=useSession();const run=useZzpMutation();const today=todayAms();
  const [err,setErr]=useState("");
  const chart=[...quarters].reverse().slice(-8).map(q=>({key:q.key,label:q.label,v:q.payable,color:q.filed?"var(--series-7)":"var(--series-4)",note:q.filed?"Declarado":"Pendiente"}));
  return <div className="space-y-4">
    <Notice tone="info">Declaras el BTW cada trimestre en Mijn Belastingdienst Zakelijk, como muy tarde el último día del mes siguiente. Si no hubo actividad, igualmente hay que declarar a 0.</Notice>
    {err&&<Notice tone="error">{err}</Notice>}
    {chart.length>0&&<Card eyebrow="Por trimestre" title="BTW a pagar" action={<Legend items={[{color:"var(--series-4)",label:"Pendiente"},{color:"var(--series-7)",label:"Declarado"}]}/>}>
      <Bars data={chart} label="A pagar" height={180}/></Card>}
    <ul className="grid gap-3 md:grid-cols-2">{quarters.map(q=>{const filing=d.filings.find(f=>f.payload.quarter===q.key)||null;const left=daysUntil(today,q.deadline);
      return <li key={q.key} className="surface p-4">
        <div className="flex items-start justify-between gap-2">
          <div><p className="font-semibold">{q.label}</p><p className="text-xs text-muted-foreground">{dayShort(q.start)} – {dayShort(q.end)} · plazo {dayLong(q.deadline)}</p></div>
          <Badge tone={q.status==="filed"?"good":q.status==="late"?"bad":q.status==="open"?"info":"warn"}>
            {q.status==="filed"?"Declarado":q.status==="late"?"Fuera de plazo":q.status==="open"?"En curso":left>=0?`Quedan ${left} días`:"Pendiente"}</Badge>
        </div>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Base facturada</dt><dd className="tabular">{euro(q.revenue)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">1a/1b · BTW de tus facturas</dt><dd className="tabular">{euro(q.output)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">5b · BTW de tus gastos</dt><dd className="tabular">{euro(q.input)}</dd></div>
          <div className="flex justify-between border-t border-hairline pt-1 font-semibold"><dt>{q.payable>=0?"A pagar":"A devolver"}</dt><dd className="tabular">{euro(Math.abs(q.payable))}</dd></div>
        </dl>
        <p className="mt-1 text-[11px] text-muted-foreground">{q.invoices} factura(s) · {q.expenses} gasto(s). Las casillas son orientativas: revísalas antes de enviar.</p>
        {q.status!=="open"&&<div className="mt-3">{filing?<div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-[color:var(--status-good)]"/>Declarado el {dayShort(filing.payload.filed_date)}{filing.payload.paid?" y pagado":""}
            {!filing.payload.paid&&<button type="button" className="btn-ghost min-h-8 px-3 text-xs" onClick={()=>run(()=>markVatFiled(client!,uid,{...filing.payload,paid:true},filing)).catch(e=>setErr(e.message))}>Marcar pagado</button>}
            <button type="button" className="text-xs underline" onClick={()=>{if(confirm("¿Quitar la marca de declarado?"))run(()=>deleteZzp(client!,uid,filing as Row<unknown>)).catch(e=>setErr(e.message));}}>Deshacer</button></div>
          :<button type="button" className="btn-ghost min-h-9 px-3 text-xs" onClick={()=>run(()=>markVatFiled(client!,uid,{quarter:q.key,filed_date:today,paid:q.payable<=0},null)).catch(e=>setErr(e.message))}>
            <CheckCircle2 className="h-3.5 w-3.5"/>Marcar declarado</button>}</div>}
      </li>;})}</ul>
  </div>;
}

/* ---------------- Horas ---------------- */
function Horas({d,year}:{d:ZzpData;year:ReturnType<typeof yearSummary>}){
  const {client,uid}=useSession();const run=useZzpMutation();const today=todayAms();
  const [h,setH]=useState<HoursEntry>({date:today,hours:1,kind:"facturable",client:"",note:""});
  const [mode,setMode]=useState<"horas"|"rango">("rango");
  const [from,setFrom]=useState("09:00");const [to,setTo]=useState("13:00");
  // Desde–hasta en hora de Ámsterdam; si el fin es anterior al inicio, termina al día siguiente.
  const range=(()=>{const s=fromLocal(h.date,from);let e=fromLocal(h.date,to);if(Date.parse(e)<=Date.parse(s))e=new Date(Date.parse(e)+864e5).toISOString();return {s,e,hours:hoursBetween(s,e)};})();
  const [err,setErr]=useState("");const [ok,setOk]=useState("");
  const entries=d.hours.map(r=>r.payload);
  const weeks=hoursByWeek(entries,today,12).map(w=>({key:w.week,label:dayShort(w.week),v:w.hours,color:"var(--series-3)",note:"Horas"}));
  const y=today.slice(0,4);
  const cumulative=useMemo(()=>{let acc=0;return Array.from({length:Number(today.slice(5,7))},(_,k)=>{const m=`${y}-${String(k+1).padStart(2,"0")}`;
    acc+=entries.filter(e=>e.date.startsWith(m)).reduce((s,e)=>s+e.hours,0);return {key:m,label:monthShort(m),v:round2(acc)};});},[entries,today,y]);
  const byKind=Object.entries(HOURS_KINDS).map(([k,label])=>({k,label,v:round2(entries.filter(e=>e.date.startsWith(y)&&e.kind===k).reduce((s,e)=>s+e.hours,0))})).filter(x=>x.v>0);
  const add=useMutation({mutationFn:async()=>{
    const entry:HoursEntry=mode==="rango"?{...h,hours:range.hours,start:range.s,end:range.e}:{...h,hours:round2(h.hours)};
    if(!(entry.hours>0&&entry.hours<=24))throw Error("Horas entre 0 y 24.");
    await run(()=>saveZzp(client!,uid,"zzp_hours",entry,null));return entry.hours;},
    onSuccess:(n)=>{setOk(`${n.toLocaleString("es-ES")} h guardadas.`);setH(v=>({...v,hours:1,note:""}));},onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  const recent=[...d.hours].sort((a,b)=>b.payload.date.localeCompare(a.payload.date)).slice(0,12);
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Kpi label={`Horas ${y}`} value={`${Math.round(year.hours)} h`} hint={`Objetivo ${HOURS_TARGET} h`}/>
      <Kpi label="Ritmo anual" value={`${Math.round(year.hoursPace)} h`} tone={year.hoursPace>=HOURS_TARGET?"good":"warn"} hint={year.hoursPace>=HOURS_TARGET?"Llegas":"No llegas"}/>
      <Kpi label="Faltan" value={`${Math.max(0,Math.round(HOURS_TARGET-year.hours))} h`}/>
      {(()=>{const perWeek=Math.round(Math.max(0,HOURS_TARGET-year.hours)/Math.max(1,(Date.parse(y+"-12-31")-Date.parse(today))/6048e5));
        return <Kpi label="Por semana" value={perWeek>60?"No alcanzable":`${perWeek} h`} hint={perWeek>60?`Harían falta ${perWeek} h/sem`:"para llegar"} tone={perWeek>60?"warn":undefined}/>;})()}
    </div>
    <Notice tone="warn">Para la zelfstandigenaftrek necesitas {HOURS_TARGET} h al año en Nodalys. Las horas indirectas (administración, captación, formación) también cuentan. Con DHL a tiempo completo es muy difícil llegar, así que la app no descuenta esa deducción.</Notice>
    <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
      <Card eyebrow="A mano" title="Añadir horas sin temporizador">
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();setErr("");setOk("");add.mutate();}}>
          <Segmented label="Cómo registrar" value={mode} onChange={setMode} options={[{id:"rango",label:"Desde – hasta"},{id:"horas",label:"Total de horas"}]}/>
          <label className="block"><span className="label">Fecha</span><input type="date" className="field" value={h.date} max={today} onChange={e=>setH({...h,date:e.target.value})}/></label>
          {mode==="rango"?<div className="grid grid-cols-2 gap-3">
            <label><span className="label">Desde</span><input type="time" className="field" value={from} onChange={e=>setFrom(e.target.value)}/></label>
            <label><span className="label">Hasta</span><input type="time" className="field" value={to} onChange={e=>setTo(e.target.value)}/></label>
            <p className="col-span-2 text-xs text-muted-foreground">= <strong className="text-foreground">{range.hours.toLocaleString("es-ES")} h</strong>{Date.parse(range.e)-Date.parse(range.s)>0&&to<=from?" (termina al día siguiente)":""}</p>
          </div>:<label className="block"><span className="label">Horas</span><input type="number" inputMode="decimal" className="field" step="0.25" min="0.25" max="24" value={h.hours} onChange={e=>setH({...h,hours:Number(e.target.value)})}/></label>}
          <label className="block"><span className="label">Tipo</span><select className="field" value={h.kind} onChange={e=>setH({...h,kind:e.target.value as HoursKind})}>
            {Object.entries(HOURS_KINDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label className="block"><span className="label">Nota (opcional)</span><input className="field" value={h.note||""} onChange={e=>setH({...h,note:e.target.value})} placeholder="Ruta Isero, web, propuesta…"/></label>
          {err&&<Notice tone="error">{err}</Notice>}{ok&&<Notice tone="ok">{ok}</Notice>}
          <button className="btn-gold w-full" disabled={add.isPending}><Clock className="h-4 w-4"/>Guardar horas</button>
        </form>
      </Card>
      <Card eyebrow="Acumulado del año" title={`Camino a ${HOURS_TARGET} h`}>
        <CumulativeLine data={cumulative} label="Horas acumuladas" target={HOURS_TARGET} targetLabel={`${HOURS_TARGET} h`} format={v=>`${v} h`}/>
        {byKind.length>0&&<ul className="mt-3 flex flex-wrap gap-2">{byKind.map(k=><li key={k.k}><Badge>{k.label}: {k.v} h</Badge></li>)}</ul>}
      </Card>
    </div>
    <Card eyebrow="Últimas 12 semanas" title="Horas por semana"><Bars data={weeks} label="Horas" height={170} format={v=>`${v} h`}/></Card>
    {recent.length>0&&<Card eyebrow="Registro" title="Últimas entradas" pad={false}>
      <ul className="divide-y divide-hairline">{recent.map(r=><li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
        <span className="tabular w-14 font-semibold">{r.payload.hours.toLocaleString("es-ES")} h</span>
        <span className="min-w-0 flex-1 truncate">{HOURS_KINDS[r.payload.kind]}{r.payload.note?` · ${r.payload.note}`:""}
          {r.payload.start&&r.payload.end&&<span className="block text-[11px] text-muted-foreground">{localTime(r.payload.start)} – {localTime(r.payload.end)}</span>}</span>
        <span className="text-xs text-muted-foreground">{dayShort(r.payload.date)}</span>
        <button type="button" className={cn("icon-btn h-8 w-8")} aria-label="Borrar" onClick={()=>{if(confirm("¿Borrar esta entrada?"))run(()=>deleteZzp(client!,uid,r as Row<unknown>)).catch(e=>setErr(e.message));}}><Trash2 className="h-3.5 w-3.5"/></button>
      </li>)}</ul>
    </Card>}
  </div>;
}
