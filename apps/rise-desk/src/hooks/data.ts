// Datos de Rise Desk. Lecturas y escrituras directas con RLS (usuario = Renzo).
// Los agentes NO usan esta capa: escriben con las funciones hub_agent.* (docs/AGENT-PROTOCOL.md).
import {useEffect,useState} from "react";
import {useIsFetching,useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useAuth} from "@/lib/auth/AuthProvider";
import {actionKey,categoryOf,CATEGORY_LABEL,editionDate,editionDays,msUntilNextEdition,type EdItem} from "~/lib/editorial";
import {taskFromItem,type Activity,type Assignee,type FeedItem,type Run,type Task,type TaskStatus} from "~/lib/desk";

export function useSession(){
  const auth=useAuth();
  return {client:auth.client,uid:auth.user?.id||"",user:auth.user,signOut:auth.signOut};
}

/** Error claro si la migración de Rise Desk no está en este entorno (p. ej. staging). */
export class DeskBackendMissing extends Error{}
function check(error:{code?:string;message:string}|null){
  if(!error)return;
  if(error.code==="42P01"||error.code==="PGRST205"||/does not exist|schema cache/i.test(error.message))
    throw new DeskBackendMissing("Rise Desk aún no está instalado en esta base de datos.");
  throw new Error(error.message);
}

/** Respaldo si el tiempo real no está disponible: la app pide datos nuevos cada 15 s mientras está visible. */
export const POLL_MS=15000;

/**
 * Tiempo real: escucha altas y cambios de hub_tasks, hub_feed_items y hub_activity_log (Supabase Realtime,
 * con las mismas reglas RLS) y recarga al momento. Si el canal no conecta, quedan el sondeo cada 15 s,
 * la recarga al volver a la pestaña y el botón Actualizar.
 */
export type LiveStatus="connecting"|"live"|"polling";
export function useLiveSync():LiveStatus{
  const {client,uid}=useSession();
  const qc=useQueryClient();
  const [status,setStatus]=useState<LiveStatus>("connecting");
  useEffect(()=>{
    if(!client||!uid)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const bump=()=>{clearTimeout(timer);timer=setTimeout(()=>qc.invalidateQueries({queryKey:["desk"]}),250);};
    const channel=client.channel(`desk-${uid}`);
    for(const table of ["hub_tasks","hub_feed_items","hub_activity_log"])
      channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`owner_id=eq.${uid}`},bump);
    channel.subscribe(state=>{
      if(state==="SUBSCRIBED")setStatus("live");
      else if(state==="CHANNEL_ERROR"||state==="TIMED_OUT"||state==="CLOSED")setStatus("polling");
    });
    const onVisible=()=>{if(document.visibilityState==="visible")qc.invalidateQueries({queryKey:["desk"]});};
    document.addEventListener("visibilitychange",onVisible);
    return()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",onVisible);client.removeChannel(channel);};
  },[client,uid,qc]);
  return status;
}

/** Botón Actualizar: recarga todo y dice cuándo fue la última vez. */
export function useRefresh(){
  const qc=useQueryClient();
  const fetching=useIsFetching({queryKey:["desk"]})>0;
  const updatedAt=Math.max(0,...qc.getQueryCache().findAll({queryKey:["desk"]}).map(q=>q.state.dataUpdatedAt));
  return {fetching,updatedAt,refresh:()=>qc.invalidateQueries({queryKey:["desk"]})};
}

const TASK_COLS="id,owner_id,title,details,assignee,status,priority,due_date,project,source,source_ref,dedupe_key,created_by,updated_by,owner_edited,version,completed_at,archived_at,created_at,updated_at";
const FEED_COLS="id,kind,title,summary,body_md,url,source_name,topic,tags,relevance,published_at,feed_date,run_key,dedupe_key,created_by,read_at,saved_at,archived_at,created_at,version";

export function useTasks(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","tasks",uid],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_tasks").select(TASK_COLS).order("updated_at",{ascending:false}).limit(500);
      check(error);return (data??[]) as Task[];
    }});
}
export function useFeed(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","feed",uid],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).order("feed_date",{ascending:false}).order("created_at",{ascending:false}).limit(300);
      check(error);return (data??[]) as FeedItem[];
    }});
}
export function useActivity(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","activity",uid],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_activity_log").select("id,actor,operation,table_name,record_id,changes,request_ref,occurred_at").order("occurred_at",{ascending:false}).limit(200);
      check(error);return (data??[]) as Activity[];
    }});
}

export type TaskInput={title:string;details?:string|null;assignee:Assignee;priority:number;due_date?:string|null;project?:string|null};
export class VersionConflict extends Error{constructor(){super("Alguien (tú en otro dispositivo o un agente) cambió esta tarea. Se han recargado los datos; revisa y vuelve a guardar.");}}

export function useTaskMutations(){
  const {client,uid}=useSession();
  const qc=useQueryClient();
  const refresh=()=>{qc.invalidateQueries({queryKey:["desk"]});};
  const create=useMutation({onSuccess:refresh,mutationFn:async(i:TaskInput)=>{
    const {error}=await client!.from("hub_tasks").insert({owner_id:uid,title:i.title.trim(),details:i.details?.trim()||null,assignee:i.assignee,
      priority:i.priority,due_date:i.due_date||null,project:i.project?.trim()||null});
    check(error);
  }});
  /** Actualización con control de versión: si otro cambió la tarea, no se pisa. */
  const update=useMutation({onSettled:refresh,mutationFn:async({id,version,patch}:{id:string;version:number;patch:Partial<TaskInput>&{status?:TaskStatus;archived_at?:string|null}})=>{
    const {data,error}=await client!.from("hub_tasks").update(patch).eq("id",id).eq("version",version).select("id");
    check(error);if(!data||data.length===0)throw new VersionConflict();
  }});
  return {create,update};
}

export function useFeedMutations(){
  const {client}=useSession();
  const qc=useQueryClient();
  return useMutation({
    mutationFn:async({id,patch}:{id:string;patch:{read_at?:string|null;saved_at?:string|null;archived_at?:string|null}})=>{
      const {error}=await client!.from("hub_feed_items").update(patch).eq("id",id);check(error);
    },
    onMutate:async({id,patch})=>{
      // Cambio optimista en todas las listas del feed (edición, guardados, informe, archivo) y en el artículo abierto.
      qc.setQueriesData<unknown>({queryKey:["desk"]},(old:unknown)=>Array.isArray(old)?old.map(i=>i&&typeof i==="object"&&(i as FeedItem).id===id&&"feed_date" in i?{...i,...patch}:i)
        :old&&typeof old==="object"&&(old as FeedItem).id===id&&"feed_date" in old?{...old,...patch}:old);
    },
    onSettled:()=>{qc.invalidateQueries({queryKey:["desk"]});},
  });
}

/** Un elemento del feed con el informe completo (también archivados). */
export function useFeedItem(id:string|undefined){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","feed-item",uid,id],enabled:!!client&&!!uid&&!!id,staleTime:30000,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).eq("id",id!).maybeSingle();
      check(error);return (data??null) as FeedItem|null;
    }});
}

export type ArchiveQuery={q:string;from:string;to:string;state:"todos"|"no_leidos"|"guardados"|"archivados"};
/** Archivo histórico: búsqueda en servidor (título, resumen, informe, tema) y filtros de fecha y estado. */
export function useArchive(f:ArchiveQuery){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","archive",uid,f],enabled:!!client&&!!uid,staleTime:15000,placeholderData:prev=>prev,
    queryFn:async()=>{
      let q=client!.from("hub_feed_items").select(FEED_COLS).order("feed_date",{ascending:false}).order("created_at",{ascending:false}).limit(1000);
      const term=f.q.trim().replace(/[%,()*]/g," ").replace(/\s+/g," ").slice(0,80);
      if(term)q=q.or(["title","summary","body_md","topic","source_name"].map(c=>`${c}.ilike.%${term}%`).join(","));
      if(f.from)q=q.gte("feed_date",f.from);
      if(f.to)q=q.lte("feed_date",f.to);
      if(f.state==="no_leidos")q=q.is("read_at",null).is("archived_at",null);
      if(f.state==="guardados")q=q.not("saved_at","is",null);
      if(f.state==="archivados")q=q.not("archived_at","is",null);
      const {data,error}=await q;check(error);return (data??[]) as FeedItem[];
    }});
}

/** Ejecuciones de automatizaciones (hub_agent_runs, solo lectura). */
export function useRuns(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","runs",uid],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_agent_runs").select("id,actor,operation,run_key,result,created_at").order("created_at",{ascending:false}).limit(300);
      check(error);return (data??[]) as Run[];
    }});
}

export class AlreadyTask extends Error{constructor(msg="Ya hay una tarea creada desde este elemento."){super(msg);}}
/** Convierte un elemento del feed en tarea de Renzo (no duplica: dedupe_key feed:<id>). */
export function useItemToTask(){
  const {client,uid}=useSession();
  const qc=useQueryClient();
  return useMutation({onSuccess:()=>qc.invalidateQueries({queryKey:["desk"]}),
    mutationFn:async(i:FeedItem)=>{
      const t=taskFromItem(i);
      const details=t.details.replace("Desde el feed de Rise Desk","Desde Hoy en Rise Desk").replace(/\(.*?\)/,`(${CATEGORY_LABEL[categoryOf(i)]}, edición ${i.feed_date})`);
      const {error}=await client!.from("hub_tasks").insert({owner_id:uid,title:t.title,details,assignee:"renzo",priority:3,project:CATEGORY_LABEL[categoryOf(i)],dedupe_key:t.dedupe_key});
      if(error?.code==="23505")throw new AlreadyTask();
      check(error);
    }});
}

// ---------------------------------------------------------------------------------------------
// Periódico «Hoy»
// ---------------------------------------------------------------------------------------------
/** Fecha de la edición actual (Amsterdam). Cambia sola a medianoche y al volver a la pestaña. */
export function useToday():string{
  const [today,setToday]=useState(()=>editionDate());
  useEffect(()=>{
    let t:ReturnType<typeof setTimeout>;
    const tick=()=>{setToday(editionDate());t=setTimeout(tick,msUntilNextEdition()+500);};
    t=setTimeout(tick,msUntilNextEdition()+500);
    const onVisible=()=>{if(document.visibilityState==="visible")setToday(editionDate());};
    document.addEventListener("visibilitychange",onVisible);
    return()=>{clearTimeout(t);document.removeEventListener("visibilitychange",onVisible);};
  },[]);
  return today;
}
/** Elementos de una edición: feed_date = date (incluye archivados para poder restaurarlos desde el artículo). */
export function useEditionItems(date:string){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","edition",uid,date],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).eq("feed_date",date).order("created_at",{ascending:true}).limit(300);
      check(error);return (data??[]) as EdItem[];
    }});
}
/** Otros elementos del mismo run_key (oportunidades de un informe). */
export function useRunItems(runKey:string|null|undefined){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","run-items",uid,runKey],enabled:!!client&&!!uid&&!!runKey,staleTime:5000,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).eq("run_key",runKey!).order("created_at",{ascending:true}).limit(100);
      check(error);return (data??[]) as EdItem[];
    }});
}
/** Guardados, de cualquier fecha. */
export function useSaved(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","saved",uid],enabled:!!client&&!!uid,staleTime:5000,refetchInterval:POLL_MS,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).not("saved_at","is",null).order("saved_at",{ascending:false}).limit(1000);
      check(error);return (data??[]) as EdItem[];
    }});
}
/** Resumen de todas las ediciones para la hemeroteca (sin el texto de los informes). */
export function useEditionIndex(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","edition-index",uid],enabled:!!client&&!!uid,staleTime:15000,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select("feed_date,kind,topic,tags,run_key,read_at,saved_at,archived_at").order("feed_date",{ascending:false}).limit(10000);
      check(error);return editionDays(((data??[]) as Omit<EdItem,"body_md">[]).map(i=>({...i,body_md:null})));
    }});
}
/** Convierte una acción recomendada en tarea de Renzo. dedupe_key accion:<id>:<hash>: no se duplica. */
export function useActionToTask(){
  const {client,uid}=useSession();
  const qc=useQueryClient();
  return useMutation({onSuccess:()=>qc.invalidateQueries({queryKey:["desk"]}),
    mutationFn:async({item,text}:{item:EdItem;text:string})=>{
      const {error}=await client!.from("hub_tasks").insert({owner_id:uid,title:text.slice(0,300),assignee:"renzo",priority:3,
        project:CATEGORY_LABEL[categoryOf(item)],details:`Acción recomendada en «${item.title}» (Hoy, ${item.feed_date}).`,dedupe_key:actionKey(item.id,text)});
      if(error?.code==="23505")throw new AlreadyTask("Esta acción ya está en tus tareas.");
      check(error);
    }});
}
