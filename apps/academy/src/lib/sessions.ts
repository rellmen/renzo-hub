// Rise Academy · sesiones de estudio medidas en modo foco.
// hub_records con domain "learning" y record_type "study_session": tabla y RLS por dueño ya existentes, sin migraciones.
// Una sesión = un id estable; se guarda al minuto 1 y se actualiza cada minuto, así un cierre brusco pierde como mucho 1 min.
import type {SupabaseClient} from "@supabase/supabase-js";
import type {StudySession} from "./study";

const TYPE="study_session";

export async function loadSessions(client:SupabaseClient,uid:string,days=120):Promise<StudySession[]>{
  if(!client?.from||!uid)throw Error("Inicia sesión para ver tus sesiones.");
  const since=new Date(Date.now()-days*86400000).toISOString();
  const {data,error}=await client.from("hub_records").select("id,payload,occurred_at,status")
    .eq("owner_id",uid).eq("domain","learning").eq("record_type",TYPE).gte("occurred_at",since)
    .order("occurred_at",{ascending:false}).limit(2000);
  if(error)throw Error("No se pudieron cargar tus sesiones de estudio.");
  return (data||[]).filter(r=>r.status!=="archived").map(r=>{
    const p=(r.payload||{}) as Partial<StudySession>;
    return {id:r.id,lesson_id:typeof p.lesson_id==="string"?p.lesson_id:null,course:typeof p.course==="string"?p.course:null,
      started_at:String(p.started_at||r.occurred_at),ended_at:String(p.ended_at||r.occurred_at),minutes:Number(p.minutes)||0};
  });
}

/** Crea o actualiza la sesión (mismo id). Nunca borra. */
export async function saveSession(client:SupabaseClient,uid:string,s:StudySession&{title:string}){
  if(!client?.from||!uid)throw Error("Sin sesión.");
  const minutes=Math.max(0,Math.min(600,Math.round(s.minutes)));
  const {error}=await client.from("hub_records").upsert({
    id:s.id,owner_id:uid,domain:"learning",record_type:TYPE,title:`Estudio · ${s.title}`.slice(0,200),status:"done",
    occurred_at:s.started_at,source:"manual",
    payload:{lesson_id:s.lesson_id,course:s.course,started_at:s.started_at,ended_at:s.ended_at,minutes,app:"rise-academy"},
  },{onConflict:"id"});
  if(error)throw Error("No se pudo guardar el tiempo de estudio.");
}

export function newSessionId(){
  if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();
  throw Error("Se necesita una conexión segura (HTTPS).");
}
