// Rise Desk · piezas del periódico «Hoy»: edición, historias, oportunidades, prioridades y calendario.
import {useState} from "react";
import {Link} from "react-router-dom";
import {Archive,ArchiveRestore,ArrowRight,Bookmark,BookmarkCheck,Check,CircleDot,ExternalLink,ListPlus,Share2,X} from "lucide-react";
import {ACTOR_LABEL,cn,hostOf} from "~/lib/desk";
import {CATEGORY_LABEL,buildEdition,categoryOf,isUpdate,itemWords,longDate,readingMinutes,scheduleFor,sourceUrl,
  type EdItem,type Edition,type SlotState} from "~/lib/editorial";
import {AlreadyTask,useActionToTask,useEditionItems,useFeedMutations,useItemToTask,useRuns} from "~/hooks/data";
import {BackendState} from "~/components/desk";

export const articlePath=(i:Pick<EdItem,"id">)=>`/a/${i.id}`;
export const editionPath=(date:string,today:string)=>date===today?"/":`/edicion/${date}`;

/** Byline: categoría, autor, minutos y fuente. */
export function Meta({item,showCategory=true,className}:{item:EdItem;showCategory?:boolean;className?:string}){
  const src=item.source_name||hostOf(sourceUrl(item));
  return <p className={cn("flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground",className)}>
    {showCategory&&<span className="font-semibold text-foreground/80">{CATEGORY_LABEL[categoryOf(item)]}</span>}
    {showCategory&&<span aria-hidden>·</span>}
    <span>{ACTOR_LABEL[item.created_by]??item.created_by}</span>
    <span aria-hidden>·</span><span>{readingMinutes(itemWords(item))} min</span>
    {src&&!/notion/i.test(src)&&<><span aria-hidden>·</span><span className="max-w-[16rem] truncate">{src}</span></>}
    {isUpdate(item)&&<span className="ml-1 rounded-full border border-[color:var(--status-warning)]/50 px-1.5 text-[10px] font-semibold text-[color:var(--status-warning)]">Actualización</span>}
    {!item.read_at&&<span className="ml-1 inline-flex items-center gap-1 font-semibold text-learn"><span className="h-1.5 w-1.5 rounded-full bg-learn" aria-hidden/>Nuevo</span>}
    {item.saved_at&&<span className="ml-1 inline-flex items-center gap-0.5 text-learn"><BookmarkCheck className="h-3 w-3" aria-hidden/>Guardado</span>}
  </p>;
}

/** Acciones de una publicación: guardar, leído, compartir enlace privado, tarea y archivar/descartar. */
export function ItemActions({item,compact=false,discard=false}:{item:EdItem;compact?:boolean;discard?:boolean}){
  const m=useFeedMutations();const toTask=useItemToTask();
  const [msg,setMsg]=useState("");
  const now=()=>new Date().toISOString();
  const say=(t:string)=>{setMsg(t);setTimeout(()=>setMsg(""),3500);};
  const convert=async()=>{try{await toTask.mutateAsync(item);say("Tarea creada en «Mías».");}
    catch(e){say(e instanceof AlreadyTask?e.message:"No se pudo crear la tarea.");}};
  const share=async()=>{
    const url=`${window.location.origin}${articlePath(item)}`;
    try{if(navigator.share&&!compact){await navigator.share({title:item.title,url});return;}
      await navigator.clipboard.writeText(url);say("Enlace copiado. Solo se abre con tu sesión de Rise.");}
    catch{/* compartir cancelado */}
  };
  const lbl=(t:string)=><span className={compact?"sr-only":""}>{t}</span>;
  const btn="btn-ghost min-h-9 px-3";
  return <div className="flex flex-wrap items-center gap-1.5">
    <button type="button" className={btn} onClick={()=>m.mutate({id:item.id,patch:{saved_at:item.saved_at?null:now()}})} aria-pressed={!!item.saved_at}>
      {item.saved_at?<BookmarkCheck className="h-4 w-4 text-learn"/>:<Bookmark className="h-4 w-4"/>}{lbl(item.saved_at?"Guardado":"Guardar")}</button>
    {!compact&&<button type="button" className={btn} onClick={()=>m.mutate({id:item.id,patch:{read_at:item.read_at?null:now()}})}>
      <Check className="h-4 w-4"/>{item.read_at?"Marcar no leído":"Marcar leído"}</button>}
    {!compact&&<button type="button" className={btn} onClick={share}><Share2 className="h-4 w-4"/>Compartir</button>}
    <button type="button" className={btn} onClick={convert} disabled={toTask.isPending}><ListPlus className="h-4 w-4"/>{lbl("Crear tarea")}</button>
    <button type="button" className={btn} onClick={()=>m.mutate({id:item.id,patch:{archived_at:item.archived_at?null:now()}})}>
      {item.archived_at?<><ArchiveRestore className="h-4 w-4"/>{lbl("Restaurar")}</>:discard?<><X className="h-4 w-4"/>{lbl("Descartar")}</>:<><Archive className="h-4 w-4"/>{lbl("Archivar")}</>}</button>
    {msg&&<span role="status" className="basis-full text-xs text-muted-foreground">{msg}</span>}
  </div>;
}

/** Oportunidad (empleo, ZZP, freelance): condiciones, fuente original y acciones. */
export function OpportunityRow({item}:{item:EdItem}){
  const url=sourceUrl(item);
  return <li className="py-3 first:pt-0 last:pb-0">
    <Link to={articlePath(item)} className="story-link text-[15px] font-semibold leading-snug text-foreground">{item.title}</Link>
    {item.summary&&<p className="dek mt-1 text-[15px]">{item.summary}</p>}
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <Meta item={item} showCategory={false}/>
      <div className="flex items-center gap-1.5">
        {url&&<a href={url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost min-h-9 px-3"><ExternalLink className="h-4 w-4"/><span className="sr-only sm:not-sr-only">Fuente</span></a>}
        <ItemActions item={item} compact discard/>
      </div>
    </div>
  </li>;
}

/** «N oportunidades · M sin leer»: las oportunidades de un informe se leen dentro del artículo. */
function OppsLine({opps,item,className}:{opps:EdItem[];item:EdItem;className?:string}){
  if(!opps.length)return null;
  const unread=opps.filter(o=>!o.read_at).length;
  return <Link to={articlePath(item)} className={cn("inline-flex flex-wrap items-center gap-1 text-xs font-semibold text-learn",className)}>
    {opps.length===1?"1 oportunidad":`${opps.length} oportunidades`} en este informe
    {unread>0&&<span className="inline-flex items-center gap-1"><span aria-hidden>·</span><span className="h-1.5 w-1.5 rounded-full bg-learn" aria-hidden/>{unread} sin leer</span>}
    <ArrowRight className="h-3.5 w-3.5"/></Link>;
}

/** Historia en una sección: titular, entradilla y oportunidades del informe. */
function Story({item,opps}:{item:EdItem;opps:EdItem[]}){
  return <article className="py-4 first:pt-2">
    <h3 className="headline text-[1.45rem] sm:text-[1.6rem]"><Link to={articlePath(item)} className="story-link">{item.title}</Link></h3>
    {item.summary&&<p className="dek mt-1.5 text-[1.02rem]">{item.summary}</p>}
    <Meta item={item} showCategory={false} className="mt-2"/>
    <OppsLine opps={opps} item={item} className="mt-2"/>
  </article>;
}

function Brief({item}:{item:EdItem}){
  return <li className="py-2.5">
    <Link to={articlePath(item)} className="story-link font-read text-[1.05rem] font-medium leading-snug text-foreground">{item.title}</Link>
    {item.summary&&<p className="mt-0.5 text-sm text-muted-foreground">{item.summary}</p>}
  </li>;
}

/** Prioridades del día: hasta 3 acciones de los informes; cada una se convierte en tarea sin duplicar. */
function Priorities({edition}:{edition:Edition}){
  const toTask=useActionToTask();
  const [state,setState]=useState<Record<string,string>>({});
  if(!edition.priorities.length)return null;
  const add=async(p:Edition["priorities"][number])=>{
    try{await toTask.mutateAsync({item:p.item,text:p.text});setState(s=>({...s,[p.key]:"Añadida a tus tareas"}));}
    catch(e){setState(s=>({...s,[p.key]:e instanceof AlreadyTask?"Ya estaba en tus tareas":"No se pudo crear"}));}
  };
  return <section aria-labelledby="prio" className="mt-10">
    <div className="section-head"><h2 id="prio" className="kicker">Prioridades del día</h2></div>
    <ol className="mt-3 space-y-3">{edition.priorities.map((p,i)=><li key={p.key} className="flex items-start gap-3">
      <span className="headline w-6 shrink-0 text-2xl text-learn tabular">{i+1}</span>
      <div className="min-w-0 flex-1">
        <p className="font-read text-[1.08rem] leading-snug text-foreground">{p.text}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">De <Link to={articlePath(p.item)} className="underline-offset-2 hover:underline">{p.item.title}</Link></p>
      </div>
      {state[p.key]?<span role="status" className="shrink-0 pt-1 text-xs text-muted-foreground">{state[p.key]}</span>
        :<button type="button" className="btn-ghost min-h-9 shrink-0 px-3" onClick={()=>add(p)} disabled={toTask.isPending}><ListPlus className="h-4 w-4"/><span className="sr-only sm:not-sr-only">Crear tarea</span></button>}
    </li>)}</ol>
  </section>;
}

const STATE_LABEL:Record<SlotState,string>={pendiente:"Pendiente",publicada:"Publicada",retrasada:"Retrasada",error:"Error de publicación"};
const STATE_COLOR:Record<SlotState,string>={pendiente:"var(--muted-foreground)",publicada:"var(--status-good)",retrasada:"var(--status-warning)",error:"var(--status-critical)"};
/** Publicaciones previstas de ChatGPT hoy, con su estado. Discreto: una línea por automatización. */
function Schedule({date,items}:{date:string;items:EdItem[]}){
  const runs=useRuns();
  const rows=scheduleFor(date,items,runs.data??[]);
  if(!rows.length)return null;
  return <section aria-labelledby="cal" className="mt-10">
    <div className="section-head"><h2 id="cal" className="kicker text-muted-foreground">Previsto hoy</h2></div>
    <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">{rows.map(({slot,state})=><li key={slot.id} className="flex items-center justify-between gap-3 border-b border-hairline py-2 text-sm">
      <span className="min-w-0 truncate text-foreground/85"><span className="tabular mr-2 text-muted-foreground">{String(slot.hour).padStart(2,"0")}:00</span>{slot.label}</span>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold" style={{color:STATE_COLOR[state]}}>
        <CircleDot className="h-3 w-3" aria-hidden/>{STATE_LABEL[state]}</span>
    </li>)}</ul>
    <p className="mt-2 text-[11px] text-muted-foreground">Son horas de inicio de las automatizaciones, no de publicación exacta. «Retrasada» aparece 3 h después sin informe; «Error», solo si una ejecución lo registra.</p>
  </section>;
}

/** Edición completa de un día. mode «today»: portada viva con calendario; «archive»: edición pasada. */
export function EditionView({date,today,mode}:{date:string;today:string;mode:"today"|"archive"}){
  const q=useEditionItems(date);
  const all=q.data??[];
  const e=buildEdition(all,date);
  return <div className="mx-auto max-w-5xl">
    <header className="text-center">
      <p className="eyebrow">{mode==="today"?"Rise Desk · edición de Renzo":"Hemeroteca · edición archivada"}</p>
      <h1 className="masthead-title mt-2 text-[4.2rem] text-foreground sm:text-[6.5rem]">HOY</h1>
      <p className="mt-2 font-read text-base text-foreground/85 first-letter:uppercase sm:text-lg">{longDate(date)}</p>
      <div className="rule-double mt-4"/>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2.5 text-xs text-muted-foreground">
        <span className="tabular">{e.reports} informe{e.reports===1?"":"s"}</span>
        {e.items.length>e.reports&&<span className="tabular">{e.items.length-e.reports} breve{e.items.length-e.reports===1?"":"s"} y oportunidades</span>}
        {e.minutes>0&&<span className="tabular">{e.minutes} min de lectura</span>}
        {e.unread>0&&<span className="inline-flex items-center gap-1 font-semibold text-learn" aria-live="polite"><span className="h-1.5 w-1.5 rounded-full bg-learn" aria-hidden/>{e.unread} sin leer</span>}
        <Link to="/archivo" className="font-semibold text-foreground/80 hover:text-foreground">{mode==="today"?"Ediciones anteriores":"Volver al archivo"} →</Link>
      </div>
      <div className="border-t border-hairline"/>
    </header>

    {q.isLoading?<p role="status" className="py-16 text-center text-sm text-muted-foreground">Preparando la edición…</p>
    :q.error?<div className="mt-6"><BackendState error={q.error}/></div>
    :!e.items.length?<EmptyEdition mode={mode}/>
    :<div className="fade-in">
      {e.featured&&<section aria-labelledby="portada" className="mx-auto max-w-3xl py-8 text-center sm:py-12">
        <p className="kicker">En portada · {CATEGORY_LABEL[categoryOf(e.featured)]}</p>
        <h2 id="portada" className="headline mt-3 text-[2.2rem] sm:text-[3.4rem]"><Link to={articlePath(e.featured)} className="story-link">{e.featured.title}</Link></h2>
        {e.featured.summary&&<p className="dek mx-auto mt-4 max-w-2xl text-lg sm:text-xl">{e.featured.summary}</p>}
        <Meta item={e.featured} showCategory={false} className="mt-4 justify-center"/>
        <Link to={articlePath(e.featured)} className="btn-learn mt-6">Leer el artículo<ArrowRight className="h-4 w-4"/></Link>
        <div><OppsLine opps={e.attached.get(e.featured.id)??[]} item={e.featured} className="mt-3"/></div>
      </section>}

      <div className="edition-columns">
        {e.sections.map(s=><section key={s.category} aria-labelledby={`s-${s.category}`} className="mb-8">
          <div className="section-head"><h2 id={`s-${s.category}`} className="kicker">{CATEGORY_LABEL[s.category]}</h2></div>
          {s.articles.length>0&&<div className="divide-y divide-hairline">{s.articles.map(a=><Story key={a.id} item={a} opps={e.attached.get(a.id)??[]}/>)}</div>}
          {s.briefs.length>0&&<ul className="divide-y divide-hairline">{s.briefs.map(b=><Brief key={b.id} item={b}/>)}</ul>}
          {s.opportunities.length>0&&<div className="mt-2">
            {(s.articles.length+s.briefs.length)>0&&<p className="mb-1 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">Oportunidades</p>}
            <ul className="divide-y divide-hairline">{s.opportunities.map(o=><OpportunityRow key={o.id} item={o}/>)}</ul></div>}
        </section>)}
      </div>
      <Priorities edition={e}/>
    </div>}
    {mode==="today"&&!q.isLoading&&!q.error&&<Schedule date={date} items={all}/>}
    {mode==="archive"&&date!==today&&<p className="mt-10 text-center text-sm"><Link to="/" className="text-learn underline-offset-4 hover:underline">Ir a la edición de hoy</Link></p>}
  </div>;
}

function EmptyEdition({mode}:{mode:"today"|"archive"}){
  return <div className="mx-auto max-w-xl py-14 text-center">
    <p className="headline text-3xl">{mode==="today"?"La edición de hoy aún se está escribiendo":"Ese día no hubo edición"}</p>
    <p className="dek mt-3">{mode==="today"
      ?"ChatGPT publica a lo largo de la mañana. Los artículos aparecerán aquí en cuanto lleguen, sin recargar la página. No se rellena con noticias de días anteriores."
      :"No hay publicaciones con esta fecha editorial."}</p>
    <Link to="/archivo" className="btn-ghost mt-6">Ver ediciones anteriores</Link>
  </div>;
}
