import {useDeferredValue,useState} from "react";
import {Link} from "react-router-dom";
import {Archive as ArchiveIcon,Search} from "lucide-react";
import {Badge,Empty,Loading,PageTitle,Segmented} from "~/components/ui";
import {BackendState} from "~/components/desk";
import {useArchive,type ArchiveQuery} from "~/hooks/data";
import {KIND_LABEL,SECTIONS,SECTION_LABEL,dayLabel,isReport,isUnread,sectionOf,type FeedKind,type Section} from "~/lib/desk";

const KINDS:FeedKind[]=["news","report","job","zzp","freelance","note"];

export function Archivo(){
  const [f,setF]=useState<ArchiveQuery>({q:"",from:"",to:"",state:"todos"});
  const [section,setSection]=useState<Section|"">("");
  const [kind,setKind]=useState<FeedKind|"">("");
  const query=useDeferredValue(f);
  const q=useArchive(query);
  const list=(q.data??[]).filter(i=>(!section||sectionOf(i)===section)&&(!kind||i.kind===kind));
  return <>
    <PageTitle eyebrow="Rise Desk" title="Archivo" subtitle="Todo lo publicado, también lo leído y lo archivado. Busca por texto y filtra por categoría, tipo, fechas y estado."/>
    <div className="surface rim mb-4 space-y-3 p-4">
      <label className="relative block"><span className="sr-only">Buscar</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden/>
        <input className="field pl-9" type="search" placeholder="Buscar en títulos, resúmenes e informes" value={f.q} onChange={e=>setF({...f,q:e.target.value})}/></label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="block"><span className="label">Categoría</span>
          <select className="field" value={section} onChange={e=>setSection(e.target.value as Section|"")}>
            <option value="">Todas</option>{SECTIONS.map(s=><option key={s} value={s}>{SECTION_LABEL[s]}</option>)}</select></label>
        <label className="block"><span className="label">Tipo</span>
          <select className="field" value={kind} onChange={e=>setKind(e.target.value as FeedKind|"")}>
            <option value="">Todos</option>{KINDS.map(k=><option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label className="block"><span className="label">Desde</span><input className="field" type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></label>
        <label className="block"><span className="label">Hasta</span><input className="field" type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></label>
      </div>
      <Segmented label="Estado" value={f.state} onChange={v=>setF({...f,state:v})} options={[
        {id:"todos",label:"Todos"},{id:"no_leidos",label:"No leídos"},{id:"guardados",label:"Guardados"},{id:"archivados",label:"Archivados"}]}/>
    </div>
    {q.isLoading?<Loading/>:q.error?<BackendState error={q.error}/>:list.length?<>
      <p className="mb-2 text-xs text-muted-foreground" aria-live="polite">{list.length} resultado{list.length===1?"":"s"}</p>
      <ul className="divide-y divide-hairline rounded-xl border border-hairline">{list.map(i=><li key={i.id}>
        <Link to={`/feed/${i.id}`} className="flex items-start gap-3 p-3 hover:bg-white/[0.03]">
          <span className="w-16 shrink-0 pt-0.5 text-[11px] text-muted-foreground tabular">{dayLabel(i.feed_date)}</span>
          <span className="min-w-0 flex-1">
            <span className={isUnread(i)?"font-semibold text-foreground":"text-foreground/85"}>{i.title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <Badge tone={isReport(i)?"info":"neutral"}>{isReport(i)?"Informe":KIND_LABEL[i.kind]}</Badge>
              <span>{SECTION_LABEL[sectionOf(i)]}</span>
              {isUnread(i)&&<span className="font-semibold text-learn">· nuevo</span>}
              {i.saved_at&&<span>· guardado</span>}{i.archived_at&&<span>· archivado</span>}
            </span>
          </span>
        </Link></li>)}</ul></>
      :<Empty icon={<ArchiveIcon className="h-5 w-5"/>} title="Sin resultados" text="Prueba con otra palabra o quita algún filtro."/>}
  </>;
}
