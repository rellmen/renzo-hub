// Rise Desk · lógica editorial del periódico «Hoy» (pura, sin red). Probada en editorial.test.ts.
// La edición de un día son los elementos con feed_date = ese día (Europe/Amsterdam), nunca los de días anteriores.
import type {FeedItem} from "./desk";
import {safeUrl} from "./desk";

export const TZ="Europe/Amsterdam";

// ---------------------------------------------------------------------------------------------
// Fechas en Europe/Amsterdam
// ---------------------------------------------------------------------------------------------
function parts(now:Date){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",weekday:"short"}).formatToParts(now).map(x=>[x.type,x.value]));
  return {date:`${p.year}-${p.month}-${p.day}`,hour:Number(p.hour),minute:Number(p.minute),second:Number(p.second),
    weekday:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(p.weekday)};
}
/** Fecha editorial de hoy (AAAA-MM-DD) en Amsterdam. */
export const editionDate=(now:Date=new Date())=>parts(now).date;
/** Día de la semana (0 domingo … 6 sábado) de una fecha AAAA-MM-DD. */
export const weekdayOf=(date:string)=>new Date(`${date}T12:00:00Z`).getUTCDay();
/** Milisegundos hasta la próxima medianoche de Amsterdam (para abrir la edición nueva sin recargar). */
export function msUntilNextEdition(now:Date=new Date()):number{
  const p=parts(now);
  const left=((24-p.hour)*3600-p.minute*60-p.second)*1000-now.getMilliseconds();
  // En los cambios de hora el día dura 23 o 25 h: se vuelve a comprobar al llegar y, como mucho, se reprograma.
  return Math.max(1000,left);
}
export function addDays(date:string,n:number):string{
  const d=new Date(`${date}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
const fmt=(date:string,o:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat("es-ES",{timeZone:"UTC",...o}).format(new Date(`${date}T12:00:00Z`));
/** «sábado, 5 de diciembre de 2026». */
export const longDate=(date:string)=>fmt(date,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
export const monthLabel=(ym:string)=>fmt(`${ym}-01`,{month:"long",year:"numeric"});
export const shortDate=(date:string)=>fmt(date,{day:"numeric",month:"short"});

// ---------------------------------------------------------------------------------------------
// Categorías editoriales. ChatGPT indica la categoría con `topic` (valores exactos en
// docs/DAILY-EDITORIAL-PROTOCOL.md). Para lo ya publicado se deduce de kind, run_key y tags.
// ---------------------------------------------------------------------------------------------
export type Category="actualidad"|"empleo"|"zzp"|"freelance"|"negocios-ia"|"inteligencia-profesional"|"investigacion"|"seguimiento";
export const CATEGORIES:Category[]=["actualidad","empleo","zzp","freelance","negocios-ia","inteligencia-profesional","investigacion","seguimiento"];
export const CATEGORY_LABEL:Record<Category,string>={
  actualidad:"Actualidad",empleo:"Empleo",zzp:"ZZP",freelance:"Freelance","negocios-ia":"Negocios e IA",
  "inteligencia-profesional":"Inteligencia profesional",investigacion:"Investigaciones especiales",seguimiento:"Seguimiento personal"};
const norm=(s:string|null|undefined)=>(s??"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
const ALIASES:Record<string,Category>={
  actualidad:"actualidad",news:"actualidad",noticias:"actualidad",
  empleo:"empleo",employment:"empleo",jobs:"empleo",job:"empleo",trabajo:"empleo",
  zzp:"zzp",
  freelance:"freelance","freelance-hunter":"freelance",
  "negocios-ia":"negocios-ia",negocio:"negocios-ia",negocios:"negocios-ia",business:"negocios-ia","business-ai":"negocios-ia",ia:"negocios-ia",ai:"negocios-ia",
  "inteligencia-profesional":"inteligencia-profesional",carrera:"inteligencia-profesional",career:"inteligencia-profesional",profesional:"inteligencia-profesional",
  investigacion:"investigacion",investigaciones:"investigacion",research:"investigacion",especial:"investigacion",
  seguimiento:"seguimiento",followup:"seguimiento","follow-up":"seguimiento",personal:"seguimiento",
};
/** Prefijos de run_key de las automatizaciones (antes del -AAAA-MM-DD / -AAAA-wNN). */
export function runPrefix(runKey:string|null|undefined):string{
  return norm(runKey).replace(/-(\d{4})(-\d{2}-\d{2}|-w\d{1,2}).*$/,"");
}
export function categoryOf(i:Pick<FeedItem,"kind"|"topic"|"tags"|"run_key">):Category{
  const t=ALIASES[norm(i.topic)];if(t)return t;
  if(i.kind==="job")return "empleo";if(i.kind==="zzp")return "zzp";if(i.kind==="freelance")return "freelance";
  const r=ALIASES[runPrefix(i.run_key)];if(r)return r;
  const hay=[i.topic,...(i.tags??[])].map(norm).join(" ");
  if(/\b(empleo|vacante|employment)/.test(hay))return "empleo";
  if(/\bzzp|opdracht/.test(hay))return "zzp";
  if(/\bfreelance/.test(hay))return "freelance";
  if(/\b(investigacion|research)/.test(hay))return "investigacion";
  if(/\b(seguimiento|follow)/.test(hay))return "seguimiento";
  if(/\b(negocio|business|ia|ai|startup|mercado)\b/.test(hay))return "negocios-ia";
  if(/\b(carrera|career|profesional|formacion|certific|salario)/.test(hay))return "inteligencia-profesional";
  return "actualidad";
}

export const isOpportunity=(i:Pick<FeedItem,"kind">)=>i.kind==="job"||i.kind==="zzp"||i.kind==="freelance";
/** Pruebas técnicas de conexión: se ven en Archivo y Actividad, nunca en el periódico. */
export const isTechnical=(i:Pick<FeedItem,"topic"|"tags"|"run_key">)=>
  norm(i.topic)==="integracion"||(i.tags??[]).some(t=>norm(t)==="prueba-tecnica")||/^connector-test/.test(norm(i.run_key));
/** Actualización relevante de una oportunidad ya publicada (protocolo: dedupe_key …:upd:AAAA-MM-DD o etiqueta actualizacion). */
export const isUpdate=(i:Pick<FeedItem,"tags">&{dedupe_key?:string|null})=>
  (i.tags??[]).some(t=>norm(t)==="actualizacion")||/:upd:/.test(i.dedupe_key??"");
export const isArticle=(i:Pick<FeedItem,"kind"|"body_md">)=>i.kind==="report"||(i.body_md??"").trim().length>600;

// ---------------------------------------------------------------------------------------------
// Notion fuera del lector: los informes se leen en Rise Desk, nunca enlazando a Notion.
// ---------------------------------------------------------------------------------------------
export function isNotionUrl(u:string|null|undefined):boolean{
  const s=safeUrl(u??null);if(!s)return false;
  try{const h=new URL(s).hostname.toLowerCase();return /(^|\.)notion\.(so|site|com)$/.test(h);}catch{return false;}
}
/** URL de la fuente original (sin Notion). */
export const sourceUrl=(i:Pick<FeedItem,"url">)=>isNotionUrl(i.url)?null:safeUrl(i.url);
/** Fuentes del artículo: URL propia y enlaces del texto, sin duplicados ni Notion. */
export function articleSources(i:Pick<FeedItem,"url"|"body_md">):{url:string;host:string}[]{
  const seen=new Set<string>();const out:{url:string;host:string}[]=[];
  const add=(u:string)=>{const s=safeUrl(u.replace(/[).,;:]+$/,""));
    if(s&&!isNotionUrl(s)&&!seen.has(s)){seen.add(s);out.push({url:s,host:new URL(s).hostname.replace(/^www\./,"")});}};
  if(i.url)add(i.url);
  for(const m of (i.body_md??"").matchAll(/https?:\/\/[^\s<>"'\])]+/g))add(m[0]);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------------------------
export function wordCount(s:string|null|undefined):number{
  return (s??"").replace(/```[\s\S]*?```/g," ").replace(/[#>*_`|\-[\]()]/g," ").split(/\s+/).filter(w=>/\w/.test(w)).length;
}
/** Minutos de lectura (220 palabras/min, mínimo 1). */
export const readingMinutes=(words:number)=>Math.max(1,Math.round(words/220));
export const itemWords=(i:Pick<FeedItem,"title"|"summary"|"body_md">)=>wordCount(i.title)+wordCount(i.summary)+wordCount(i.body_md);

/** Acciones recomendadas: elementos de lista bajo un título «Acciones recomendadas», «Próximos pasos» o «Qué hacer». */
export function actionsOf(md:string|null|undefined):string[]{
  const out:string[]=[];let inside=false;
  for(const raw of (md??"").split(/\r?\n/)){
    const line=raw.trim();
    const h=line.match(/^#{1,6}\s+(.*)$/);
    if(h){inside=/acciones? (recomendadas?|sugeridas?)|pr[oó]ximos pasos|qu[eé] hacer|siguientes pasos/i.test(h[1]);continue;}
    if(!inside)continue;
    const li=line.match(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/);
    if(li){const t=li[1].replace(/\*\*|__|`/g,"").replace(/\[([^\]]+)\]\([^)]*\)/g,"$1").trim();if(t)out.push(t.slice(0,280));}
  }
  return out;
}
/** Clave estable para no duplicar una tarea creada desde una acción. */
export function actionKey(itemId:string,text:string):string{
  let h=5381;for(const c of norm(text))h=((h<<5)+h+c.charCodeAt(0))>>>0;
  return `accion:${itemId}:${h.toString(36)}`;
}

// ---------------------------------------------------------------------------------------------
// Edición del día
// ---------------------------------------------------------------------------------------------
export type EdItem=FeedItem&{dedupe_key?:string|null};
export type EditionSection={category:Category;articles:EdItem[];briefs:EdItem[];opportunities:EdItem[]};
export type Edition={
  date:string;items:EdItem[];featured:EdItem|null;sections:EditionSection[];
  /** Oportunidades que pertenecen a un informe del mismo run_key (se ven dentro del artículo). */
  attached:Map<string,EdItem[]>;
  reports:number;minutes:number;unread:number;
  priorities:{item:EdItem;text:string;key:string}[];
};
const score=(i:EdItem)=>((i.tags??[]).some(t=>norm(t)==="destacado")?1000:0)+(i.relevance??50)+(isArticle(i)?30:0)+(isUpdate(i)?5:0);
const byScore=(a:EdItem,b:EdItem)=>score(b)-score(a)||(b.published_at??b.created_at).localeCompare(a.published_at??a.created_at);

/** Construye la edición de `date`: solo elementos con feed_date = date, sin archivar y sin pruebas técnicas. */
export function buildEdition(all:EdItem[],date:string):Edition{
  const items=all.filter(i=>i.feed_date===date&&!i.archived_at&&!isTechnical(i));
  const articles=items.filter(isArticle);
  const attached=new Map<string,EdItem[]>();
  const attachedIds=new Set<string>();
  for(const a of articles){
    if(!a.run_key)continue;
    const opps=items.filter(o=>o.id!==a.id&&isOpportunity(o)&&!isArticle(o)&&o.run_key===a.run_key).sort(byScore);
    if(opps.length){attached.set(a.id,opps);opps.forEach(o=>attachedIds.add(o.id));}
  }
  const featured=[...articles].sort(byScore)[0]??[...items].sort(byScore)[0]??null;
  const sections:EditionSection[]=[];
  for(const c of CATEGORIES){
    const inCat=items.filter(i=>categoryOf(i)===c&&i.id!==featured?.id&&!attachedIds.has(i.id));
    const s:EditionSection={category:c,articles:inCat.filter(isArticle).sort(byScore),
      opportunities:inCat.filter(i=>!isArticle(i)&&isOpportunity(i)).sort(byScore),
      briefs:inCat.filter(i=>!isArticle(i)&&!isOpportunity(i)).sort(byScore)};
    if(s.articles.length+s.opportunities.length+s.briefs.length)sections.push(s);
  }
  const priorities:Edition["priorities"]=[];const seen=new Set<string>();
  for(const a of [...articles].sort(byScore))for(const text of actionsOf(a.body_md)){
    const k=norm(text);if(priorities.length>=3||seen.has(k))continue;
    seen.add(k);priorities.push({item:a,text,key:actionKey(a.id,text)});
  }
  return {date,items,featured,sections,attached,reports:articles.length,
    minutes:items.length?readingMinutes(items.reduce((n,i)=>n+itemWords(i),0)):0,
    unread:items.filter(i=>!i.read_at).length,priorities};
}
/** Categoría con que se presenta el destacado. */
export const featuredCategory=(e:Edition)=>e.featured?categoryOf(e.featured):null;

// ---------------------------------------------------------------------------------------------
// Calendario editorial de ChatGPT (horas de inicio previstas, Europe/Amsterdam)
// ---------------------------------------------------------------------------------------------
export type Slot={id:string;label:string;category:Category;days:number[];hour:number;prefixes:string[]};
const DAILY=[0,1,2,3,4,5,6];
export const SCHEDULE:Slot[]=[
  {id:"empleo",label:"Radar de empleo",category:"empleo",days:DAILY,hour:8,prefixes:["employment","empleo"]},
  {id:"zzp",label:"Radar ZZP",category:"zzp",days:DAILY,hour:9,prefixes:["zzp"]},
  {id:"freelance",label:"Freelance Hunter",category:"freelance",days:DAILY,hour:10,prefixes:["freelance"]},
  {id:"seguimiento",label:"Seguimiento personal",category:"seguimiento",days:[1,2,3,4,5],hour:11,prefixes:["followup","seguimiento"]},
  {id:"negocios",label:"Negocios e IA",category:"negocios-ia",days:[6],hour:10,prefixes:["business","business-ai","negocios"]},
  {id:"carrera",label:"Inteligencia profesional",category:"inteligencia-profesional",days:[1],hour:8,prefixes:["career","carrera"]},
];
/** Margen tras la hora de inicio antes de considerar una publicación retrasada. */
export const LATE_AFTER_HOURS=3;
export type SlotState="pendiente"|"publicada"|"retrasada"|"error";
export type RunLite={run_key:string;result:Record<string,unknown>;created_at:string};
/**
 * Estado de cada publicación prevista para `date`. «error» solo con evidencia: una ejecución de ese día
 * cuyo resultado trae status "error" o un campo error. Una edición aún incompleta es «pendiente», no fallo.
 */
export function scheduleFor(date:string,items:EdItem[],runs:RunLite[],now:Date=new Date()):{slot:Slot;state:SlotState}[]{
  const wd=weekdayOf(date);const today=editionDate(now);const hour=parts(now).hour+parts(now).minute/60;
  const day=items.filter(i=>i.feed_date===date&&!isTechnical(i));
  return SCHEDULE.filter(s=>s.days.includes(wd)).map(slot=>{
    const published=day.some(i=>slot.prefixes.includes(runPrefix(i.run_key))||(categoryOf(i)===slot.category&&isArticle(i)));
    if(published)return {slot,state:"publicada" as const};
    const failed=runs.some(r=>slot.prefixes.includes(runPrefix(r.run_key))&&r.run_key.includes(date)&&
      (r.result?.status==="error"||r.result?.error!=null));
    if(failed)return {slot,state:"error" as const};
    if(date<today)return {slot,state:"retrasada" as const};
    if(date>today)return {slot,state:"pendiente" as const};
    return {slot,state:hour>=slot.hour+LATE_AFTER_HOURS?"retrasada" as const:"pendiente" as const};
  });
}

// ---------------------------------------------------------------------------------------------
// Hemeroteca
// ---------------------------------------------------------------------------------------------
export type DayStat={date:string;items:number;articles:number;unread:number;saved:number};
export function editionDays(all:Pick<EdItem,"feed_date"|"archived_at"|"read_at"|"saved_at"|"kind"|"body_md"|"topic"|"tags"|"run_key">[]):DayStat[]{
  const by=new Map<string,DayStat>();
  for(const i of all){
    if(i.archived_at||isTechnical(i))continue;
    const d=by.get(i.feed_date)??{date:i.feed_date,items:0,articles:0,unread:0,saved:0};
    d.items++;if(isArticle(i))d.articles++;if(!i.read_at)d.unread++;if(i.saved_at)d.saved++;
    by.set(i.feed_date,d);
  }
  return [...by.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
/** Semanas (lunes primero) del mes AAAA-MM: celdas con fecha o null. */
export function monthGrid(ym:string):(string|null)[][]{
  const first=`${ym}-01`;const lead=(weekdayOf(first)+6)%7;
  const days:string[]=[];for(let d=first;d.startsWith(ym);d=addDays(d,1))days.push(d);
  const cells:(string|null)[]=[...Array(lead).fill(null),...days];
  while(cells.length%7)cells.push(null);
  const weeks:(string|null)[][]=[];for(let i=0;i<cells.length;i+=7)weeks.push(cells.slice(i,i+7));
  return weeks;
}
export function shiftMonth(ym:string,n:number):string{
  const [y,m]=ym.split("-").map(Number);const d=new Date(Date.UTC(y,m-1+n,1));return d.toISOString().slice(0,7);
}
