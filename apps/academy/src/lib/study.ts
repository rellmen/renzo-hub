// Rise Academy · lógica pura (sin red). Probada en study.test.ts.
// Regla de Rise: nunca inventar cifras. null = fuente no disponible, nunca 0.
import {CATALOG,lessonMeta} from "@/lib/academy/content";
import {localDay,weekRange} from "@/lib/academy-today.mjs";
import {daysUntil,type ProgressRow} from "@/lib/academy/engine.mjs";

/** Sesión de estudio medida en modo foco (hub_records · learning · study_session). */
export type StudySession={id:string;lesson_id:string|null;course:string|null;started_at:string;ended_at:string;minutes:number};

/** Materias de la ruta elegida (prueba +25 de Cataluña, opción E). Física solo si es la optativa guardada. */
export function routeCourses(elective:"economia"|"fisica"="economia"){
  const base=["matematicas","catalan","castellano","comentario","ingles"];
  return [...base.slice(0,1),elective,...base.slice(1)];
}

/** Enlace interno de la app para un paso o repaso calculado por el motor de Rise. */
export function linkFor(to:string,search:{leccion?:string;idioma?:string}={}):string{
  if(search.leccion&&/^[a-z0-9-]{3,64}$/.test(search.leccion))return `/leccion/${search.leccion}`;
  if(to==="/aprender"){const c=search.idioma==="en"?"en":"nl";return `/repasar?idioma=${c}`;}
  return "/estudiar";
}

const minutesOf=(s:StudySession)=>{
  const m=Number(s.minutes);
  return Number.isFinite(m)&&m>0?Math.min(Math.round(m),600):0;
};
const dayOf=(iso:string|null|undefined)=>{
  const t=Date.parse(String(iso||""));return Number.isFinite(t)?localDay(new Date(t)):null;
};

/**
 * Minutos de UOC +25 en la semana: lo medido en modo foco es real; para lecciones completadas esa semana
 * sin ninguna sesión medida se usa su duración prevista (y se dice que es estimado).
 */
export function uocLessonMinutes({sessions,progress,now=new Date()}:{sessions:StudySession[]|null;progress:ProgressRow[]|null;now?:Date}){
  if(!sessions||!progress)return {measured:null as number|null,estimated:null as number|null};
  const w=weekRange(now);
  const inWeek=(d:string|null)=>!!d&&d>=w.start&&d<=w.end;
  const weekSessions=sessions.filter(s=>inWeek(dayOf(s.started_at)));
  const measured=weekSessions.reduce((a,s)=>a+minutesOf(s),0);
  const measuredLessons=new Set(weekSessions.map(s=>s.lesson_id).filter(Boolean));
  const estimated=progress.reduce((a,p)=>{
    const done=(p.status==="completed"||p.status==="mastered")&&inWeek(dayOf((p as {completed_at?:string|null}).completed_at));
    if(!done||measuredLessons.has(p.lesson_id))return a;
    const m=Number(lessonMeta(p.lesson_id)?.estimated_minutes);return a+(Number.isFinite(m)&&m>0?m:0);
  },0);
  return {measured,estimated};
}

/** Días de esta semana (lunes a domingo) con algo de estudio registrado. Sin rachas que castiguen. */
export function studyDays({sessions,entries,progress,mocks,now=new Date()}:{
  sessions?:StudySession[]|null;entries?:{kind?:string;date?:string}[]|null;progress?:ProgressRow[]|null;
  mocks?:{submitted_at?:string|null}[]|null;now?:Date}){
  const w=weekRange(now);
  const days=new Set<string>();
  for(const s of sessions||[])if(minutesOf(s)>0){const d=dayOf(s.started_at);if(d)days.add(d);}
  for(const e of entries||[])if(e?.kind==="learning"&&typeof e.date==="string")days.add(e.date.slice(0,10));
  for(const p of progress||[]){const d=dayOf((p as {completed_at?:string|null}).completed_at);if(d)days.add(d);}
  for(const m of mocks||[]){const d=dayOf(m?.submitted_at);if(d)days.add(d);}
  const start=new Date(w.start+"T12:00:00");
  return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const day=localDay(d);
    return {day,studied:days.has(day),today:day===localDay(now),future:day>localDay(now)};});
}

/** Minutos medidos por semana (últimas n semanas, la actual al final). */
export function weeklyHistory(sessions:StudySession[]|null,entries:{kind?:string;date?:string;minutes?:number}[]|null,n=12,now=new Date()){
  if(!sessions&&!entries)return null;
  const out:{start:string;minutes:number}[]=[];
  for(let i=n-1;i>=0;i--){
    const ref=new Date(now);ref.setDate(now.getDate()-i*7);
    const w=weekRange(ref);
    const inW=(d:string|null)=>!!d&&d>=w.start&&d<=w.end;
    let m=0;
    for(const s of sessions||[])if(inW(dayOf(s.started_at)))m+=minutesOf(s);
    for(const e of entries||[]){if(e?.kind!=="learning"||!inW(typeof e.date==="string"?e.date.slice(0,10):null))continue;
      const x=Number(e.minutes);if(Number.isFinite(x)&&x>0)m+=Math.min(x,1440);}
    out.push({start:w.start,minutes:Math.round(m)});
  }
  return out;
}

/**
 * Ritmo necesario: lecciones con texto que faltan en la ruta, entre las semanas que quedan hasta la fase específica.
 * Devuelve null si no hay fecha o ya pasó.
 */
export function pace(progress:ProgressRow[]|null,elective:"economia"|"fisica",now=new Date()){
  if(!progress)return null;
  // Mismo cálculo de días que la cuenta atrás de Hoy.
  const days=daysUntil(CATALOG.exam_dates.especifica,now);
  if(days===null||days<=0)return null;
  const done=new Set(progress.filter(p=>p.status==="completed"||p.status==="mastered").map(p=>p.lesson_id));
  const courses=new Set(routeCourses(elective));
  let total=0,left=0;
  for(const c of CATALOG.courses){if(!courses.has(c.slug))continue;
    for(const m of c.modules)for(const l of m.lessons){if(!l.has_content)continue;total++;if(!done.has(l.id))left++;}}
  const weeks=Math.max(1,days/7);
  return {days,total,left,done:total-left,perWeek:Math.ceil(left/weeks)};
}

/** mm:ss o h:mm:ss para el temporizador de foco. */
export function clock(seconds:number){
  const s=Math.max(0,Math.floor(seconds));
  const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;
  const p=(x:number)=>String(x).padStart(2,"0");
  return h?`${h}:${p(m)}:${p(r)}`:`${p(m)}:${p(r)}`;
}
