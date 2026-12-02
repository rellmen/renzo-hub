import {useMemo} from "react";
import {Link} from "react-router-dom";
import {ArrowRight,CalendarClock,ChevronRight,ClipboardCheck,GraduationCap,Languages,Repeat} from "lucide-react";
import {CATALOG,courseTitle,lessonMeta} from "@/lib/academy/content";
import {daysUntil,todayPlan} from "@/lib/academy/engine.mjs";
import {AcademyBackendMissing} from "@/lib/academy/records.mjs";
import {shiftPreview} from "@/lib/shift-state.mjs";
import {tasksForDay} from "@/lib/career-path.mjs";
import {localDay,nextStep,reviewQueue,studySlot,weeklyMinutes} from "@/lib/academy-today.mjs";
import {useAcademy,useLearning,useSessions,useShifts} from "~/hooks/data";
import {linkFor,studyDays,uocLessonMinutes} from "~/lib/study";
import {cn,WEEKDAY} from "~/lib/format";
import {Card,Notice,Progress} from "~/components/ui";

const SHIFT_LABEL:Record<string,string>={"Morning Shift":"Turno de mañana","Evening Shift":"Turno de tarde","Vacation":"Libre"};
const lessonInfo=(id:string)=>{const m=lessonMeta(id);return m?{title:m.title,course_title:m.course_title}:null;};
const ROADMAP_COURSE:Record<string,string>={math:"matematicas",economy:"economia",catalan:"catalan",spanish:"castellano",comment:"comentario",english:"ingles",physics:"fisica"};

/** Hoy: abrir la app = saber qué estudiar y empezar en un toque. */
export function Hoy(){
  const uoc=useAcademy(),learning=useLearning(),shifts=useShifts(),sessions=useSessions();
  const data=uoc.data;
  const plan=useMemo(()=>data?todayPlan(CATALOG,{progressRows:data.progress,reviews:data.reviews,attempts:data.attempts,prefs:data.prefs}):null,[data]);
  const queue=reviewQueue({learning:learning.data??null,uocDue:plan?plan.due:null,lessonInfo});
  const base=weeklyMinutes({entries:learning.data?.entries??null,mocks:data?.mocks??null,exams:data?.exams??null,progress:[],goal:data?.prefs?.weekly_minutes??null});
  const lessons=uocLessonMinutes({sessions:sessions.data??null,progress:data?.progress??null});
  const total=base.selflearn===null&&base.uocTimed===null&&lessons.measured===null?null:
    (base.selflearn??0)+(base.uocTimed??0)+(lessons.measured??0)+(lessons.estimated??0);
  const goal=base.goal;
  const weekly={...base,total,pct:goal&&total!==null?Math.min(100,Math.round(total/goal*100)):null};
  const shift=shifts.data?shiftPreview(shifts.data,localDay()):undefined;
  const slot=studySlot(shift,data?.prefs?.session_minutes??null);
  const preferCourses=tasksForDay(localDay()).map(t=>ROADMAP_COURSE[t.source]).filter((c):c is string=>!!c);
  const step=nextStep({preferCourses,queue,uocNext:plan?plan.next.map(n=>({...n,courseTitle:courseTitle(n.course)})):null,slot,weekly,uocOn:true});
  const days=studyDays({sessions:sessions.data,entries:learning.data?.entries,progress:data?.progress,mocks:data?.mocks});
  const loading=uoc.isLoading||learning.isLoading;
  const general=daysUntil(CATALOG.exam_dates.general),especifica=daysUntil(CATALOG.exam_dates.especifica);
  const dueCount=queue.items.reduce((a,i)=>a+i.count,0);
  const lastMock=(data?.mocks||[]).filter(m=>m.submitted_at).sort((a,b)=>String(b.submitted_at).localeCompare(String(a.submitted_at)))[0];
  const mockDays=lastMock?Math.floor((Date.now()-Date.parse(String(lastMock.submitted_at)))/86400000):null;

  return <div className="space-y-5">
    <div>
      <p className="eyebrow">{new Date().toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"})}</p>
      <h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">Lo que toca hoy</h1>
    </div>

    {uoc.error instanceof AcademyBackendMissing&&<Notice tone="warn">Academia no está instalada en este entorno: puedes leer, pero no se guarda progreso.</Notice>}
    {uoc.error&&!(uoc.error instanceof AcademyBackendMissing)&&<Notice tone="error">No se pudo cargar tu progreso de +25. Vuelve a intentarlo en un momento.</Notice>}

    {/* Acción principal */}
    <section className="surface rim relative overflow-hidden p-5 sm:p-7" style={{background:"radial-gradient(120% 140% at 100% 0%, color-mix(in oklab, var(--learn) 22%, transparent), transparent 60%)"}}>
      <p className="eyebrow text-learn">Siguiente paso</p>
      <h2 className="mt-2 font-display text-[1.75rem] leading-tight sm:text-4xl">{loading?"Preparando tu día…":step.title}</h2>
      {!loading&&<>
        <p className="mt-2 text-sm text-muted-foreground">{step.detail}{step.minutes?` · ≈${step.minutes} min`:""}</p>
        <p className="mt-1 text-sm text-platinum/85">{step.reason}</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link to={linkFor(step.to,step.search)} className="btn-learn min-h-12 px-6 text-base">Empezar <ArrowRight className="h-5 w-5"/></Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarClock className="h-4 w-4"/>
            {shift?`${SHIFT_LABEL[shift]||shift} · `:""}{slot.moment}{slot.work!==null?` · hueco ≈${slot.budget} min`:""}</span>
        </div>
      </>}
    </section>

    <div className="grid gap-3 sm:grid-cols-3">
      <div className="surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Examen +25</p>
        <p className="tabular mt-1 text-2xl font-semibold">{general!==null&&general>=0?`${general} días`:"—"}</p>
        <p className="text-xs text-muted-foreground">Fase general · específica en {especifica??"—"} días</p>
      </div>
      <div className="surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Esta semana</p>
        <p className="tabular mt-1 text-2xl font-semibold">{weekly.total===null?"—":`${weekly.total} min`}<span className="text-sm font-normal text-muted-foreground">{goal?` / ${goal}`:""}</span></p>
        {weekly.pct!==null?<div className="mt-2"><Progress value={weekly.pct} label="Objetivo semanal"/></div>:<p className="text-xs text-muted-foreground">Fija tu objetivo en Ajustes</p>}
      </div>
      <div className="surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Días con estudio</p>
        <ol className="mt-2 grid grid-cols-7 gap-1.5" aria-label="Días con estudio esta semana">
          {days.map((d,i)=><li key={d.day} className="flex flex-col items-center gap-1">
            <span aria-label={`${d.day}: ${d.studied?"estudiado":"sin estudio"}`} className={cn("grid h-7 w-7 place-items-center rounded-full border text-[10px] font-semibold",
              d.studied?"border-learn bg-learn text-white":d.today?"border-learn/70 text-foreground":d.future?"border-hairline text-muted-foreground/50":"border-hairline text-muted-foreground")}>{WEEKDAY[i]}</span>
          </li>)}
        </ol>
      </div>
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card eyebrow="Repasos" title={queue.total===null?(loading?"Consultando…":dueCount?`${dueCount}+ por repasar`:"Datos incompletos"):queue.total===0?"Al día":`${queue.total} por repasar`}
        action={queue.items.length>0?<Link to="/repasar" className="text-xs font-semibold text-learn">Ver todo</Link>:undefined}>
        {!queue.items.length&&!loading&&<p className="text-sm text-muted-foreground">Nada pendiente en +25 ni en idiomas.</p>}
        <ul className="space-y-2">{queue.items.slice(0,3).map(i=><li key={i.id}>
          <Link to={linkFor(i.to,i.search)} className="flex min-h-12 items-center gap-3 rounded-2xl border border-hairline bg-foreground/[0.025] p-3 hover:border-learn/40">
            {i.source==="uoc"?<Repeat className="h-5 w-5 shrink-0 text-learn"/>:<Languages className="h-5 w-5 shrink-0 text-learn"/>}
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{i.label}</span><span className="block truncate text-xs text-muted-foreground">{i.detail} · ≈{i.minutes} min</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></Link></li>)}</ul>
      </Card>
      <Card eyebrow="Simulacro" title={lastMock?`Último hace ${mockDays} día${mockDays===1?"":"s"}`:"Aún no has hecho ninguno"}>
        <p className="text-sm text-muted-foreground">{lastMock&&mockDays!==null&&mockDays<7?"Bien: mantén uno por semana para medir cómo vas.":"Uno por semana con cronómetro te dice si vas a tiempo de verdad."}</p>
        <Link to="/examenes" className="btn-ghost mt-3 min-h-11"><ClipboardCheck className="h-4 w-4"/> Ir a exámenes</Link>
      </Card>
    </div>

    {plan&&plan.next.length>1&&<Card eyebrow="También puedes" title="Otras materias de hoy">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{plan.next.slice(0,4).map(n=><li key={n.course} className="min-w-0">
        <Link to={`/leccion/${n.lesson.id}`} className="flex min-h-12 items-center gap-3 rounded-2xl border border-hairline bg-foreground/[0.025] p-3 hover:border-learn/40">
          <GraduationCap className="h-5 w-5 shrink-0 text-learn"/>
          <span className="min-w-0 flex-1"><span className="block truncate text-xs text-muted-foreground">{courseTitle(n.course)} · {n.lesson.estimated_minutes} min</span>
            <span className="block truncate text-sm font-semibold">{n.lesson.title}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></Link></li>)}</ul>
    </Card>}
  </div>;
}
