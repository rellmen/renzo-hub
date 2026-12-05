import {useEffect,useState,type FormEvent} from "react";
import {Link} from "react-router-dom";
import {Archive,ArchiveRestore,Bookmark,BookmarkCheck,Bot,Calendar,Check,Circle,ExternalLink,FileText,ListPlus,Sparkles,User} from "lucide-react";
import {Badge,Notice,Sheet} from "~/components/ui";
import {ACTOR_LABEL,ASSIGNEES,KIND_LABEL,PRIORITY_LABEL,SECTION_LABEL,STATUSES,STATUS_LABEL,cn,dayLabel,hostOf,isOverdue,isStale,isReport,isUnread,safeUrl,sectionOf,timeAgo,validateTask,
  type Actor,type Assignee,type FeedItem,type Task,type TaskStatus} from "~/lib/desk";
import {AlreadyTask,DeskBackendMissing,VersionConflict,useFeedMutations,useItemToTask,useTaskMutations,type TaskInput} from "~/hooks/data";

const ACTOR_ICON={renzo:User,claude:Sparkles,chatgpt:Bot,automation:Bot,system:Bot} as const;

/** Quién: color + icono + texto (el color nunca va solo). */
export function ActorBadge({actor,prefix}:{actor:Actor;prefix?:string}){
  const Icon=ACTOR_ICON[actor];
  const color=actor==="claude"?"var(--actor-claude)":actor==="chatgpt"?"var(--actor-chatgpt)":actor==="renzo"?"var(--actor-renzo)":"var(--muted-foreground)";
  return <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
    style={{color,borderColor:`color-mix(in oklab, ${color} 45%, transparent)`,background:`color-mix(in oklab, ${color} 12%, transparent)`}}>
    <Icon className="h-3 w-3" aria-hidden/>{prefix?`${prefix} `:""}{ACTOR_LABEL[actor]}
  </span>;
}

export function BackendState({error}:{error:unknown}){
  if(error instanceof DeskBackendMissing)return <Notice tone="warn">Rise Desk aún no está instalado en esta base de datos (las previews usan staging). En producción ya está disponible.</Notice>;
  return <Notice tone="error">No se pudieron cargar los datos. {error instanceof Error?error.message:""}</Notice>;
}

export function TaskRow({task,onOpen}:{task:Task;onOpen:(t:Task)=>void}){
  const {update}=useTaskMutations();
  const done=task.status==="done";
  const overdue=isOverdue(task);
  const stale=isStale(task);
  const toggle=()=>update.mutate({id:task.id,version:task.version,patch:{status:done?"todo":"done"}});
  const keep=()=>update.mutate({id:task.id,version:task.version,patch:{status:task.status}});
  return <li className={cn("flex items-start gap-3 rounded-xl border border-hairline bg-white/[0.02] p-3",task.archived_at&&"opacity-60")}>
    <button type="button" onClick={toggle} disabled={!!task.archived_at||update.isPending}
      aria-label={done?`Marcar «${task.title}» como pendiente`:`Marcar «${task.title}» como hecha`}
      className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors",
        done?"border-[color:var(--status-good)] bg-[color:var(--status-good)]/20 text-[color:var(--status-good)]":"border-input text-muted-foreground hover:border-learn")}>
      {done?<Check className="h-4 w-4"/>:<Circle className="h-3 w-3 opacity-0"/>}
    </button>
    <button type="button" onClick={()=>onOpen(task)} className="min-w-0 flex-1 text-left">
      <div className={cn("text-[15px] font-medium text-foreground",done&&"text-muted-foreground line-through")}>{task.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <ActorBadge actor={task.assignee} prefix={task.assignee==="renzo"?"":"para"}/>
        {task.status!=="todo"&&task.status!=="done"&&<Badge tone="info">{STATUS_LABEL[task.status]}</Badge>}
        {task.priority<=2&&<Badge tone={task.priority===1?"bad":"warn"}>{PRIORITY_LABEL[task.priority]}</Badge>}
        {task.due_date&&<Badge tone={overdue?"bad":"neutral"}><Calendar className="h-3 w-3"/>{overdue?"Vencida · ":""}{dayLabel(task.due_date)}</Badge>}
        {task.project&&<Badge>{task.project}</Badge>}
        {task.created_by!=="renzo"&&<span className="text-[11px] text-muted-foreground">creada por {ACTOR_LABEL[task.created_by]}</span>}
      </div>
      {stale&&<span className="mt-1.5 block text-xs text-[color:var(--status-warning)]">¿Sigue abierta? Sin cambios {timeAgo(task.updated_at)}.</span>}
      {update.error&&<p role="alert" className="mt-1 text-xs text-[color:var(--status-critical)]">{update.error.message}</p>}
    </button>
    {stale&&<div className="flex shrink-0 flex-col gap-1.5">
      <button type="button" onClick={toggle} disabled={update.isPending} className="rounded-lg border border-[color:var(--status-good)]/50 px-2.5 py-1 text-xs font-medium text-[color:var(--status-good)]">Hecha</button>
      <button type="button" onClick={keep} disabled={update.isPending} className="rounded-lg border border-hairline px-2.5 py-1 text-xs text-muted-foreground">Sigue</button>
    </div>}
  </li>;
}

const empty:TaskInput={title:"",details:"",assignee:"renzo",priority:3,due_date:null,project:""};

/** Crear (task=null) o editar una tarea. */
export function TaskSheet({open,task,onClose,defaultAssignee="renzo"}:{open:boolean;task:Task|null;onClose:()=>void;defaultAssignee?:Assignee}){
  const {create,update}=useTaskMutations();
  const [f,setF]=useState<TaskInput&{status:TaskStatus}>({...empty,status:"todo"});
  const [err,setErr]=useState("");
  useEffect(()=>{
    if(!open)return;setErr("");
    setF(task?{title:task.title,details:task.details??"",assignee:task.assignee,priority:task.priority,due_date:task.due_date,project:task.project??"",status:task.status}
      :{...empty,assignee:defaultAssignee,status:"todo"});
  },[open,task,defaultAssignee]);
  const busy=create.isPending||update.isPending;
  const save=async(e:FormEvent)=>{
    e.preventDefault();const v=validateTask({title:f.title,details:f.details??""});if(v){setErr(v);return;}
    try{
      if(task)await update.mutateAsync({id:task.id,version:task.version,patch:{title:f.title.trim(),details:f.details?.trim()||null,assignee:f.assignee,
        priority:f.priority,due_date:f.due_date||null,project:f.project?.trim()||null,status:f.status}});
      else await create.mutateAsync(f);
      onClose();
    }catch(x){setErr(x instanceof VersionConflict?x.message:x instanceof Error?x.message:"No se pudo guardar.");}
  };
  const archive=async()=>{
    if(!task)return;
    try{await update.mutateAsync({id:task.id,version:task.version,patch:{archived_at:task.archived_at?null:new Date().toISOString()}});onClose();}
    catch(x){setErr(x instanceof Error?x.message:"No se pudo archivar.");}
  };
  return <Sheet open={open} onClose={onClose} title={task?"Tarea":"Nueva tarea"}>
    <form onSubmit={save} className="space-y-4">
      <label className="block"><span className="label">Qué hay que hacer</span>
        <input className="field" value={f.title} maxLength={300} required onChange={e=>setF({...f,title:e.target.value})} placeholder="Ej. Llamar a SD Worx por la nómina"/></label>
      <div>
        <span className="label">De quién es</span>
        <div role="radiogroup" aria-label="De quién es" className="grid grid-cols-3 gap-2">
          {ASSIGNEES.map(a=><button key={a} type="button" role="radio" aria-checked={f.assignee===a} onClick={()=>setF({...f,assignee:a})}
            className={cn("min-h-11 rounded-xl border text-sm font-semibold",f.assignee===a?"border-learn bg-learn/15 text-foreground":"border-hairline text-muted-foreground")}>
            {ACTOR_LABEL[a]}</button>)}
        </div>
      </div>
      {task&&<div>
        <span className="label">Estado</span>
        <div role="radiogroup" aria-label="Estado" className="grid grid-cols-4 gap-1.5">
          {STATUSES.map(s=><button key={s} type="button" role="radio" aria-checked={f.status===s} onClick={()=>setF({...f,status:s})}
            className={cn("min-h-10 rounded-xl border text-xs font-semibold",f.status===s?"border-learn bg-learn/15 text-foreground":"border-hairline text-muted-foreground")}>
            {STATUS_LABEL[s]}</button>)}
        </div>
      </div>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">Prioridad</span>
          <select className="field" value={f.priority} onChange={e=>setF({...f,priority:Number(e.target.value)})}>
            {[1,2,3,4].map(p=><option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select></label>
        <label className="block"><span className="label">Fecha límite</span>
          <input className="field" type="date" value={f.due_date??""} onChange={e=>setF({...f,due_date:e.target.value||null})}/></label>
      </div>
      <label className="block"><span className="label">Proyecto (opcional)</span>
        <input className="field" value={f.project??""} maxLength={80} onChange={e=>setF({...f,project:e.target.value})} placeholder="Rise Brief, Academy, CV…"/></label>
      <label className="block"><span className="label">Detalles (opcional)</span>
        <textarea className="field" value={f.details??""} maxLength={5000} onChange={e=>setF({...f,details:e.target.value})}/></label>
      {task&&<p className="text-xs text-muted-foreground">
        Creada por {ACTOR_LABEL[task.created_by]} · última edición de {ACTOR_LABEL[task.updated_by]} {timeAgo(task.updated_at)}
        {task.source_ref?` · origen: ${task.source_ref}`:""}
        {task.created_by!=="renzo"&&!task.owner_edited?" · si la editas, los agentes ya no la sobrescriben":""}
      </p>}
      {err&&<p role="alert" className="text-sm text-[color:var(--status-critical)]">{err}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {task?<button type="button" className="btn-ghost" onClick={archive} disabled={busy}>
          {task.archived_at?<><ArchiveRestore className="h-4 w-4"/>Restaurar</>:<><Archive className="h-4 w-4"/>Archivar</>}</button>:<span/>}
        <button type="submit" className="btn-learn" disabled={busy}>{busy?"Guardando…":"Guardar"}</button>
      </div>
    </form>
  </Sheet>;
}

/** Acciones de un elemento del feed: guardar, leído, convertir en tarea, archivar. */
export function FeedActions({item,compact=false}:{item:FeedItem;compact?:boolean}){
  const m=useFeedMutations();const toTask=useItemToTask();
  const now=()=>new Date().toISOString();
  const [msg,setMsg]=useState("");
  const convert=async()=>{setMsg("");
    try{await toTask.mutateAsync(item);setMsg("Tarea creada en «Mías».");}
    catch(e){setMsg(e instanceof AlreadyTask?e.message:e instanceof Error?e.message:"No se pudo crear la tarea.");}};
  const lbl=(t:string)=><span className={compact?"hidden sm:inline":""}>{t}</span>;
  return <div className="flex flex-wrap items-center gap-1.5">
    <button type="button" className="btn-ghost min-h-9 px-3" onClick={()=>m.mutate({id:item.id,patch:{saved_at:item.saved_at?null:now()}})}
      aria-pressed={!!item.saved_at} aria-label={item.saved_at?"Quitar de guardados":"Guardar"}>{item.saved_at?<BookmarkCheck className="h-4 w-4 text-learn"/>:<Bookmark className="h-4 w-4"/>}{lbl(item.saved_at?"Guardado":"Guardar")}</button>
    <button type="button" className="btn-ghost min-h-9 px-3" onClick={()=>m.mutate({id:item.id,patch:{read_at:item.read_at?null:now()}})}
      aria-label={item.read_at?"Marcar como no leído":"Marcar como leído"}><Check className="h-4 w-4"/>{lbl(item.read_at?"No leído":"Leído")}</button>
    <button type="button" className="btn-ghost min-h-9 px-3" onClick={convert} disabled={toTask.isPending} aria-label="Convertir en tarea"><ListPlus className="h-4 w-4"/>{lbl("Tarea")}</button>
    <button type="button" className="btn-ghost min-h-9 px-3" onClick={()=>m.mutate({id:item.id,patch:{archived_at:item.archived_at?null:now()}})}
      aria-label={item.archived_at?`Restaurar «${item.title}»`:`Archivar «${item.title}»`}>{item.archived_at?<ArchiveRestore className="h-4 w-4"/>:<Archive className="h-4 w-4"/>}</button>
    {msg&&<span role="status" className="basis-full text-xs text-muted-foreground">{msg}</span>}
  </div>;
}

export function FeedCard({item}:{item:FeedItem}){
  const url=safeUrl(item.url);
  const unread=isUnread(item);
  const report=isReport(item);
  return <article className={cn("rounded-xl border border-hairline bg-white/[0.02] p-3.5",unread&&"border-learn/30")}>
    <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
      {unread&&<span className="inline-flex items-center gap-1 font-semibold text-learn"><span className="h-1.5 w-1.5 rounded-full bg-learn" aria-hidden/>Nuevo</span>}
      <Badge tone={report?"info":item.kind==="news"?"neutral":"warn"}>{report?"Informe":KIND_LABEL[item.kind]}</Badge>
      <span>{SECTION_LABEL[sectionOf(item)]}</span>
      {item.source_name||hostOf(url)?<span>· {item.source_name||hostOf(url)}</span>:null}
      {item.relevance!=null&&<span className="tabular">· relevancia {item.relevance}</span>}
    </div>
    <h3 className="text-[15px] font-semibold leading-snug text-foreground">
      <Link to={`/feed/${item.id}`} className="hover:underline">{item.title}</Link>
      {url&&<a href={url} target="_blank" rel="noopener noreferrer nofollow" className="ml-1 inline-block align-middle text-muted-foreground hover:text-foreground" aria-label="Abrir la fuente en otra pestaña"><ExternalLink className="h-3.5 w-3.5"/></a>}
    </h3>
    {item.summary&&<p className="mt-1 text-sm text-muted-foreground">{item.summary}</p>}
    {report&&<Link to={`/feed/${item.id}`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-learn"><FileText className="h-3.5 w-3.5"/>Leer informe completo</Link>}
    {item.tags.length>0&&<div className="mt-2 flex flex-wrap gap-1">{item.tags.map(t=><span key={t} className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-muted-foreground">#{t}</span>)}</div>}
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <ActorBadge actor={item.created_by} prefix="de"/>
      <span className="flex-1"/>
      <FeedActions item={item} compact/>
    </div>
  </article>;
}
