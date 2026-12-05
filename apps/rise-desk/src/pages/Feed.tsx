import {Link} from "react-router-dom";
import {Archive as ArchiveIcon,Newspaper} from "lucide-react";
import {Empty,Loading,PageTitle,Tabs,useTab} from "~/components/ui";
import {BackendState,FeedCard} from "~/components/desk";
import {useFeed} from "~/hooks/data";
import {SECTION_LABEL,dayLabel,groupFeedByDay,isReport,isUnread,sectionOf,type FeedItem} from "~/lib/desk";

const IDS=["todo","actualidad","radar","negocio","carrera","informes","guardados"] as const;
type Tab=typeof IDS[number];
function pick(list:FeedItem[],t:Tab){
  const live=list.filter(i=>!i.archived_at);
  if(t==="todo")return live;
  if(t==="guardados")return live.filter(i=>!!i.saved_at);
  if(t==="informes")return live.filter(isReport);
  return live.filter(i=>sectionOf(i)===t);
}
const EMPTY:Record<Tab,string>={todo:"Cuando ChatGPT publique con sus automatizaciones, lo verás aquí ordenado por día y relevancia.",
  actualidad:"Sin noticias de actualidad.",radar:"Sin vacantes ni oportunidades ZZP o freelance.",negocio:"Sin novedades de negocios e IA.",
  carrera:"Sin inteligencia profesional todavía.",informes:"Sin informes completos.",guardados:"Guarda lo que quieras retomar; aparecerá aquí."};

export function Feed(){
  const q=useFeed();
  const [tab,setTab]=useTab(IDS,"todo");
  if(q.isLoading)return <Loading/>;
  const list=q.data??[];
  const unread=(t:Tab)=>pick(list,t).filter(isUnread).length||null;
  const groups=groupFeedByDay(pick(list,tab));
  return <>
    <PageTitle eyebrow="Rise Desk" title="Feed" subtitle="Actualidad, radar de empleo, ZZP y freelance, negocios e IA, carrera e informes. Archivar lo quita de la vista sin borrarlo."
      action={<Link to="/archivo" className="btn-ghost"><ArchiveIcon className="h-4 w-4"/>Archivo</Link>}/>
    {q.error?<BackendState error={q.error}/>:<>
      <Tabs label="Secciones del feed" value={tab} onChange={setTab} tabs={[
        {id:"todo",label:"Todo",badge:unread("todo")},
        {id:"actualidad",label:SECTION_LABEL.actualidad,badge:unread("actualidad")},
        {id:"radar",label:SECTION_LABEL.radar,badge:unread("radar")},
        {id:"negocio",label:SECTION_LABEL.negocio,badge:unread("negocio")},
        {id:"carrera",label:SECTION_LABEL.carrera,badge:unread("carrera")},
        {id:"informes",label:"Informes",badge:unread("informes")},
        {id:"guardados",label:"Guardados"}]}/>
      {groups.length?<div className="space-y-5">{groups.map(g=><section key={g.day}>
        <h2 className="eyebrow mb-2">{dayLabel(g.day)}</h2>
        <div className="grid gap-2.5 lg:grid-cols-2">{g.items.map(i=><FeedCard key={i.id} item={i}/>)}</div>
      </section>)}</div>
        :<Empty icon={<Newspaper className="h-5 w-5"/>} title="Nada por aquí" text={EMPTY[tab]}/>}
    </>}
  </>;
}
