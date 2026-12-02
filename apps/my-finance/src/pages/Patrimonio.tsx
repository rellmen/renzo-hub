import {useMemo} from "react";
import {useQuery} from "@tanstack/react-query";
import {Landmark,Target,TrendingUp,CreditCard} from "lucide-react";
import {loadBankTxs} from "@/lib/legacy-money/finance/data.js";
import {netWorthHistory} from "@/lib/legacy-money/finance/networth.js";
import {AssetValuationEditor} from "@/components/rise/AssetValuationEditor";
import {FinancialGoals} from "@/components/rise/FinancialGoals";
import {useMoney,useSession,useZzp} from "~/hooks/data";
import {knabBalance} from "~/pages/ZzpBanco";
import {Building2} from "lucide-react";
import {Badge,Card,Empty,Kpi,Loading,Notice,PageTitle,Progress,Tabs,useTab} from "~/components/ui";
import {Trend} from "~/components/charts";
import {dayShort,euro,lastMonths,monthShort,todayAms} from "~/lib/format";

const TAB_IDS=["resumen","objetivos","valoraciones"] as const;

function useWorthHistory(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["money-worth-history",uid],enabled:!!client&&!!uid,staleTime:60000,queryFn:async()=>{
    const [txs,assets]=await Promise.all([loadBankTxs(client!,uid),client!.from("hub_records").select("id,payload,updated_at").eq("owner_id",uid).eq("domain","money").eq("record_type","money_asset").limit(1000)]);
    if(assets.error)throw Error("No se pudieron cargar las valoraciones.");
    return {txs,assets:assets.data||[]};
  }});
}

export function Patrimonio(){
  const [tab,setTab]=useTab(TAB_IDS,"resumen");
  const money=useMoney();
  return <div className="space-y-4">
    <PageTitle eyebrow="Patrimonio" title="Lo que tienes" subtitle="Saldos de tus cuentas, inversiones y deudas, y tus objetivos de ahorro."/>
    <Tabs label="Apartados de Patrimonio" value={tab} onChange={setTab} tabs={[{id:"resumen",label:"Resumen"},{id:"objetivos",label:"Objetivos",badge:money.data?.goals.length||null},{id:"valoraciones",label:"Inversiones y deudas"}]}/>
    {money.isLoading&&<Loading/>}
    {money.error&&<Notice tone="error">No se pudieron cargar tus datos.</Notice>}
    {money.data&&tab==="resumen"&&<Resumen/>}
    {money.data&&tab==="objetivos"&&<Objetivos/>}
    {tab==="valoraciones"&&<div className="grid gap-4 lg:grid-cols-[1fr_1fr]"><AssetValuationEditor/>
      <Card eyebrow="Cómo funciona" title="Valoraciones a mano"><ul className="space-y-2 text-sm text-platinum/85">
        <li>Cada vez que guardas una inversión o deuda se crea una valoración con fecha; la última cuenta.</li>
        <li>Los saldos de ING y Revolut salen solos de los extractos.</li>
        <li>Si una valoración tiene más de 45 días, se marca como antigua.</li></ul></Card></div>}
  </div>;
}

function Resumen(){
  const money=useMoney();const hist=useWorthHistory();const today=todayAms();
  const w=money.data!.worth;
  const series=useMemo(()=>{
    if(!hist.data||!money.data)return [];
    const months=lastMonths(today.slice(0,7),12).filter(m=>money.data!.months.includes(m)||m===today.slice(0,7));
    const h=netWorthHistory(hist.data.txs,hist.data.assets,months) as {month:string;total:number}[];
    return h.map(x=>({key:x.month,label:monthShort(x.month),v:x.total}));
  },[hist.data,money.data,today]);
  if(w.total==null)return <Empty icon={<Landmark className="h-5 w-5"/>} title="Sin saldos todavía" text="Importa un extracto de ING (incluye el saldo) o añade una inversión o deuda."/>;
  const first=series[0]?.v,last=series.at(-1)?.v;
  const change=first!=null&&last!=null&&series.length>1?last-first:null;
  return <div className="space-y-4">
    <section className="surface rim p-5 sm:p-7">
      <p className="eyebrow">Patrimonio neto</p>
      <p className="tabular mt-2 text-5xl leading-none font-semibold tracking-tight text-gold-gradient sm:text-6xl">{euro(w.total,false)}</p>
      {change!=null&&<p className="mt-2 text-sm text-muted-foreground">{change>=0?"+":"−"}{euro(Math.abs(change),false)} en {series.length} meses</p>}
      {w.stale>0&&<p className="mt-2 text-xs text-[color:var(--status-warning)]">{w.stale} saldo(s) con más de 45 días: actualízalos.</p>}
    </section>
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      <Kpi label="Cuentas" value={euro(w.cash,false)} icon={<Landmark className="h-4 w-4 text-[color:var(--series-1)]"/>}/>
      <Kpi label="Inversiones" value={euro(w.invested,false)} icon={<TrendingUp className="h-4 w-4 text-[color:var(--series-3)]"/>}/>
      <Kpi label="Deudas" value={euro(w.owed,false)} icon={<CreditCard className="h-4 w-4 text-[color:var(--series-2)]"/>}/>
    </div>
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <Card eyebrow="Cierre de cada mes" title="Evolución del patrimonio">
        {hist.isLoading?<p className="text-sm text-muted-foreground">Calculando…</p>:series.length>1?<Trend data={series} label="Patrimonio" color="var(--gold)" height={230}/>
          :<p className="text-sm text-muted-foreground">Hacen falta al menos dos meses con saldo para ver la evolución.</p>}
      </Card>
      <Card eyebrow="Detalle" title="Cuentas y valoraciones" pad={false}>
        <ul className="divide-y divide-hairline">
          {w.accounts.map(a=><li key={a.key} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <Landmark className="h-4 w-4 shrink-0 text-[color:var(--series-1)]"/>
            <span className="min-w-0 flex-1"><span className="block text-sm">{a.bank}</span><span className="text-[11px] text-muted-foreground">Saldo a {dayShort(a.date)}</span></span>
            {a.stale&&<Badge tone="warn">Antiguo</Badge>}<span className="tabular text-sm font-semibold">{euro(a.balance)}</span></li>)}
          {w.investments.map(v=><li key={"i"+v.name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <TrendingUp className="h-4 w-4 shrink-0 text-[color:var(--series-3)]"/><span className="min-w-0 flex-1 truncate text-sm">{v.name}</span>
            {v.stale&&<Badge tone="warn">Antiguo</Badge>}<span className="tabular text-sm font-semibold">{euro(v.value)}</span></li>)}
          {w.debts.map(v=><li key={"d"+v.name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <CreditCard className="h-4 w-4 shrink-0 text-[color:var(--series-2)]"/><span className="min-w-0 flex-1 truncate text-sm">{v.name}</span>
            {v.stale&&<Badge tone="warn">Antiguo</Badge>}<span className="tabular text-sm font-semibold">− {euro(v.value)}</span></li>)}
        </ul>
        <KnabRow/>
      </Card>
    </div>
  </div>;
}

function Objetivos(){
  const money=useMoney();const goals=money.data!.goals;
  return <div className="space-y-4">
    {goals.length?<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{goals.map(g=>{const p=g.progress;const pctv=p?.pct??0;
      const tone=p?.status==="done"?"good":(p?.status==="late"?"bad":"neutral");
      return <Card key={g.id} eyebrow={g.type==="emergency"?"Fondo de emergencia":g.type==="target"?"Meta con fecha":"Inversión mensual"} title={g.title}>
        {!p||p.status==="nodata"?<p className="text-sm text-muted-foreground">{p?.reason||"Faltan datos para calcularlo."}</p>:<div className="space-y-2">
          <div className="flex items-baseline justify-between"><span className="tabular text-2xl font-semibold">{pctv} %</span>
            <Badge tone={p.status==="done"?"good":p.status==="late"?"bad":"info"}>{p.status==="done"?"Conseguido":p.status==="late"?"Plazo pasado":"En marcha"}</Badge></div>
          <Progress value={pctv} tone={tone} label={g.title}/>
          <p className="text-xs text-muted-foreground">Llevas {euro(p.current??null,false)} · faltan {euro(p.missing??null,false)}{p.perWeek!=null?` · ${euro(p.perWeek,false)}/semana para llegar`:""}</p>
        </div>}
      </Card>;})}</div>
    :<Empty icon={<Target className="h-5 w-5"/>} title="Sin objetivos" text="Crea un fondo de emergencia, una meta con fecha o un aporte mensual a inversión."/>}
    <FinancialGoals data={money.data}/>
  </div>;
}

function KnabRow(){
  const zzp=useZzp();const b=zzp.data?knabBalance(zzp.data):null;
  if(!b)return <p className="px-4 pt-2 pb-4 text-xs text-muted-foreground sm:px-5">Importa el extracto de Knab en ZZP › Banco para ver aquí el dinero de Nodalys.</p>;
  return <div className="border-t border-hairline">
    <div className="flex items-center gap-3 px-4 py-3 sm:px-5"><Building2 className="h-4 w-4 shrink-0 text-gold"/>
      <span className="min-w-0 flex-1"><span className="block text-sm">Nodalys · Knab</span><span className="text-[11px] text-muted-foreground">Saldo a {dayShort(b.date)} · no suma al total</span></span>
      <span className="tabular text-sm font-semibold">{euro(b.amount)}</span></div>
    <p className="px-4 pb-4 text-xs text-muted-foreground sm:px-5">Parte es BTW y reserva de impuestos: mira ZZP › Resumen para saber cuánto es libre.</p>
  </div>;
}
