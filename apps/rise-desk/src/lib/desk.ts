// Rise Desk · tipos y lógica pura (sin red). Probado en desk.test.ts.
import {clsx,type ClassValue} from "clsx";
import {twMerge} from "tailwind-merge";

export const cn=(...a:ClassValue[])=>twMerge(clsx(a));

export type Actor="renzo"|"claude"|"chatgpt"|"automation"|"system";
export type Assignee="renzo"|"claude"|"chatgpt";
export type TaskStatus="todo"|"doing"|"waiting"|"done";
export type FeedKind="news"|"job"|"zzp"|"freelance"|"report"|"note";

export type Task={
  id:string;owner_id:string;title:string;details:string|null;assignee:Assignee;status:TaskStatus;
  priority:1|2|3|4;due_date:string|null;project:string|null;source:string;source_ref:string|null;
  dedupe_key:string|null;created_by:Actor;updated_by:Actor;owner_edited:boolean;version:number;
  completed_at:string|null;archived_at:string|null;created_at:string;updated_at:string;
};
export type FeedItem={
  id:string;kind:FeedKind;title:string;summary:string|null;body_md:string|null;url:string|null;
  source_name:string|null;topic:string|null;tags:string[];relevance:number|null;published_at:string|null;
  feed_date:string;run_key:string|null;created_by:Actor;read_at:string|null;saved_at:string|null;
  archived_at:string|null;created_at:string;version:number;
};
export type Activity={
  id:number;actor:Actor;operation:"insert"|"update"|"status"|"archive"|"restore"|"publish_run";
  table_name:"hub_tasks"|"hub_feed_items"|"hub_agent_runs";record_id:string;changes:Record<string,unknown>;
  request_ref:string|null;occurred_at:string;
};

export const ACTOR_LABEL:Record<Actor,string>={renzo:"Tú",claude:"Claude",chatgpt:"ChatGPT",automation:"Automatización",system:"Sistema"};
export const ASSIGNEES:Assignee[]=["renzo","claude","chatgpt"];
export const STATUS_LABEL:Record<TaskStatus,string>={todo:"Pendiente",doing:"En curso",waiting:"Esperando",done:"Hecha"};
export const STATUSES:TaskStatus[]=["todo","doing","waiting","done"];
export const PRIORITY_LABEL:Record<number,string>={1:"Urgente",2:"Alta",3:"Normal",4:"Baja"};
export const KIND_LABEL:Record<FeedKind,string>={news:"Noticia",job:"Empleo",zzp:"ZZP",freelance:"Freelance",report:"Informe",note:"Nota"};
export const OP_LABEL:Record<Activity["operation"],string>={insert:"creó",update:"editó",status:"cambió el estado de",archive:"archivó",restore:"restauró",publish_run:"publicó en el feed"};

/** Fecha local de Ámsterdam en formato AAAA-MM-DD. */
export function todayAms(now:Date=new Date()):string{
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
}
export function isOverdue(t:Pick<Task,"due_date"|"status">,today=todayAms()):boolean{
  return !!t.due_date&&t.status!=="done"&&t.due_date<today;
}
const MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
export function dayLabel(d:string|null,today=todayAms()):string{
  if(!d)return "";
  const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d);if(!m)return d;
  const diff=Math.round((Date.UTC(+m[1],+m[2]-1,+m[3])-Date.UTC(+today.slice(0,4),+today.slice(5,7)-1,+today.slice(8,10)))/864e5);
  if(diff===0)return "Hoy";if(diff===1)return "Mañana";if(diff===-1)return "Ayer";
  return `${+m[3]} ${MES[+m[2]-1]}${m[1]!==today.slice(0,4)?" "+m[1]:""}`;
}
export function timeAgo(iso:string,now:Date=new Date()):string{
  const s=Math.max(0,Math.round((now.getTime()-new Date(iso).getTime())/1000));
  if(s<60)return "ahora";const m=Math.round(s/60);if(m<60)return `hace ${m} min`;
  const h=Math.round(m/60);if(h<24)return `hace ${h} h`;const d=Math.round(h/24);if(d<7)return `hace ${d} d`;
  return dayLabel(todayAms(new Date(iso)),todayAms(now));
}

/** Horas sin cambios a partir de las que una tarea de Claude o ChatGPT se marca «¿Sigue abierta?». */
export const STALE_HOURS=24;
/** Tarea de una IA, abierta y sin ningún cambio en STALE_HOURS: probablemente se terminó y nadie la cerró. */
export function isStale(t:Pick<Task,"assignee"|"status"|"archived_at"|"updated_at">,now:Date=new Date()):boolean{
  if(t.assignee==="renzo"||t.status==="done"||t.archived_at)return false;
  return now.getTime()-new Date(t.updated_at).getTime()>=STALE_HOURS*3600_000;
}

/** Orden de trabajo: abiertas primero; dentro, vencidas, prioridad, fecha y lo más reciente. */
export function sortTasks(list:Task[],today=todayAms()):Task[]{
  const rank=(t:Task)=>t.status==="done"?1:0;
  return [...list].sort((a,b)=>rank(a)-rank(b)
    ||Number(isOverdue(b,today))-Number(isOverdue(a,today))
    ||a.priority-b.priority
    ||(a.due_date??"9999").localeCompare(b.due_date??"9999")
    ||b.updated_at.localeCompare(a.updated_at));
}
export type TaskFilter="mias"|"claude"|"chatgpt"|"hechas"|"archivadas";
export function filterTasks(list:Task[],f:TaskFilter):Task[]{
  switch(f){
    case "mias":return list.filter(t=>!t.archived_at&&t.assignee==="renzo"&&t.status!=="done");
    case "claude":return list.filter(t=>!t.archived_at&&t.assignee==="claude"&&t.status!=="done");
    case "chatgpt":return list.filter(t=>!t.archived_at&&t.assignee==="chatgpt"&&t.status!=="done");
    case "hechas":return list.filter(t=>!t.archived_at&&t.status==="done");
    case "archivadas":return list.filter(t=>!!t.archived_at);
  }
}
export function counts(list:Task[],today=todayAms()){
  const open=list.filter(t=>!t.archived_at&&t.status!=="done");
  return {
    mine:open.filter(t=>t.assignee==="renzo").length,
    claude:open.filter(t=>t.assignee==="claude").length,
    chatgpt:open.filter(t=>t.assignee==="chatgpt").length,
    overdue:open.filter(t=>isOverdue(t,today)).length,
    doneToday:list.filter(t=>t.status==="done"&&!!t.completed_at&&todayAms(new Date(t.completed_at))===today).length,
  };
}

export type FeedFilter="todo"|"news"|"trabajo"|"guardados";
export function filterFeed(list:FeedItem[],f:FeedFilter):FeedItem[]{
  const live=list.filter(i=>!i.archived_at);
  if(f==="news")return live.filter(i=>i.kind==="news"||i.kind==="report");
  if(f==="trabajo")return live.filter(i=>i.kind==="job"||i.kind==="zzp"||i.kind==="freelance");
  if(f==="guardados")return live.filter(i=>!!i.saved_at);
  return live;
}
/** Agrupa por día del feed (más reciente primero) y ordena por relevancia dentro del día. */
export function groupFeedByDay(list:FeedItem[]):{day:string;items:FeedItem[]}[]{
  const map=new Map<string,FeedItem[]>();
  for(const i of list){const a=map.get(i.feed_date)??[];a.push(i);map.set(i.feed_date,a);}
  return [...map.entries()].sort((a,b)=>b[0].localeCompare(a[0]))
    .map(([day,items])=>({day,items:items.sort((a,b)=>(b.relevance??-1)-(a.relevance??-1)||b.created_at.localeCompare(a.created_at))}));
}
/** Solo enlaces http(s); cualquier otra cosa se descarta. */
export function safeUrl(u:string|null):string|null{
  if(!u)return null;try{const x=new URL(u);return x.protocol==="http:"||x.protocol==="https:"?x.toString():null;}catch{return null;}
}
export function hostOf(u:string|null):string{const s=safeUrl(u);if(!s)return "";try{return new URL(s).hostname.replace(/^www\./,"");}catch{return "";}}

/** Texto legible de una entrada del registro. */
export function describeActivity(a:Activity,titles:Map<string,string>):string{
  const what=a.table_name==="hub_tasks"?"la tarea":a.table_name==="hub_feed_items"?"el elemento":"una tanda";
  const title=titles.get(a.record_id)??(typeof a.changes.title==="string"?a.changes.title:"");
  if(a.operation==="publish_run"){const n=Number((a.changes as {new?:number}).new??0);return `${OP_LABEL.publish_run}: ${n} nuevo${n===1?"":"s"}`;}
  if(a.operation==="status"){
    const s=a.changes.status;const to=Array.isArray(s)?String(s[1]):"";
    return `${OP_LABEL.status} ${what}${title?` «${title}»`:""}${to?` → ${STATUS_LABEL[to as TaskStatus]??to}`:""}`;
  }
  return `${OP_LABEL[a.operation]} ${what}${title?` «${title}»`:""}`;
}

/** Validación del formulario de tarea (misma regla que la base: 1..300 caracteres). */
export function validateTask(input:{title:string;details?:string}):string|null{
  const t=input.title.trim();
  if(!t)return "Escribe un título.";
  if(t.length>300)return "El título admite como máximo 300 caracteres.";
  if((input.details??"").length>5000)return "Los detalles admiten como máximo 5000 caracteres.";
  return null;
}

// ---------------------------------------------------------------------------------------------
// Secciones del feed. Se deducen de kind + topic + tags, sin cambiar el contrato hub_agent:
// ChatGPT publica p. ej. kind "report" con topic "empleo" (run employment-AAAA-MM-DD).
// ---------------------------------------------------------------------------------------------
export type Section="actualidad"|"radar"|"negocio"|"carrera";
export const SECTION_LABEL:Record<Section,string>={actualidad:"Actualidad",radar:"Empleo, ZZP y freelance",negocio:"Negocios e IA",carrera:"Carrera"};
export const SECTIONS:Section[]=["actualidad","radar","negocio","carrera"];
const norm=(s:string|null|undefined)=>(s??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();
export function sectionOf(i:Pick<FeedItem,"kind"|"topic"|"tags"|"run_key">):Section{
  if(i.kind==="job"||i.kind==="zzp"||i.kind==="freelance")return "radar";
  const hay=[i.topic,...(i.tags??[]),(i.run_key??"").split("-")[0]].map(norm).join(" ");
  if(/\b(empleo|employment|trabajo|vacante|job|zzp|freelance|autonomo|opdracht)/.test(hay))return "radar";
  if(/\b(negocio|business|ia|ai|inteligencia artificial|startup|emprend|mercado)/.test(hay))return "negocio";
  if(/\b(carrera|career|profesional|formacion|certific|cv|linkedin|salario|skills?)/.test(hay))return "carrera";
  return "actualidad";
}
export const isReport=(i:Pick<FeedItem,"kind"|"body_md">)=>i.kind==="report"||(i.body_md??"").length>600;
export const isUnread=(i:Pick<FeedItem,"read_at"|"archived_at">)=>!i.read_at&&!i.archived_at;

/** Enlaces http(s) que aparecen en el informe (fuentes), sin duplicados y en orden. */
export function sourcesOf(i:Pick<FeedItem,"url"|"body_md">):{url:string;host:string}[]{
  const seen=new Set<string>();const out:{url:string;host:string}[]=[];
  const add=(u:string)=>{const s=safeUrl(u.replace(/[).,;]+$/,""));if(s&&!seen.has(s)){seen.add(s);out.push({url:s,host:hostOf(s)});}};
  if(i.url)add(i.url);
  for(const m of (i.body_md??"").matchAll(/https?:\/\/[^\s<>"'\])]+/g))add(m[0]);
  return out;
}

/** Tarea a partir de un elemento del feed (dedupe_key feed:<id>: no se duplica). */
export function taskFromItem(i:Pick<FeedItem,"id"|"title"|"url"|"kind"|"topic"|"tags"|"run_key">){
  const sec=sectionOf(i);
  const link=safeUrl(i.url);
  return {title:`Revisar: ${i.title}`.slice(0,300),
    details:[`Desde el feed de Rise Desk (${SECTION_LABEL[sec]}).`,link?`Enlace: ${link}`:null].filter(Boolean).join("\n"),
    project:sec==="radar"?(i.topic?i.topic[0].toUpperCase()+i.topic.slice(1):"Empleo"):SECTION_LABEL[sec],
    dedupe_key:`feed:${i.id}`};
}

/** Estado de una automatización a partir de su última ejecución (las diarias avisan tras 26 h). */
export type Run={id:string;actor:string;operation:string;run_key:string;result:Record<string,unknown>;created_at:string};
export function sourceOfRun(r:Pick<Run,"run_key">):string{
  const k=r.run_key.replace(/-(\d{4})(-\d{2}-\d{2}|-w\d{1,2}).*$/i,"");
  return k||r.run_key;
}
export function automationStatus(runs:Run[],now:Date=new Date()){
  const by=new Map<string,Run[]>();
  for(const r of runs){const k=`${r.actor}:${sourceOfRun(r)}`;by.set(k,[...(by.get(k)??[]),r]);}
  return [...by.entries()].map(([key,list])=>{
    const sorted=[...list].sort((a,b)=>b.created_at.localeCompare(a.created_at));
    const last=sorted[0];const hours=(now.getTime()-new Date(last.created_at).getTime())/36e5;
    const weekly=/-\d{4}-w\d{1,2}/i.test(last.run_key);
    const late=hours>(weekly?8*24:26);
    const newCount=Number((last.result as {new?:number}).new??0);
    return {key,actor:last.actor,source:sourceOfRun(last),last,runs:sorted.length,hours,late,newCount};
  }).sort((a,b)=>b.last.created_at.localeCompare(a.last.created_at));
}
