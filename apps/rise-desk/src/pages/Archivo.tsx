import {useDeferredValue,useMemo,useState} from "react";
import {Link} from "react-router-dom";
import {Archive as ArchiveIcon,BookmarkCheck,ChevronLeft,ChevronRight,Search} from "lucide-react";
import {Empty,Loading,PageTitle,Segmented,Tabs,useTab} from "~/components/ui";
import {BackendState} from "~/components/desk";
import {articlePath} from "~/components/paper";
import {useArchive,useEditionIndex,useToday,type ArchiveQuery} from "~/hooks/data";
import {CATEGORIES,CATEGORY_LABEL,categoryOf,isArticle,longDate,monthGrid,monthLabel,shiftMonth,shortDate,type Category,type DayStat} from "~/lib/editorial";
import {cn} from "~/lib/desk";

const IDS=["ediciones","buscar"] as const;
const WEEK=["L","M","X","J","V","S","D"];

/** Hemeroteca: ediciones anteriores por calendario, mes y año, y buscador global. No se mezcla con Hoy. */
export function Archivo(){
  const [tab,setTab]=useTab(IDS,"ediciones");
  return <div className="mx-auto max-w-4xl">
    <PageTitle eyebrow="Rise Desk · hemeroteca" title="Archivo" subtitle="Todas las ediciones anteriores, completas. Nada se borra: lo archivado también aparece al buscar."/>
    <Tabs label="Archivo" value={tab} onChange={setTab} tabs={[{id:"ediciones",label:"Ediciones"},{id:"buscar",label:"Buscar"}]}/>
    {tab==="ediciones"?<Ediciones/>:<Buscar/>}
  </div>;
}

function Ediciones(){
  const today=useToday();
  const q=useEditionIndex();
  const days=(q.data??[]).filter(d=>d.date<today);
  const byDate=useMemo(()=>new Map(days.map(d=>[d.date,d])),[days]);
  const [pick,setYm]=useState<string|null>(null);
  const ym=pick??days[0]?.date.slice(0,7)??today.slice(0,7);
  const months=useMemo(()=>{
    const m=new Map<string,DayStat[]>();for(const d of days){const k=d.date.slice(0,7);m.set(k,[...(m.get(k)??[]),d]);}
    return m;},[days]);
  const years=[...new Set([...months.keys()].map(k=>k.slice(0,4)))];
  if(q.isLoading)return <Loading/>;
  if(q.error)return <BackendState error={q.error}/>;
  if(!days.length)return <Empty icon={<ArchiveIcon className="h-5 w-5"/>} title="Aún no hay ediciones anteriores" text="Cada edición pasa aquí a medianoche (hora de Amsterdam)."/>;
  const inMonth=months.get(ym)??[];
  return <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_1fr]">
    <section aria-label="Calendario">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className="icon-btn h-9 w-9" aria-label="Mes anterior" onClick={()=>setYm(shiftMonth(ym,-1))}><ChevronLeft className="h-4 w-4"/></button>
        <h2 className="font-display text-xl first-letter:uppercase">{monthLabel(ym)}</h2>
        <button type="button" className="icon-btn h-9 w-9" aria-label="Mes siguiente" disabled={ym>=today.slice(0,7)} onClick={()=>setYm(shiftMonth(ym,1))}><ChevronRight className="h-4 w-4"/></button>
      </div>
      <table className="w-full table-fixed text-center text-sm">
        <thead><tr>{WEEK.map(w=><th key={w} className="pb-1 text-[11px] font-semibold text-muted-foreground">{w}</th>)}</tr></thead>
        <tbody>{monthGrid(ym).map((week,i)=><tr key={i}>{week.map((d,j)=>{
          const s=d?byDate.get(d):undefined;
          return <td key={j} className="p-0.5">{d&&(s
            ?<Link to={`/edicion/${d}`} aria-label={`Edición del ${longDate(d)}: ${s.items} publicaciones`}
              className="flex aspect-square flex-col items-center justify-center rounded-lg border border-learn/40 bg-learn/10 font-semibold text-foreground hover:bg-learn/20">
              <span className="tabular">{Number(d.slice(8))}</span><span className="text-[9px] font-normal text-muted-foreground tabular">{s.items}</span></Link>
            :<span className={cn("flex aspect-square items-center justify-center rounded-lg tabular",d===today?"text-learn":"text-muted-foreground/50")}>{Number(d.slice(8))}</span>)}</td>;})}</tr>)}</tbody>
      </table>
      <div className="mt-5 space-y-2">{years.map(y=><div key={y}>
        <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">{y}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">{[...months.keys()].filter(k=>k.startsWith(y)).map(k=>
          <button key={k} type="button" onClick={()=>setYm(k)} className={cn("min-h-8 rounded-full border px-3 text-xs font-semibold first-letter:uppercase",
            k===ym?"border-learn/60 bg-learn/15 text-foreground":"border-hairline text-muted-foreground")}>{monthLabel(k).split(" ")[0]} · {months.get(k)!.length}</button>)}</div>
      </div>)}</div>
    </section>
    <section aria-labelledby="ed-mes">
      <h2 id="ed-mes" className="kicker mb-2 first-letter:uppercase">Ediciones de {monthLabel(ym)}</h2>
      {inMonth.length?<ul className="divide-y divide-hairline border-t border-hairline">{inMonth.map(d=><li key={d.date}>
        <Link to={`/edicion/${d.date}`} className="flex items-baseline justify-between gap-3 py-3 hover:bg-foreground/[0.02]">
          <span className="font-read text-[1.05rem] text-foreground first-letter:uppercase">{longDate(d.date)}</span>
          <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular">
            <span>{d.articles} informe{d.articles===1?"":"s"} · {d.items} en total</span>
            {d.unread>0?<span className="font-semibold text-learn">{d.unread} sin leer</span>:<span>leída</span>}
            {d.saved>0&&<span className="inline-flex items-center gap-0.5 text-learn"><BookmarkCheck className="h-3 w-3"/>{d.saved}</span>}
          </span>
        </Link></li>)}</ul>
        :<p className="py-4 text-sm text-muted-foreground">No hay ediciones este mes.</p>}
    </section>
  </div>;
}

function Buscar(){
  const [f,setF]=useState<ArchiveQuery>({q:"",from:"",to:"",state:"todos"});
  const [cat,setCat]=useState<Category|"">("");
  const query=useDeferredValue(f);
  const q=useArchive(query);
  const list=(q.data??[]).filter(i=>!cat||categoryOf(i)===cat);
  return <>
    <div className="mb-4 space-y-3">
      <label className="relative block"><span className="sr-only">Buscar</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden/>
        <input className="field pl-9" type="search" placeholder="Buscar en títulos, resúmenes e informes" value={f.q} onChange={e=>setF({...f,q:e.target.value})}/></label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="col-span-2 block sm:col-span-1"><span className="label">Categoría</span>
          <select className="field" value={cat} onChange={e=>setCat(e.target.value as Category|"")}>
            <option value="">Todas</option>{CATEGORIES.map(c=><option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</select></label>
        <label className="block"><span className="label">Desde</span><input className="field" type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></label>
        <label className="block"><span className="label">Hasta</span><input className="field" type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></label>
      </div>
      <Segmented label="Estado" value={f.state} onChange={v=>setF({...f,state:v})} options={[
        {id:"todos",label:"Todos"},{id:"no_leidos",label:"No leídos"},{id:"guardados",label:"Guardados"},{id:"archivados",label:"Archivados"}]}/>
    </div>
    {q.isLoading?<Loading/>:q.error?<BackendState error={q.error}/>:list.length?<>
      <p className="mb-2 text-xs text-muted-foreground" aria-live="polite">{list.length} resultado{list.length===1?"":"s"}</p>
      <ul className="divide-y divide-hairline border-t border-hairline">{list.map(i=><li key={i.id}>
        <Link to={articlePath(i)} className="flex items-start gap-3 py-3 hover:bg-foreground/[0.02]">
          <span className="w-14 shrink-0 pt-0.5 text-[11px] text-muted-foreground tabular">{shortDate(i.feed_date)}</span>
          <span className="min-w-0 flex-1">
            <span className={cn("font-read text-[1.02rem]",i.read_at?"text-foreground/85":"font-semibold text-foreground")}>{i.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>{CATEGORY_LABEL[categoryOf(i)]}</span><span>· {isArticle(i)?"Informe":"Breve"}</span>
              {!i.read_at&&<span className="font-semibold text-learn">· sin leer</span>}
              {i.saved_at&&<span>· guardado</span>}{i.archived_at&&<span>· archivado</span>}
            </span>
          </span>
        </Link></li>)}</ul></>
      :<Empty icon={<ArchiveIcon className="h-5 w-5"/>} title="Sin resultados" text="Prueba con otra palabra o quita algún filtro."/>}
  </>;
}
