import {useEffect,useRef,useState} from "react";
import {Link,useParams} from "react-router-dom";
import {ArrowLeft,ExternalLink,ListPlus} from "lucide-react";
import {Loading,Notice} from "~/components/ui";
import {BackendState} from "~/components/desk";
import {Markdown} from "~/components/Markdown";
import {ItemActions,Meta,OpportunityRow,editionPath} from "~/components/paper";
import {AlreadyTask,useActionToTask,useFeedItem,useFeedMutations,useRunItems,useToday} from "~/hooks/data";
import {CATEGORY_LABEL,actionKey,actionsOf,articleSources,categoryOf,isArticle,isOpportunity,longDate,sourceUrl,type EdItem} from "~/lib/editorial";

/** Artículo nativo: el informe se lee entero aquí, desde body_md. Nunca se abre Notion para leerlo. */
export function Articulo(){
  const {id}=useParams();
  const today=useToday();
  const q=useFeedItem(id);
  const item=q.data as EdItem|null|undefined;
  const m=useFeedMutations();
  const marked=useRef(false);
  const runItems=useRunItems(item&&isArticle(item)?item.run_key:null);
  useEffect(()=>{if(item&&!item.read_at&&!marked.current){marked.current=true;m.mutate({id:item.id,patch:{read_at:new Date().toISOString()}});}},[item,m]);
  if(q.isLoading)return <Loading/>;
  if(q.error)return <BackendState error={q.error}/>;
  if(!item)return <Notice tone="warn">No se encuentra este artículo. <Link to="/" className="underline">Volver a Hoy</Link></Notice>;
  const back=editionPath(item.feed_date,today);
  const opps=(runItems.data??[]).filter(o=>o.id!==item.id&&isOpportunity(o)&&!isArticle(o)&&!o.archived_at);
  const sources=articleSources(item);
  const url=sourceUrl(item);
  const actions=actionsOf(item.body_md);
  return <article className="mx-auto max-w-[44rem] pb-6">
    <Link to={back} className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/>
      {item.feed_date===today?"Hoy":`Edición del ${longDate(item.feed_date)}`}</Link>
    <p className="kicker">{CATEGORY_LABEL[categoryOf(item)]} · <span className="text-muted-foreground">{longDate(item.feed_date)}</span></p>
    <h1 className="headline mt-3 text-[2.1rem] sm:text-[3rem]">{item.title}</h1>
    {item.summary&&<p className="dek mt-4 text-lg sm:text-xl">{item.summary}</p>}
    <Meta item={item} className="mt-4"/>
    {item.archived_at&&<Notice tone="warn" className="mt-4">Archivado. Sigue disponible en el Archivo y puedes restaurarlo.</Notice>}
    <div className="mt-5 border-y border-hairline py-3"><ItemActions item={item} discard={isOpportunity(item)}/></div>

    {item.body_md?<div className="mt-8"><Markdown article>{item.body_md}</Markdown></div>
      :<p className="dek mt-8">{url?"Esta publicación no trae texto completo. Consulta las condiciones en la fuente original.":"Esta publicación no trae más texto."}</p>}
    {url&&isOpportunity(item)&&<a href={url} target="_blank" rel="noopener noreferrer nofollow" className="btn-learn mt-6"><ExternalLink className="h-4 w-4"/>Ver la oferta original</a>}

    {actions.length>0&&<Actions item={item} actions={actions}/>}

    {opps.length>0&&<section className="mt-10" aria-labelledby="opps">
      <div className="section-head"><h2 id="opps" className="kicker">Oportunidades de este informe · {opps.length}</h2></div>
      <ul className="mt-3 divide-y divide-hairline">{opps.map(o=><OpportunityRow key={o.id} item={o}/>)}</ul>
    </section>}

    {sources.length>0&&<section className="mt-10" aria-labelledby="fuentes">
      <div className="section-head"><h2 id="fuentes" className="kicker text-muted-foreground">Fuentes</h2></div>
      <ol className="mt-3 space-y-2 text-sm">{sources.map(s=><li key={s.url} className="min-w-0">
        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1.5 font-semibold text-learn hover:underline">
          <ExternalLink className="h-3.5 w-3.5 shrink-0"/><span className="truncate">{s.host}</span></a>
        <span className="block truncate pl-5 text-[11px] text-muted-foreground">{s.url}</span></li>)}</ol>
    </section>}
    {item.tags.length>0&&<p className="mt-8 text-xs text-muted-foreground">{item.tags.map(t=>`#${t}`).join("  ")}</p>}
  </article>;
}

function Actions({item,actions}:{item:EdItem;actions:string[]}){
  const toTask=useActionToTask();
  const [done,setDone]=useState<Record<string,string>>({});
  const add=async(text:string)=>{const k=actionKey(item.id,text);
    try{await toTask.mutateAsync({item,text});setDone(d=>({...d,[k]:"Añadida"}));}
    catch(e){setDone(d=>({...d,[k]:e instanceof AlreadyTask?"Ya estaba":"Error"}));}};
  return <section className="mt-10 rounded-2xl border border-learn/30 bg-learn/[0.06] p-4 sm:p-5" aria-labelledby="acc">
    <h2 id="acc" className="kicker">Acciones recomendadas</h2>
    <ul className="mt-3 space-y-2.5">{actions.map(a=>{const k=actionKey(item.id,a);return <li key={k} className="flex items-start gap-3">
      <span className="min-w-0 flex-1 font-read text-[1.02rem] leading-snug text-foreground">{a}</span>
      {done[k]?<span role="status" className="shrink-0 pt-0.5 text-xs text-muted-foreground">{done[k]}</span>
        :<button type="button" className="btn-ghost min-h-8 shrink-0 px-2.5 text-xs" onClick={()=>add(a)} disabled={toTask.isPending}><ListPlus className="h-3.5 w-3.5"/>Tarea</button>}
    </li>;})}</ul>
  </section>;
}
