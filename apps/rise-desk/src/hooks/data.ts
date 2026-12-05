// Datos de Rise Desk. Lecturas y escrituras directas con RLS (usuario = Renzo).
// Los agentes NO usan esta capa: escriben con las funciones hub_agent.* (docs/AGENT-PROTOCOL.md).
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useAuth} from "@/lib/auth/AuthProvider";
import type {Activity,Assignee,FeedItem,Task,TaskStatus} from "~/lib/desk";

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

const TASK_COLS="id,owner_id,title,details,assignee,status,priority,due_date,project,source,source_ref,dedupe_key,created_by,updated_by,owner_edited,version,completed_at,archived_at,created_at,updated_at";
const FEED_COLS="id,kind,title,summary,body_md,url,source_name,topic,tags,relevance,published_at,feed_date,run_key,created_by,read_at,saved_at,archived_at,created_at,version";

export function useTasks(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","tasks",uid],enabled:!!client&&!!uid,staleTime:15000,refetchInterval:60000,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_tasks").select(TASK_COLS).order("updated_at",{ascending:false}).limit(500);
      check(error);return (data??[]) as Task[];
    }});
}
export function useFeed(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","feed",uid],enabled:!!client&&!!uid,staleTime:30000,refetchInterval:120000,
    retry:(n,e)=>!(e instanceof DeskBackendMissing)&&n<2,
    queryFn:async()=>{
      const {data,error}=await client!.from("hub_feed_items").select(FEED_COLS).order("feed_date",{ascending:false}).order("created_at",{ascending:false}).limit(300);
      check(error);return (data??[]) as FeedItem[];
    }});
}
export function useActivity(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["desk","activity",uid],enabled:!!client&&!!uid,staleTime:15000,refetchInterval:60000,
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
      const key=["desk","feed"];await qc.cancelQueries({queryKey:key});
      qc.setQueriesData<FeedItem[]>({queryKey:key},old=>old?.map(i=>i.id===id?{...i,...patch}:i));
    },
    onSettled:()=>{qc.invalidateQueries({queryKey:["desk"]});},
  });
}
