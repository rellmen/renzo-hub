import {useEffect,useRef} from "react";
import {Link,useParams} from "react-router-dom";
import {ArrowLeft,ExternalLink} from "lucide-react";
import {Badge,Card,Loading,Notice} from "~/components/ui";
import {ActorBadge,BackendState,FeedActions} from "~/components/desk";
import {Markdown} from "~/components/Markdown";
import {useFeedItem,useFeedMutations} from "~/hooks/data";
import {KIND_LABEL,SECTION_LABEL,dayLabel,isReport,safeUrl,sectionOf,sourcesOf,timeAgo} from "~/lib/desk";

export function Item(){
  const {id}=useParams();
  const q=useFeedItem(id);
  const m=useFeedMutations();
  const marked=useRef(false);
  const item=q.data;
  // Abrir un elemento lo marca como leído (una sola vez).
  useEffect(()=>{if(item&&!item.read_at&&!marked.current){marked.current=true;m.mutate({id:item.id,patch:{read_at:new Date().toISOString()}});}},[item,m]);
  if(q.isLoading)return <Loading/>;
  if(q.error)return <BackendState error={q.error}/>;
  if(!item)return <Notice tone="warn">No se encuentra este elemento. <Link to="/feed" className="underline">Volver al feed</Link></Notice>;
  const url=safeUrl(item.url);
  const sources=sourcesOf(item);
  return <article className="mx-auto max-w-3xl">
    <Link to="/feed" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/>Feed</Link>
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <Badge tone="info">{isReport(item)?"Informe":KIND_LABEL[item.kind]}</Badge>
      <span>{SECTION_LABEL[sectionOf(item)]}</span>
      {item.topic&&<span>· {item.topic}</span>}
      <span>· {dayLabel(item.feed_date)}</span>
      {item.relevance!=null&&<span className="tabular">· relevancia {item.relevance}</span>}
      {item.archived_at&&<Badge tone="warn">Archivado</Badge>}
    </div>
    <h1 className="font-display text-3xl leading-tight text-foreground sm:text-4xl">{item.title}</h1>
    {item.summary&&<p className="mt-3 text-base text-muted-foreground">{item.summary}</p>}
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <ActorBadge actor={item.created_by} prefix="de"/>
      <span>publicado {timeAgo(item.created_at)}</span>
      {item.run_key&&<span>· ejecución {item.run_key}</span>}
    </div>
    <div className="mt-4"><FeedActions item={item}/></div>
    {item.body_md?<Card className="mt-5"><Markdown>{item.body_md}</Markdown></Card>
      :url?<p className="mt-5 text-sm text-muted-foreground">Sin informe adjunto. Abre la fuente para leerlo completo.</p>:null}
    {sources.length>0&&<Card className="mt-4" title="Fuentes">
      <ul className="space-y-1.5 text-sm">{sources.map(s=><li key={s.url} className="min-w-0">
        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1.5 text-learn hover:underline">
          <ExternalLink className="h-3.5 w-3.5 shrink-0"/><span className="truncate">{s.host}</span></a>
        <span className="block truncate pl-5 text-[11px] text-muted-foreground">{s.url}</span></li>)}</ul>
    </Card>}
    {item.tags.length>0&&<div className="mt-4 flex flex-wrap gap-1">{item.tags.map(t=><span key={t} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground">#{t}</span>)}</div>}
  </article>;
}
