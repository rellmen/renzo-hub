// ZZP › Banco: extracto de Knab de Nodalys. Importa el CSV, muestra saldo y movimientos y propone acciones
// (marcar una factura como cobrada, registrar un gasto). Nada se marca solo: siempre lo confirmas tú.
import {useMemo,useRef,useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {CheckCircle2,FileUp,Landmark,Receipt,Upload} from "lucide-react";
import {useSession} from "~/hooks/data";
import {Badge,Card,Empty,Kpi,Notice,Sheet} from "~/components/ui";
import {Legend,PairBars} from "~/components/charts";
import {dayShort,euro,lastMonths,monthLong,monthShort,todayAms} from "~/lib/format";
import {DEFAULT_SETTINGS,round2,vatFromGross,type Expense,type Invoice} from "~/lib/zzp";
import {importKnab,saveSettings,saveZzp,type Row,type ZzpData} from "~/lib/zzp-records";
import {labelTx,lastBalance,parseKnabCsv,type BankTx,type TxLabel} from "~/lib/knab";
import {ExpenseForm} from "~/pages/Zzp";

function labels(d:ZzpData){
  const s=d.settings?.payload||DEFAULT_SETTINGS;
  const inv=d.invoices.map(r=>r.payload),exp=d.expenses.map(r=>r.payload);
  const own=[s.personal_iban].filter(Boolean);
  return d.bank.map(r=>({row:r,label:labelTx(r.payload,inv,exp,own,s.owner_name)}));
}
/** Cobros detectados de facturas aún no marcadas como cobradas. */
export function pendingSuggestions(d:ZzpData){
  return labels(d).filter(x=>x.label.kind==="invoice"&&x.label.state==="suggest");
}
/** Saldo de Knab: el del extracto si lo trae, o el puesto a mano (el más reciente de los dos). */
export function knabBalance(d:ZzpData){
  const fromCsv=lastBalance(d.bank.map(r=>r.payload));
  const s=d.settings?.payload;
  const manual=s?.knab_balance!=null&&s.knab_balance_date?{amount:s.knab_balance,date:s.knab_balance_date}:null;
  if(fromCsv&&manual)return fromCsv.date>=manual.date?{...fromCsv,source:"extracto"}:{...manual,source:"a mano"};
  return fromCsv?{...fromCsv,source:"extracto"}:manual?{...manual,source:"a mano"}:null;
}

const BADGE:Record<TxLabel["kind"],{text:string;tone:"good"|"info"|"neutral"|"warn"}>={
  invoice:{text:"Cobro de factura",tone:"good"},expense:{text:"Gasto registrado",tone:"good"},own:{text:"Retirada a tu cuenta",tone:"info"},tax:{text:"Belastingdienst",tone:"neutral"},none:{text:"Sin revisar",tone:"warn"}};

export function Banco({d}:{d:ZzpData}){
  const {client,uid}=useSession();const qc=useQueryClient();
  const today=todayAms();
  const [ok,setOk]=useState("");const [err,setErr]=useState("");
  const [expenseFrom,setExpenseFrom]=useState<BankTx|null>(null);
  const [filter,setFilter]=useState<"todos"|"revisar">("todos");
  const all=useMemo(()=>labels(d),[d]);
  const sugg=all.filter(x=>x.label.kind==="invoice"&&x.label.state==="suggest");
  const bal=knabBalance(d);
  const refresh=()=>qc.invalidateQueries({queryKey:["zzp",uid]});
  const markPaid=useMutation({mutationFn:async({inv,date}:{inv:Row<Invoice>;date:string})=>saveZzp(client!,uid,"zzp_invoice",{...inv.payload,status:"paid",paid_date:date},inv),
    onSuccess:async(_r,v)=>{setOk(`${v.inv.payload.number} marcada como cobrada el ${dayShort(v.date)}.`);await refresh();},onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  const month=today.slice(0,7);
  const since=new Date(Date.parse(today+"T00:00:00Z")-30*864e5).toISOString().slice(0,10);
  const inMonth=d.bank.filter(r=>r.payload.date>since);
  const months=lastMonths(month,6).map(m=>{const rs=d.bank.filter(r=>r.payload.date.startsWith(m));
    return {key:m,label:monthShort(m),a:round2(rs.filter(r=>r.payload.amount>0).reduce((s,r)=>s+r.payload.amount,0)),b:round2(-rs.filter(r=>r.payload.amount<0).reduce((s,r)=>s+r.payload.amount,0))};});
  const list=all.filter(x=>filter==="todos"||x.label.kind==="none").slice(0,150);
  const byMonth=new Map<string,typeof list>();for(const x of list){const k=x.row.payload.date.slice(0,7);byMonth.set(k,[...(byMonth.get(k)||[]),x]);}
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Kpi label="Saldo Knab" value={euro(bal?.amount??null,false)} icon={<Landmark className="h-4 w-4 text-gold"/>} hint={bal?`${bal.source} · ${dayShort(bal.date)}`:"Sin saldo"}/>
      <Kpi label="Entradas 30 días" value={euro(round2(inMonth.filter(r=>r.payload.amount>0).reduce((s,r)=>s+r.payload.amount,0)),false)}/>
      <Kpi label="Salidas 30 días" value={euro(round2(-inMonth.filter(r=>r.payload.amount<0).reduce((s,r)=>s+r.payload.amount,0)),false)}/>
      <Kpi label="Sin revisar" value={String(all.filter(x=>x.label.kind==="none").length)} tone={all.some(x=>x.label.kind==="none")?"warn":"good"} hint={d.bank.length?`${d.bank.length} movimientos`:"Importa un extracto"}/>
    </div>
    {ok&&<Notice tone="ok">{ok}</Notice>}{err&&<Notice tone="error">{err}</Notice>}
    {sugg.length>0&&<Card eyebrow="Detectado en Knab" title={sugg.length===1?"Un cobro de factura":`${sugg.length} cobros de facturas`}>
      <ul className="space-y-2">{sugg.map(({row,label})=>{const inv=d.invoices.find(i=>label.kind==="invoice"&&i.payload.number===label.number)!;
        return <li key={row.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[color:var(--status-good)]/35 bg-[color:var(--status-good)]/[0.06] p-3">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--status-good)]"/>
          <span className="min-w-0 flex-1 text-sm"><strong>{inv.payload.number}</strong> · {euro(row.payload.amount)} de {row.payload.counterparty||"cliente"} el {dayShort(row.payload.date)}</span>
          <button type="button" className="btn-gold min-h-9 px-3 text-xs" disabled={markPaid.isPending} onClick={()=>{setOk("");setErr("");markPaid.mutate({inv,date:row.payload.date});}}>Marcar cobrada</button>
        </li>;})}</ul>
    </Card>}
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card eyebrow="Últimos 6 meses" title="Entradas y salidas en Knab" action={<Legend items={[{color:"var(--series-3)",label:"Entradas"},{color:"var(--series-2)",label:"Salidas"}]}/>}>
        {d.bank.length?<PairBars data={months} a={{label:"Entradas",color:"var(--series-3)"}} b={{label:"Salidas",color:"var(--series-2)"}} height={200}/>
          :<p className="text-sm text-muted-foreground">Importa tu primer extracto para ver la gráfica.</p>}
      </Card>
      <Importar d={d} onDone={m=>{setErr("");setOk(m);}}/>
    </div>
    {!d.bank.length?<Empty icon={<Landmark className="h-5 w-5"/>} title="Sin movimientos de Knab" text="Descarga el extracto de tu cuenta de Nodalys en CSV e impórtalo arriba. Reimportar el mismo periodo no duplica nada."/>
    :<Card eyebrow="Movimientos" title="Cuenta de Nodalys" pad={false}
      action={<div className="flex gap-1">{(["todos","revisar"] as const).map(f=><button key={f} type="button" onClick={()=>setFilter(f)} className={`min-h-8 rounded-full px-3 text-xs font-semibold ${filter===f?"bg-gold/20 text-gold":"text-muted-foreground"}`}>{f==="todos"?"Todos":"Sin revisar"}</button>)}</div>}>
      {[...byMonth.entries()].map(([m,xs])=><div key={m}>
        <p className="border-t border-hairline px-4 pt-3 pb-1 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase sm:px-5">{monthLong(m)}</p>
        <ul className="divide-y divide-hairline">{xs.map(({row,label})=><li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-5">
          <span className="min-w-0 flex-1"><span className="block truncate text-sm">{row.payload.counterparty||row.payload.description||"Movimiento"}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{dayShort(row.payload.date)}{row.payload.description&&row.payload.counterparty?` · ${row.payload.description}`:""}</span></span>
          <Badge tone={BADGE[label.kind].tone}>{label.kind==="invoice"?`Cobro ${label.number}`:BADGE[label.kind].text}</Badge>
          <span className={`tabular w-24 text-right text-sm ${row.payload.amount>0?"text-[color:var(--series-3)]":""}`}>{euro(row.payload.amount)}</span>
          {label.kind==="none"&&row.payload.amount<0&&<button type="button" className="btn-ghost min-h-8 px-3 text-xs" onClick={()=>setExpenseFrom(row.payload)}><Receipt className="h-3.5 w-3.5"/>Es un gasto</button>}
        </li>)}</ul>
      </div>)}
      <p className="px-4 pt-2 pb-4 text-xs text-muted-foreground sm:px-5">Las retiradas a tu cuenta (privé-opname) no son gastos ni ingresos: solo mueves tu dinero. Pon tu IBAN personal en Ajustes para reconocerlas.</p>
    </Card>}
    <Sheet open={!!expenseFrom} onClose={()=>setExpenseFrom(null)} title="Registrar gasto desde Knab">
      {expenseFrom&&<ExpenseForm key={expenseFrom.key} original={null} onSaved={()=>{setExpenseFrom(null);setOk("Gasto registrado.");}}
        initial={{date:expenseFrom.date,supplier:expenseFrom.counterparty||"",description:expenseFrom.description,amount_incl:Math.abs(expenseFrom.amount),vat_rate:21,vat_amount:vatFromGross(Math.abs(expenseFrom.amount),21)} as Partial<Expense>}/>}
    </Sheet>
  </div>;
}

function Importar({d,onDone}:{d:ZzpData;onDone:(m:string)=>void}){
  const {client,uid}=useSession();const qc=useQueryClient();
  const input=useRef<HTMLInputElement>(null);
  const [preview,setPreview]=useState<{name:string;rows:BankTx[];from:string;to:string}|null>(null);
  const [err,setErr]=useState("");
  const [manual,setManual]=useState("");
  const read=async(f:File|undefined)=>{setErr("");setPreview(null);if(!f)return;
    if(f.size>5_000_000){setErr("El archivo es demasiado grande (máx. 5 MB).");return;}
    try{const r=parseKnabCsv(await f.text());setPreview({name:f.name,...r});}catch(e){setErr(e instanceof Error?e.message:"No se pudo leer el archivo.");}
    finally{if(input.current)input.current.value="";}};
  const save=useMutation({mutationFn:()=>importKnab(client!,uid,preview!.rows),onSuccess:async r=>{
    setPreview(null);await qc.invalidateQueries({queryKey:["zzp",uid]});
    onDone(`${r.inserted} movimientos nuevos importados${r.skipped?` · ${r.skipped} ya estaban`:""}.`);},onError:e=>setErr(e instanceof Error?e.message:"No se pudo importar.")});
  const saveBal=useMutation({mutationFn:()=>{const n=Number(manual.replace(",","."));if(!Number.isFinite(n))throw Error("Saldo no válido.");
    const s={...(d.settings?.payload||DEFAULT_SETTINGS),knab_balance:round2(n),knab_balance_date:todayAms()};return saveSettings(client!,uid,s,d.settings);},
    onSuccess:async()=>{setManual("");await qc.invalidateQueries({queryKey:["zzp",uid]});onDone("Saldo de Knab guardado.");},onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  const hasCsvBalance=d.bank.some(r=>r.payload.balance!=null);
  return <Card eyebrow="Extracto CSV" title="Importar de Knab">
    <p className="mb-3 text-sm text-muted-foreground">En la web o la app de Knab, exporta las transacciones de la cuenta en formato <strong>CSV</strong>. Nada se guarda hasta que confirmas.</p>
    <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" id="knab-file" onChange={e=>void read(e.target.files?.[0])}/>
    <label htmlFor="knab-file" className="btn-ghost w-full cursor-pointer"><FileUp className="h-4 w-4"/>Elegir archivo CSV</label>
    {preview&&<div className="mt-3 space-y-2 rounded-xl border border-gold/35 bg-gold/[0.05] p-3 text-sm">
      <p className="truncate font-semibold">{preview.name}</p>
      <p className="text-muted-foreground">{preview.rows.length} movimientos · {dayShort(preview.from)} – {dayShort(preview.to)}</p>
      <p className="text-muted-foreground">Entradas {euro(round2(preview.rows.filter(r=>r.amount>0).reduce((s,r)=>s+r.amount,0)))} · Salidas {euro(round2(-preview.rows.filter(r=>r.amount<0).reduce((s,r)=>s+r.amount,0)))}</p>
      <button type="button" className="btn-gold w-full" disabled={save.isPending} onClick={()=>save.mutate()}><Upload className="h-4 w-4"/>{save.isPending?"Importando…":"Confirmar e importar"}</button>
    </div>}
    {err&&<Notice tone="error" className="mt-3">{err}</Notice>}
    {!hasCsvBalance&&<form className="mt-4 flex gap-2 border-t border-hairline pt-4" onSubmit={e=>{e.preventDefault();saveBal.mutate();}}>
      <label className="min-w-0 flex-1"><span className="label">Saldo actual en Knab (si el extracto no lo trae)</span>
        <input className="field" inputMode="decimal" placeholder="0,00" value={manual} onChange={e=>setManual(e.target.value)}/></label>
      <button className="btn-ghost mt-auto" disabled={!manual||saveBal.isPending}>Guardar</button>
    </form>}
  </Card>;
}
