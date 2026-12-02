import {useEffect,useMemo,useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {ChevronDown,ChevronLeft,ChevronRight,Pencil,Search,Wallet} from "lucide-react";
import {saveGastosCategory,saveMerchantRule,deleteMerchantRule,GASTOS_CATEGORIES,type MoneyRule,type GastosItem} from "@/lib/gastos-editor.mjs";
import {monthInsights,budgetWeek,payWeek,shiftWeek} from "@/lib/legacy-money/finance/insights.js";
import {CATEGORIES,CATEGORY} from "@/lib/legacy-money/gastos/categories.js";
import {BankStatementImport} from "@/components/rise/BankStatementImport";
import {WeeklyBudgetEditor} from "@/components/rise/WeeklyBudgetEditor";
import {RecurringExpenses} from "@/components/rise/RecurringExpenses";
import {ReceiptsPanel} from "@/components/rise/money/ReceiptsPanel";
import {useGastos,useMoney,useSession} from "~/hooks/data";
import {Badge,Card,Empty,Kpi,Loading,Notice,PageTitle,Tabs,useTab} from "~/components/ui";
import {Bars,LimitBar} from "~/components/charts";
import {cn,dayShort,euro,monthLong,todayAms} from "~/lib/format";

const TAB_IDS=["categorias","fijos","presupuesto","tickets","reglas","importar"] as const;
const EXPENSE_IDS=new Set(CATEGORIES.filter((c:any)=>c.kind==="expense").map((c:any)=>c.id));
const KIND_ORDER:Record<string,number>={expense:0,income:1,transfer:2};

function groupByCategory(items:GastosItem[]){
  const map=new Map<string,{id:string;name:string;icon:string;kind:string;items:GastosItem[];total:number}>();
  for(const i of items){
    const c=GASTOS_CATEGORIES.find(x=>x.id===i.category)||{id:"sin_categoria",name:"Sin categoría",kind:"expense",icon:"?"};
    const g=map.get(c.id)||{id:c.id,name:c.name,icon:c.icon,kind:c.kind,items:[],total:0};
    g.items.push(i);g.total=Math.round((g.total+(Number(i.amount)||0))*100)/100;map.set(c.id,g);
  }
  return [...map.values()].sort((a,b)=>(a.id==="sin_categoria"?-1:b.id==="sin_categoria"?1:0)||(KIND_ORDER[a.kind]??3)-(KIND_ORDER[b.kind]??3)||Math.abs(b.total)-Math.abs(a.total));
}

export function Movimientos(){
  const [tab,setTab]=useTab(TAB_IDS,"categorias");
  const gastos=useGastos(),money=useMoney();
  const [month,setMonth]=useState("");
  useEffect(()=>{if(gastos.data&&(!month||!gastos.data.months.includes(month)))setMonth(gastos.data.months[0]||"");},[gastos.data,month]);
  const summary=gastos.data&&month?gastos.data.summary(month):null;
  const months=gastos.data?.months||[];
  const idx=months.indexOf(month);
  return <div className="space-y-4">
    <PageTitle eyebrow="Movimientos" title="Tu dinero, mes a mes"
      subtitle="ING y Revolut categorizados. Toca un movimiento para cambiar su categoría."/>
    <Tabs label="Apartados de Movimientos" value={tab} onChange={setTab} tabs={[
      {id:"categorias",label:"Categorías",badge:summary?.uncategorized||null},{id:"fijos",label:"Fijos"},{id:"presupuesto",label:"Presupuesto"},{id:"tickets",label:"Tickets"},
      {id:"reglas",label:"Reglas",badge:null},{id:"importar",label:"Importar"}]}/>

    {(tab==="categorias")&&<div className="flex items-center gap-2">
      <button type="button" className="icon-btn" aria-label="Mes anterior" disabled={idx<0||idx>=months.length-1} onClick={()=>setMonth(months[idx+1]!)}><ChevronLeft className="h-4 w-4"/></button>
      <select aria-label="Mes" className="field min-h-11 flex-1 capitalize sm:max-w-xs" value={month} onChange={e=>setMonth(e.target.value)}>
        {months.map(m=><option key={m} value={m}>{monthLong(m)}</option>)}
      </select>
      <button type="button" className="icon-btn" aria-label="Mes siguiente" disabled={idx<=0} onClick={()=>setMonth(months[idx-1]!)}><ChevronRight className="h-4 w-4"/></button>
    </div>}

    {gastos.isLoading&&<Loading/>}
    {gastos.error&&<Notice tone="error">No se pudo cargar el historial. No se muestran cifras parciales.</Notice>}
    {tab==="categorias"&&gastos.data&&<Categorias month={month}/>}
    {tab==="fijos"&&(money.data?<div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:max-w-md"><Kpi label="Fijos al mes" value={euro(money.data.fixedExpenses?.total??null,false)}/>
        <Kpi label="Suscripciones" value={euro(money.data.fixedExpenses?.subscriptions??null,false)}/></div>
      <RecurringExpenses data={money.data}/>
    </div>:money.isLoading?<Loading/>:null)}
    {tab==="presupuesto"&&<Presupuesto/>}
    {tab==="tickets"&&gastos.data&&<ReceiptsPanel items={gastos.data.items as any} month={month}/>}
    {tab==="reglas"&&gastos.data&&<Reglas rules={gastos.data.rules}/>}
    {tab==="importar"&&<div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <BankStatementImport/>
      <Card eyebrow="Cómo descargarlo" title="Qué archivo subir">
        <ul className="space-y-3 text-sm text-platinum/85">
          <li><strong>ING:</strong> Mijn ING o la app → la cuenta → «Af- en bijschrijvingen downloaden» → mes → formato <strong>CSV (puntkomma)</strong>.</li>
          <li><strong>Revolut:</strong> Cuenta → Extractos → elige el mes → formato <strong>PDF</strong> o CSV.</li>
          <li>Nada se guarda hasta que confirmas. Los movimientos repetidos no se duplican.</li>
          {gastos.data&&<li className="text-muted-foreground">Último mes con datos: {monthLong(months[0]||"")}</li>}
        </ul>
      </Card>
    </div>}
  </div>;
}

function Categorias({month}:{month:string}){
  const {client,uid}=useSession();
  const gastos=useGastos();
  const qc=useQueryClient();
  const [editing,setEditing]=useState("");
  const [pending,setPending]=useState<{id:string;category:string}|null>(null);
  const [status,setStatus]=useState("");
  const [q,setQ]=useState("");
  useEffect(()=>{setEditing("");setPending(null);setStatus("");},[month]);
  const data=gastos.data!;
  const summary=data.summary(month);
  const insights=useMemo(()=>monthInsights(data.items,month),[data.items,month]);
  const name=(id:string)=>CATEGORY[id]?.name||id;
  const mutation=useMutation({mutationFn:async(input:{id:string;category:string;scope:"one"|"merchant";merchant?:string})=>{
    const row=data.transactions.find(t=>t.id===input.id);
    if(!client||!row)throw Error("Movimiento no encontrado. Actualiza.");
    if(input.scope==="merchant"){await saveMerchantRule(client,uid,{merchant:input.merchant||"",txRow:row},input.category,data.rules);
      return `Todos los movimientos de ${input.merchant} pasan a ${name(input.category)}, también los futuros.`;}
    await saveGastosCategory(client,uid,row,input.category);return "Categoría guardada.";
  },onSuccess:async t=>{setPending(null);setEditing("");setStatus(t);
    await Promise.all([qc.invalidateQueries({queryKey:["gastos-bank",uid]}),qc.invalidateQueries({queryKey:["money-real",uid]})]);}});

  const monthItems=data.items.filter(i=>i.date?.startsWith(month)&&(!q||`${i.merchant} ${i.name} ${i.description}`.toLowerCase().includes(q.toLowerCase())));
  const groups=groupByCategory(monthItems);
  const bars=insights.categories.slice(0,8).map((c:any)=>({key:c.id,label:(CATEGORY[c.id]?.icon||"")+" "+c.name.split(" ")[0],v:c.total,color:"var(--series-2)",note:c.name}));
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Kpi label="Gastos" value={euro(summary.spent,false)} hint={insights.spentChange!=null?`${insights.spentChange>0?"+":""}${insights.spentChange} % vs mes anterior`:undefined} tone={insights.spentChange!=null?(insights.spentChange<=0?"good":"bad"):undefined}/>
      <Kpi label="Ingresos" value={euro(summary.earned,false)} hint="Nómina y ayudas"/>
      <Kpi label="De personas" value={euro(summary.received,false)} hint={summary.loans?`${euro(summary.loans,false)} préstamos`:"Reembolsos y regalos"}/>
      <Kpi label="Sin categoría" value={String(summary.uncategorized)} tone={summary.uncategorized?"warn":"good"} hint={summary.uncategorized?"Revísalos abajo":"Todo categorizado"}/>
    </div>
    {bars.length>0&&<Card eyebrow={monthLong(month)} title="Gasto por categoría">
      <Bars data={bars} label="Gasto" height={200}/>
    </Card>}
    <label className="relative block">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"/>
      <span className="sr-only">Buscar</span>
      <input className="field pl-9" placeholder="Buscar comercio o concepto" value={q} onChange={e=>setQ(e.target.value)}/>
    </label>
    {status&&<Notice tone="ok">{status}</Notice>}
    {mutation.error&&<Notice tone="error">{mutation.error instanceof Error?mutation.error.message:"No se pudo guardar."}</Notice>}
    {!groups.length&&<Empty icon={<Wallet className="h-5 w-5"/>} title="Sin movimientos" text={q?"Nada coincide con tu búsqueda.":"No hay movimientos en este mes."}/>}
    <section aria-label="Movimientos por categoría" className="space-y-2">
      {groups.map(g=><details key={g.id+month+q} open={g.id==="sin_categoria"||!!q} className="group surface overflow-hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="w-6 text-center text-lg">{g.icon}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{g.name}</span>
            <span className="text-xs text-muted-foreground">{g.items.length} {g.items.length===1?"movimiento":"movimientos"}{g.kind==="transfer"?" · no cuenta como gasto":""}</span></span>
          {g.id==="sin_categoria"&&<Badge tone="warn">Revisar</Badge>}
          <span className={cn("tabular text-sm font-semibold",g.total>0?"text-[color:var(--series-1)]":"")}>{euro(g.total)}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"/>
        </summary>
        <ul className="divide-y divide-hairline border-t border-hairline">{g.items.map(i=><li key={i.id} className="px-4 py-2.5">
          <button type="button" className="flex min-h-10 w-full items-center gap-3 text-left" aria-expanded={editing===i.id}
            onClick={()=>{setStatus("");mutation.reset();setPending(null);setEditing(editing===i.id?"":i.id);}}>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm">{i.merchant||i.name||"Movimiento"}</span>
              <span className="text-[11px] text-muted-foreground">{dayShort(i.date)} · {i.bank||"Banco"}{i.source==="manual"?" · a mano":i.source==="rule"?" · regla":""}</span></span>
            <span className={cn("tabular text-sm",i.amount>0&&"text-[color:var(--series-1)]")}>{euro(i.amount)}</span>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground"/>
          </button>
          {editing===i.id&&<div className="mt-2 space-y-2 pb-1">
            {i.description&&<p className="text-xs break-words text-muted-foreground">{i.description}</p>}
            <select aria-label={"Categoría de "+i.merchant} className="field" value={pending?.id===i.id?pending.category:i.category} disabled={mutation.isPending}
              onChange={e=>{setStatus("");mutation.reset();setPending({id:i.id,category:e.target.value});}}>
              {GASTOS_CATEGORIES.map(c=><option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
            {pending?.id===i.id&&pending.category!==i.category&&<div className="flex flex-wrap gap-2">
              <button type="button" className="btn-gold min-h-10 px-4" disabled={mutation.isPending} onClick={()=>mutation.mutate({id:i.id,category:pending.category,scope:"one"})}>Solo este</button>
              {!!i.merchant&&<button type="button" className="btn-ghost min-h-10 px-4" disabled={mutation.isPending} onClick={()=>mutation.mutate({id:i.id,category:pending.category,scope:"merchant",merchant:i.merchant})}>Todos de {i.merchant}</button>}
              <button type="button" className="btn-ghost min-h-10 px-4" onClick={()=>setPending(null)}>Cancelar</button>
            </div>}
          </div>}
        </li>)}</ul>
      </details>)}
    </section>
  </div>;
}

function Presupuesto(){
  const money=useMoney();
  const today=todayAms();
  const [start,setStart]=useState(()=>payWeek(today).start);
  const weekly=(money.data?.budget as any)?.payload?.weekly||{};
  const w=money.data&&Object.keys(weekly).length?budgetWeek(money.data.items,weekly,start,EXPENSE_IDS,today):null;
  return <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
    <Card eyebrow="Semana de cobro · miércoles a martes" title={w?`${dayShort(w.start)} – ${dayShort(w.end)}`:"Esta semana"}
      action={<div className="flex gap-1.5"><button type="button" className="icon-btn h-9 w-9" aria-label="Semana anterior" onClick={()=>setStart(shiftWeek(start,-1))}><ChevronLeft className="h-4 w-4"/></button>
        <button type="button" className="icon-btn h-9 w-9" aria-label="Semana siguiente" disabled={start>=payWeek(today).start} onClick={()=>setStart(shiftWeek(start,1))}><ChevronRight className="h-4 w-4"/></button></div>}>
      {!w?<p className="text-sm text-muted-foreground">Define tus límites semanales a la derecha y aquí verás cómo vas.</p>:<div className="space-y-4">
        <div className="grid grid-cols-3 gap-2"><Kpi label="Límite" value={euro(w.limit,false)}/><Kpi label="Gastado" value={euro(w.used,false)}/>
          <Kpi label="Queda" value={euro(w.left,false)} tone={w.left<0?"bad":"good"} hint={w.isCurrent?`${w.daysLeft} ${w.daysLeft===1?"día":"días"}`:"Semana cerrada"}/></div>
        {w.coverage!=="full"&&<Notice tone="warn">Movimientos importados hasta {dayShort(w.dataUntil||"")}. Puede faltar gasto de esta semana.</Notice>}
        <div className="space-y-3">{w.rows.map((r:any)=><LimitBar key={r.category} label={CATEGORY[r.category]?.name||r.category} icon={CATEGORY[r.category]?.icon} spent={r.spent} limit={r.limit}/>)}</div>
      </div>}
    </Card>
    <WeeklyBudgetEditor/>
  </div>;
}

function Reglas({rules}:{rules:MoneyRule[]}){
  const {client,uid}=useSession();const qc=useQueryClient();
  const del=useMutation({mutationFn:(r:MoneyRule)=>deleteMerchantRule(client!,uid,r),onSuccess:async()=>{
    await Promise.all([qc.invalidateQueries({queryKey:["gastos-bank",uid]}),qc.invalidateQueries({queryKey:["money-real",uid]})]);}});
  const list=rules.filter(r=>r.payload?.category);
  return <Card eyebrow="Reglas por comercio" title={list.length?`${list.length} reglas activas`:"Sin reglas"}>
    {!list.length&&<p className="text-sm text-muted-foreground">Cuando cambies una categoría con «Todos de…», la regla aparecerá aquí y se aplicará a los movimientos futuros.</p>}
    <ul className="divide-y divide-hairline">{list.map(r=><li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
      <span className="min-w-0 flex-1 truncate capitalize">{String(r.payload?.merchant||"")}</span>
      <span className="text-muted-foreground">→ {CATEGORY[String(r.payload?.category)]?.name||String(r.payload?.category)}</span>
      <button type="button" className="btn-ghost min-h-9 px-3 text-xs" disabled={del.isPending} onClick={()=>del.mutate(r)}>Quitar</button>
    </li>)}</ul>
    {del.error&&<Notice tone="error" className="mt-3">{del.error instanceof Error?del.error.message:"No se pudo quitar."}</Notice>}
    <p className="mt-3 text-xs text-muted-foreground">Una categoría puesta a mano en un movimiento tiene prioridad sobre la regla.</p>
  </Card>;
}
