import {useEffect,useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {ArrowDownRight,ArrowUpRight,CalendarClock,CheckCircle2,CircleDashed,Landmark,PiggyBank,Wallet,Building2,FileUp} from "lucide-react";
import {moneyMonthView} from "@/lib/money-records.mjs";
import {payrollMonthToDate} from "@/lib/payroll-monthly.mjs";
import {monthClose} from "@/lib/month-close.mjs";
import {budgetWeek,payWeek} from "@/lib/legacy-money/finance/insights.js";
import {CATEGORIES,CATEGORY} from "@/lib/legacy-money/gastos/categories.js";
import {useMoney,usePayroll,useZzp} from "~/hooks/data";
import {Card,Empty,Kpi,Loading,Notice,PageTitle,Badge} from "~/components/ui";
import {Donut,Legend,LimitBar,PairBars,topSlices} from "~/components/charts";
import {cn,dayLong,dayShort,daysUntil,euro,lastMonths,monthLong,monthShort,todayAms} from "~/lib/format";
import {knabBalance} from "~/pages/ZzpBanco";
import {TimerCard} from "~/components/TimerCard";
import {quarterOf,vatQuarter,yearSummary,STATUS_LABEL,invoiceDisplayStatus} from "~/lib/zzp";

const EXPENSE_IDS=new Set(CATEGORIES.filter((c:any)=>c.kind==="expense").map((c:any)=>c.id));

export function Inicio(){
  const money=useMoney(),payroll=usePayroll(),zzp=useZzp();
  const today=todayAms();
  const data=money.data;
  const [month,setMonth]=useState("");
  useEffect(()=>{if(data&&(!month||!data.months.includes(month)))setMonth(data.month||"");},[data,month]);
  const view=data&&month?moneyMonthView(data,month):null;

  const flow=useMemo(()=>{
    if(!data?.months.length)return [];
    const end=data.months[0]!;
    return lastMonths(end,6).map(m=>{const v=data.months.includes(m)?moneyMonthView(data,m):null;
      return {key:m,label:monthShort(m),a:v?.earned??0,b:v?.spent??0};});
  },[data]);
  const slices=useMemo(()=>topSlices((view?.categories||[]).map(c=>({id:c.id,label:c.name,value:c.total}))),[view]);

  const week=useMemo(()=>{
    const weekly=(data?.budget as any)?.payload?.weekly;
    if(!data||!weekly||!Object.keys(weekly).length)return null;
    return budgetWeek(data.items,weekly,payWeek(today).start,EXPENSE_IDS,today);
  },[data,today]);

  const pay=useMemo(()=>payroll.data?payrollMonthToDate(payroll.data.rows,today):null,[payroll.data,today]);
  const close=useMemo(()=>data?monthClose({items:data.items as any,bankUpdatedThrough:data.bankUpdatedThrough,payrollRows:payroll.data?.rows||[],today}):null,[data,payroll.data,today]);
  const upcoming=useMemo(()=>(data?.fixedExpenses?.items||[]).filter(f=>f.nextDate&&f.nextDate>=today&&daysUntil(today,f.nextDate)<=30)
    .sort((a,b)=>a.nextDate!.localeCompare(b.nextDate!)).slice(0,5),[data,today]);
  const z=useMemo(()=>{
    if(!zzp.data)return null;
    const inv=zzp.data.invoices.map(r=>r.payload),exp=zzp.data.expenses.map(r=>r.payload),filed=zzp.data.filings.map(r=>r.payload.quarter);
    const y=yearSummary(today.slice(0,4),inv,exp,zzp.data.hours.map(r=>r.payload),filed,zzp.data.settings?.payload||{ib_reserve_pct:30},today);
    const q=vatQuarter(quarterOf(today),inv,exp,filed,today);
    const open=zzp.data.invoices.filter(r=>r.payload.status==="sent").map(r=>({...r.payload,shown:invoiceDisplayStatus(r.payload,today)}));
    return {y,q,open,hasData:inv.length+exp.length>0,knab:knabBalance(zzp.data)};
  },[zzp.data,today]);

  const greeting=(()=>{const h=Number(new Intl.DateTimeFormat("es-ES",{hour:"numeric",hour12:false,timeZone:"Europe/Amsterdam"}).format(new Date()));
    return h<6?"Buenas noches":h<14?"Buenos días":h<21?"Buenas tardes":"Buenas noches";})();

  if(money.isLoading)return <><PageTitle eyebrow="Inicio" title={greeting}/><Loading/></>;
  if(money.error)return <><PageTitle eyebrow="Inicio" title={greeting}/><Notice tone="error">No se pudieron cargar tus movimientos. No se muestran cifras parciales. Pulsa actualizar arriba.</Notice></>;
  if(!data?.txCount)return <><PageTitle eyebrow="Inicio" title={greeting}/>
    <Empty icon={<Wallet className="h-5 w-5"/>} title="Empieza importando un extracto" text="Sube el CSV de ING o el extracto de Revolut y aquí verás tu mes, tus gastos y tu ahorro."
      action={<Link to="/movimientos?t=importar" className="btn-gold"><FileUp className="h-4 w-4"/>Importar extracto</Link>}/>
    <div className="mt-4"><TimerCard compact/></div></>;

  const savings=view?.cash??0;
  return <div className="space-y-4 sm:space-y-5">
    <PageTitle eyebrow={dayLong(today)} title={greeting}
      action={<label><span className="sr-only">Mes</span>
        <select className="field min-h-10 w-auto pr-8 text-sm capitalize" value={month} onChange={e=>setMonth(e.target.value)}>
          {data.months.slice(0,18).map(m=><option key={m} value={m}>{monthLong(m)}</option>)}
        </select></label>}/>

    {(data.noRevolutStatement||(data.possibleRevolutGap??0)>0)&&<Notice tone="warn">Falta el extracto de Revolut de este periodo: el gasto puede estar incompleto. <Link className="text-gold underline" to="/movimientos?t=importar">Importar</Link></Notice>}

    {/* Temporizador ZZP: empezar/parar sin salir de Inicio */}
    <TimerCard compact/>

    {/* Héroe: balance del mes */}
    <section className="surface rim relative overflow-hidden p-5 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full opacity-40 blur-3xl" style={{background:"radial-gradient(circle, var(--wine), transparent 70%)"}}/>
      <div className="relative grid gap-5 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <div>
          <p className="eyebrow">Balance de {monthLong(month)}</p>
          <p className={cn("tabular mt-2 text-5xl leading-none font-semibold tracking-tight sm:text-6xl",savings>=0?"text-gold-gradient":"text-[color:var(--status-critical)]")}>{euro(savings,false)}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {view?.rate!=null?<>Has guardado el <strong className="text-foreground">{view.rate} %</strong> de lo que ganaste.</>:"Sin ingresos registrados este mes."}
            {view?.prev&&<> Mes anterior: {euro(view.prev.earned-view.prev.spent,false)}.</>}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Kpi label="Ingresos" value={euro(view?.earned,false)} icon={<ArrowDownRight className="h-4 w-4 text-[color:var(--series-1)]"/>} hint={view?.received?`+ ${euro(view.received,false)} de personas`:"Nómina y ayudas"}/>
          <Kpi label="Gastos" value={euro(view?.spent,false)} icon={<ArrowUpRight className="h-4 w-4 text-[color:var(--series-2)]"/>}
            hint={view?.prev?`${view.spent<=view.prev.spent?"−":"+"}${euro(Math.abs(view.spent-view.prev.spent),false)} vs mes anterior`:`${view?.count??0} movimientos`}
            tone={view?.prev?(view.spent<=view.prev.spent?"good":"bad"):"muted"}/>
          <Kpi label="En cuentas" value={euro(data.worth.accounts.length?data.worth.cash:null,false)} icon={<Landmark className="h-4 w-4 text-gold"/>}
            hint={data.worth.accounts.length?`Saldo a ${dayShort(data.worth.accounts.map(a=>a.date).sort().at(-1)||"")}`:"Sin saldo importado"}/>
          <Kpi label="Patrimonio" value={euro(data.worth.total,false)} icon={<PiggyBank className="h-4 w-4 text-gold"/>} hint={<Link to="/patrimonio" className="underline">Ver detalle</Link>}/>
        </div>
      </div>
    </section>

    <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.2fr_1fr]">
      <Card eyebrow="Últimos 6 meses" title="Lo que entra y lo que sale" action={<Legend items={[{color:"var(--series-1)",label:"Ingresos"},{color:"var(--series-2)",label:"Gastos"}]}/>}>
        <PairBars data={flow} a={{label:"Ingresos",color:"var(--series-1)"}} b={{label:"Gastos",color:"var(--series-2)"}} onSelect={k=>data.months.includes(k)&&setMonth(k)} selected={month}/>
        <p className="mt-2 text-xs text-muted-foreground">Toca un mes para verlo. Los traspasos entre tus cuentas no cuentan.</p>
      </Card>
      <Card eyebrow={monthLong(month)} title="En qué se fue el dinero"
        action={view?.uncategorized?<Link to="/movimientos"><Badge tone="warn">{view.uncategorized} sin categoría</Badge></Link>:null}>
        {slices.length?<Donut slices={slices} total={view?.spent??0} centerLabel="Gastado" size={170}/>
          :<p className="text-sm text-muted-foreground">Sin gastos categorizados este mes.</p>}
        <Link to="/movimientos" className="mt-3 inline-block text-xs text-gold underline">Ver movimientos</Link>
      </Card>
    </div>

    <div className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
      <Card eyebrow="Esta semana (mié a mar)" title="Presupuesto"
        action={week?<span className="tabular text-xs text-muted-foreground">{week.daysLeft?`${week.daysLeft} ${week.daysLeft===1?"día":"días"}`:""}</span>:null}>
        {!week?<div className="space-y-3"><p className="text-sm text-muted-foreground">Aún no tienes presupuesto semanal.</p>
          <Link to="/movimientos?t=presupuesto" className="btn-ghost">Crear presupuesto</Link></div>
        :<div className="space-y-3">
          <div className="flex items-baseline justify-between"><span className="tabular text-2xl font-semibold">{euro(week.left,false)}</span>
            <span className="text-xs text-muted-foreground">quedan de {euro(week.limit,false)}</span></div>
          {week.coverage!=="full"&&<p className="text-xs text-[color:var(--status-warning)]">Datos del banco hasta {dayShort(week.dataUntil||"")}: puede faltar gasto reciente.</p>}
          {week.rows.slice(0,4).map((r:any)=><LimitBar key={r.category} label={CATEGORY[r.category]?.name||r.category} icon={CATEGORY[r.category]?.icon} spent={r.spent} limit={r.limit}/>)}
          <Link to="/movimientos?t=presupuesto" className="text-xs text-gold underline">Ver todo</Link>
        </div>}
      </Card>

      <Card eyebrow="Nómina DHL" title={pay?.nextPayday?`Próximo cobro: ${dayShort(pay.nextPayday)}`:"Cobros del mes"}>
        {payroll.isLoading?<p className="text-sm text-muted-foreground">Consultando nóminas…</p>
        :!pay?<p className="text-sm text-muted-foreground">Sin nóminas registradas.</p>
        :<div className="space-y-3">
          <div className="flex items-baseline justify-between"><span className="tabular text-2xl font-semibold">{euro(pay.net,false)}</span>
            <span className="text-xs text-muted-foreground">{pay.paidWeeks} de {pay.totalWeeks} semanas</span></div>
          <ol className="flex gap-1.5" aria-label="Semanas de cobro del mes">
            {pay.weeks.map(w=><li key={w.date} className="min-w-0 flex-1">
              <div className={cn("h-2 rounded-full",w.state==="paid"?"bg-[color:var(--series-1)]":w.state==="missing"?"bg-[color:var(--status-warning)]":"bg-white/10")}/>
              <p className="mt-1 text-center text-[10px] text-muted-foreground">{dayShort(w.date)}</p>
            </li>)}
          </ol>
          {pay.missing>0&&<p className="text-xs text-[color:var(--status-warning)]">{pay.missing} nómina(s) ya cobradas sin subir. <Link to="/ingresos?t=subir" className="underline">Subir</Link></p>}
          {pay.previous&&<p className="text-xs text-muted-foreground">En {monthLong(pay.previous.month)} a esta altura: {euro(pay.previous.samePoint,false)}</p>}
        </div>}
      </Card>

      <Card eyebrow="Próximos 30 días" title="Cargos fijos" action={data.fixedExpenses?<span className="tabular text-xs text-muted-foreground">{euro(data.fixedExpenses.total,false)}/mes</span>:null}>
        {!upcoming.length?<p className="text-sm text-muted-foreground">No hay cargos fijos previstos en los próximos 30 días.</p>
        :<ul className="divide-y divide-hairline">{upcoming.map(f=><li key={f.key} className="flex items-center gap-3 py-2 text-sm">
          <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground"/>
          <span className="min-w-0 flex-1 truncate">{f.name}</span>
          <span className="text-xs text-muted-foreground">{dayShort(f.nextDate!)}</span>
          <span className="tabular w-16 text-right font-semibold">{euro(f.monthly,false)}</span>
        </li>)}</ul>}
        <Link to="/movimientos?t=fijos" className="mt-2 inline-block text-xs text-gold underline">Gastos fijos y suscripciones</Link>
      </Card>

      <Card eyebrow="ZZP · Nodalys" title="Lo que no es tuyo todavía" className="md:col-span-1">
        {!z?<p className="text-sm text-muted-foreground">Consultando…</p>
        :!z.hasData?<div className="space-y-3"><p className="text-sm text-muted-foreground">Registra tu primera factura o gasto de Nodalys para ver el BTW y la reserva de impuestos.</p>
          <Link to="/zzp?t=facturas" className="btn-ghost"><Building2 className="h-4 w-4"/>Ir a ZZP</Link></div>
        :<div className="space-y-3">
          <div className="flex items-baseline justify-between"><span className="tabular text-2xl font-semibold">{euro(z.y.reserveTotal,false)}</span><span className="text-xs text-muted-foreground">apartar</span></div>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">BTW {z.q.label} (hasta {dayShort(z.q.deadline)})</dt><dd className="tabular">{euro(z.q.payable)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Reserva impuesto renta</dt><dd className="tabular">{euro(z.y.ibReserve)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Pendiente de cobro</dt><dd className="tabular">{euro(z.y.outstanding)}</dd></div>
            {z.knab&&<div className="flex justify-between"><dt className="text-muted-foreground">Saldo Knab</dt><dd className="tabular">{euro(z.knab.amount)}</dd></div>}
          </dl>
          {z.open.filter(o=>o.shown==="overdue").map(o=><p key={o.number} className="text-xs text-[color:var(--status-critical)]">{o.number} {STATUS_LABEL.overdue.toLowerCase()} desde {dayShort(o.due_date)}</p>)}
          <Link to="/zzp" className="text-xs text-gold underline">Abrir ZZP</Link>
        </div>}
      </Card>

      {close&&<Card eyebrow="Rutina" title={close.complete?`${monthLong(close.month)} cerrado`:`Cerrar ${monthLong(close.month)}: ${close.done} de ${close.total}`} className="md:col-span-1 xl:col-span-2">
        <ul className="grid gap-2 sm:grid-cols-2">{close.steps.map(s=><li key={s.id} className={cn("flex items-start gap-2.5 rounded-xl border p-3",s.done?"border-hairline":"border-gold/35 bg-gold/[0.05]")}>
          {s.done?<CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--status-good)]" aria-label="Hecho"/>:<CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-label="Pendiente"/>}
          <span className="min-w-0"><span className="block text-sm font-semibold">{s.title}</span><span className="block text-xs text-muted-foreground">{s.detail}</span>
            {!s.done&&<Link className="text-xs text-gold underline" to={s.action==="import"?"/movimientos?t=importar":s.action==="payroll"?"/ingresos?t=nominas":"/movimientos"}>
              {s.action==="import"?"Importar":s.action==="payroll"?"Revisar nóminas":"Categorizar"}</Link>}</span>
        </li>)}</ul>
      </Card>}
    </div>
  </div>;
}
