import {useMemo,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link} from "react-router-dom";
import {AlertTriangle,Download,FileText,Receipt} from "lucide-react";
import {payrollByPayMonth,payrollMonthToDate} from "@/lib/payroll-monthly.mjs";
import {payrollOutliers} from "@/lib/payroll-outliers.mjs";
import {downloadPayrollDocument,type PayrollDocument} from "@/lib/payroll-overview.mjs";
import {backendEnvironmentForHost} from "@/lib/nocturne-environment.mjs";
import {PayrollUpload} from "@/components/rise/PayrollUpload";
import {PayrollReview} from "@/components/rise/PayrollReview";
import {ShiftTrackerEditor} from "@/components/rise/ShiftTrackerEditor";
import {ShiftPayrollReport} from "@/components/rise/ShiftPayrollReport";
import {useMoney,usePayroll,useSession} from "~/hooks/data";
import {Badge,Card,Empty,Kpi,Loading,Notice,PageTitle,Tabs,useTab} from "~/components/ui";
import {Bars,Legend,Trend} from "~/components/charts";
import {cn,dayShort,euro,lastMonths,monthLong,monthShort,todayAms} from "~/lib/format";

const TAB_IDS=["resumen","nominas","subir","turnos"] as const;
const STATUS:Record<string,{label:string;tone:"good"|"warn"|"bad"|"neutral"}>={approved:{label:"Aprobada",tone:"good"},reviewed:{label:"Revisada",tone:"good"},
  pending:{label:"Pendiente",tone:"warn"},rejected:{label:"Rechazada",tone:"bad"},not_required:{label:"Sin revisión",tone:"neutral"}};

export function Ingresos(){
  const [tab,setTab]=useTab(TAB_IDS,"resumen");
  const payroll=usePayroll();
  const pendingCount=payroll.data?.rows.filter(r=>r.review_status==="pending").length||0;
  const staging=typeof window!=="undefined"&&backendEnvironmentForHost(window.location.hostname)!=="production"&&import.meta.env.VITE_NOCTURNE_RELEASE_TARGET!=="production";
  return <div className="space-y-4">
    <PageTitle eyebrow="Ingresos" title="Lo que ganas" subtitle="Nóminas semanales de SD Worx sumadas por mes de cobro (cobras cada miércoles)."/>
    <Tabs label="Apartados de Ingresos" value={tab} onChange={setTab} tabs={[{id:"resumen",label:"Resumen"},{id:"nominas",label:"Nóminas",badge:pendingCount||null},{id:"subir",label:"Subir nómina"},{id:"turnos",label:"Turnos"}]}/>
    {payroll.isLoading&&tab!=="subir"&&tab!=="turnos"&&<Loading/>}
    {payroll.error&&<Notice tone="error">No se pudo consultar el historial de nóminas. No se muestra un acumulado parcial.</Notice>}
    {tab==="resumen"&&payroll.data&&<Resumen/>}
    {tab==="nominas"&&payroll.data&&<Lista/>}
    {tab==="subir"&&<div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]"><PayrollUpload/>
      <Card eyebrow="Cómo funciona" title="Tu nómina, en 3 pasos">
        <ol className="list-decimal space-y-2 pl-5 text-sm text-platinum/85">
          <li>Descarga el PDF de la nómina de SD Worx.</li><li>Súbelo aquí: se lee en tu móvil y ves los importes antes de enviar nada.</li>
          <li>Confirma. Queda pendiente de revisión hasta que la apruebes en «Nóminas».</li></ol>
        <UploadStatus staging={staging}/>
      </Card></div>}
    {tab==="turnos"&&<div className="space-y-4"><ShiftTrackerEditor/><ShiftPayrollReport/></div>}
  </div>;
}

/** Pregunta al servidor si la subida está configurada (sin tocar ninguna clave). */
function UploadStatus({staging}:{staging:boolean}){
  const q=useQuery({queryKey:["payroll-upload-status"],staleTime:300_000,retry:1,
    queryFn:async()=>{const r=await fetch("/api/payroll-upload",{headers:{accept:"application/json"}});if(!r.ok)throw Error(String(r.status));return (await r.json()) as {configured:boolean};}});
  if(q.isLoading)return null;
  if(q.error)return <Notice tone="warn" className="mt-3">No se pudo comprobar el servidor de subida. Si falla al enviar, vuelve a intentarlo con conexión.</Notice>;
  if(q.data?.configured)return <Notice tone="ok" className="mt-3">Servidor de subida listo.</Notice>;
  return <Notice tone="warn" className="mt-3">La subida está desactivada{staging?" en este entorno de pruebas":""}: falta la clave de servidor de Supabase en Vercel. Puedes leer la nómina y ver los importes, pero no enviarla todavía.</Notice>;
}

function Resumen(){
  const payroll=usePayroll(),money=useMoney();
  const today=todayAms();
  const rows=payroll.data!.rows;
  const byMonth=useMemo(()=>payrollByPayMonth(rows),[rows]);
  const mtd=useMemo(()=>payrollMonthToDate(rows,today),[rows,today]);
  // Solo meses completos (el mes en curso se ve en «Semana a semana») y desde el primer mes con nóminas.
  const prevMonth=lastMonths(today.slice(0,7),2)[0]!;
  const allMonths=lastMonths(prevMonth,12).map(m=>{const x=byMonth.find(b=>b.month===m);return {key:m,label:monthShort(m),v:x?x.net:null};});
  const firstData=allMonths.findIndex(x=>x.v!=null);
  const trend=firstData<0?[]:allMonths.slice(firstData);
  const full=byMonth.filter(m=>m.month<today.slice(0,7)).slice(0,6);
  const avg=full.length?Math.round(full.reduce((s,m)=>s+m.net,0)/full.length):null;
  const weeks=(mtd?.weeks||[]).map(w=>({key:w.date,label:dayShort(w.date),v:w.net??0,
    color:w.state==="paid"?"var(--series-1)":w.state==="missing"?"var(--status-warning)":"oklch(1 0 0 / 12%)",
    note:w.state==="paid"?"Cobrado":w.state==="missing"?"Cobrado sin subir":"Próximo"}));
  // Conciliación: neto de nóminas del mes frente a lo que entró en el banco como nómina.
  const [month,setMonth]=useState(()=>lastMonths(today.slice(0,7),2)[0]!);
  const slips=byMonth.find(m=>m.month===month);
  const bank=Math.round(((money.data?.items||[]) as any[]).filter(i=>i.category==="nomina"&&i.amount>0&&String(i.date).startsWith(month)).reduce((s,i)=>s+i.amount,0)*100)/100;
  const diff=slips?Math.round((bank-slips.net)*100)/100:null;
  if(!rows.length)return <Empty icon={<Receipt className="h-5 w-5"/>} title="Aún no hay nóminas" text="Sube tu primera nómina de SD Worx y aquí verás el acumulado del mes y su evolución." action={<Link to="?t=subir" className="btn-gold">Subir nómina</Link>}/>;
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <Kpi label={`Neto ${monthShort(today.slice(0,7))}`} value={euro(mtd?.net??null,false)} hint={mtd?`${mtd.paidWeeks} de ${mtd.totalWeeks} semanas`:undefined}/>
      <Kpi label={`Año ${today.slice(0,4)}`} value={euro(mtd?.ytd??null,false)} hint="Neto cobrado"/>
      <Kpi label="Media mensual" value={euro(avg,false)} hint={full.length?`Últimos ${full.length} meses`:"Sin meses completos"}/>
      <Kpi label="Horas del mes" value={mtd?.hours?`${Math.round(mtd.hours)} h`:"—"} hint={mtd?.nextPayday?`Próximo cobro ${dayShort(mtd.nextPayday)}`:undefined}/>
    </div>
    {mtd&&mtd.missing>0&&<Notice tone="warn">{mtd.missing} semana(s) ya cobradas sin nómina subida. <Link to="?t=subir" className="text-gold underline">Subir ahora</Link></Notice>}
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card eyebrow="Meses completos" title="Neto cobrado por mes">
        {trend.length<2?<p className="text-sm text-muted-foreground">Hacen falta al menos dos meses completos con nóminas.</p>:<Trend data={trend} label="Neto" color="var(--series-1)" height={220} refValue={avg??undefined} refLabel={avg?"media":undefined}/>}
      </Card>
      <Card eyebrow={monthLong(today.slice(0,7))} title="Semana a semana" action={<Legend items={[{color:"var(--series-1)",label:"Cobrado"},{color:"var(--status-warning)",label:"Sin subir"}]}/>}>
        {weeks.length?<Bars data={weeks} label="Neto" height={200}/>:<p className="text-sm text-muted-foreground">Sin datos este mes.</p>}
        {mtd?.previous&&<p className="mt-2 text-xs text-muted-foreground">En {monthLong(mtd.previous.month)}, a esta altura, llevabas {euro(mtd.previous.samePoint,false)}.</p>}
      </Card>
    </div>
    <Card eyebrow="Conciliación" title="¿Cuadra la nómina con el banco?"
      action={<select aria-label="Mes" className="field min-h-9 w-auto text-xs capitalize" value={month} onChange={e=>setMonth(e.target.value)}>
        {lastMonths(today.slice(0,7),12).reverse().map(m=><option key={m} value={m}>{monthLong(m)}</option>)}</select>}>
      {!slips?<p className="text-sm text-muted-foreground">No hay nóminas con cobro en {monthLong(month)}.</p>:<div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <Kpi label="Nóminas" value={euro(slips.net,false)} hint={`${slips.slips.length} ${slips.slips.length===1?"nómina":"nóminas"}`}/>
          <Kpi label="Banco" value={euro(bank,false)} hint="Entradas «Nómina»"/>
          <Kpi label="Diferencia" value={euro(diff,false)} tone={diff!=null&&Math.abs(diff)<1?"good":"warn"} hint={diff!=null&&Math.abs(diff)<1?"Cuadra":"Revisa"}/>
        </div>
        {diff!=null&&Math.abs(diff)>=1&&<p className="text-xs text-muted-foreground">Una diferencia puede venir de un extracto sin importar, una nómina sin subir o un cobro que cae en otro mes.</p>}
      </div>}
    </Card>
    {money.data&&<OtrosIngresos/>}
  </div>;
}

function OtrosIngresos(){
  const money=useMoney();const today=todayAms();
  const items=((money.data?.items||[]) as any[]).filter(i=>i.amount>0&&["toeslagen","personas_recibido","otros_ingresos"].includes(i.category)&&String(i.date)>=lastMonths(today.slice(0,7),3)[0]!+"-01");
  if(!items.length)return null;
  const label:Record<string,string>={toeslagen:"Ayudas",personas_recibido:"De personas",otros_ingresos:"Otros"};
  return <Card eyebrow="Últimos 3 meses" title="Otros ingresos">
    <ul className="divide-y divide-hairline">{items.slice(0,12).map(i=><li key={i.id} className="flex items-center gap-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate">{i.merchant}</span><Badge>{label[i.category]}</Badge>
      <span className="text-xs text-muted-foreground">{dayShort(i.date)}</span><span className="tabular w-20 text-right">{euro(i.amount,false)}</span>
    </li>)}</ul>
  </Card>;
}

function Lista(){
  const {client,uid}=useSession();
  const payroll=usePayroll();
  const data=payroll.data!;
  const outliers=new Map(payrollOutliers(data.rows).map((x:any)=>[x.id,x.outlier]));
  const [busy,setBusy]=useState("");const [err,setErr]=useState("");
  async function download(doc:PayrollDocument){
    if(!client)return;setBusy(doc.id);setErr("");
    try{const r=await downloadPayrollDocument(client,uid,doc);const url=URL.createObjectURL(r.blob),a=document.createElement("a");
      a.href=url;a.download=r.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
    catch(e){setErr(e instanceof Error?e.message:"No se pudo descargar.");}finally{setBusy("");}
  }
  if(!data.rows.length)return <Empty icon={<FileText className="h-5 w-5"/>} title="Sin nóminas" text="Sube tu primera nómina en «Subir nómina»."/>;
  return <div className="space-y-3">
    <p className="text-xs text-muted-foreground">{data.rows.length} nóminas · {data.approvedCount} revisadas · <span className={data.unresolvedAnomalies?"text-[color:var(--status-warning)]":""}>{data.unresolvedAnomalies} avisos abiertos</span></p>
    {err&&<Notice tone="error">{err}</Notice>}
    <ul className="space-y-2">{data.rows.map(p=>{const st=STATUS[String(p.review_status)]||{label:p.review_status||"Sin estado",tone:"neutral" as const};const o=outliers.get(p.id) as any;
      return <li key={p.id}><details className="group surface overflow-hidden">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.period_label||p.period_end||"Periodo"}</span>
            <span className="text-xs text-muted-foreground">{p.payment_date?`Cobro ${dayShort(p.payment_date)}`:"Sin fecha de cobro"} · {p.worked_hours??"—"} h</span></span>
          {o&&<AlertTriangle className="h-4 w-4 text-[color:var(--status-warning)]" aria-label="Neto inusual"/>}
          <Badge tone={st.tone}>{st.label}</Badge>
          <span className="tabular w-24 text-right text-sm font-semibold">{euro(p.net_payment??p.net_salary)}</span>
        </summary>
        <div className="space-y-3 border-t border-hairline px-4 py-3 text-sm">
          <div className="grid grid-cols-3 gap-2"><Kpi label="Bruto" value={euro(p.gross_salary,false)}/><Kpi label="Neto" value={euro(p.net_payment??p.net_salary,false)}/><Kpi label="€/hora" value={p.hourly_rate?euro(p.hourly_rate):"—"}/></div>
          {o&&<Notice tone="warn">Neto {euro(o.net)}: {Math.round(o.ratio*100)} % de lo habitual ({euro(o.usualNet)}). {o.question}</Notice>}
          {p.lineItems.length>0&&<ul className="divide-y divide-hairline rounded-xl border border-hairline px-3">{p.lineItems.map(i=><li key={i.id} className="flex justify-between gap-3 py-1.5 text-xs">
            <span className="min-w-0 break-words text-muted-foreground">{i.label_original||i.code}</span><span className="tabular">{euro(i.amount)}</span></li>)}</ul>}
          <PayrollReview row={p}/>
          {p.document?.storage_path_archive||p.document?.storage_path_raw
            ?<button type="button" className="btn-ghost" disabled={!!busy} onClick={()=>void download(p.document!)}><Download className="h-4 w-4"/>{busy===p.document?.id?"Descargando…":"Descargar PDF"}</button>
            :<p className={cn("text-xs text-muted-foreground")}>Documento original no disponible.</p>}
        </div>
      </details></li>;})}</ul>
  </div>;
}
