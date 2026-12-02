import {useMemo} from "react";
import {CATALOG,courseTitle} from "@/lib/academy/content";
import {courseProgress,skillMastery} from "@/lib/academy/engine.mjs";
import {useAcademy,useLearning,useSessions} from "~/hooks/data";
import {pace,routeCourses,weeklyHistory} from "~/lib/study";
import {cn,dayShort} from "~/lib/format";
import {Card,Kpi,Loading,Notice,Progress} from "~/components/ui";

/** Progreso: ¿voy a tiempo para abril? Minutos reales por semana, avance por materia y ritmo necesario. */
export function Progreso(){
  const uoc=useAcademy(),learning=useLearning(),sessions=useSessions();
  const data=uoc.data;
  const elective=data?.prefs?.elective||"economia";
  const route=routeCourses(elective);
  const courses=useMemo(()=>courseProgress(CATALOG,data?.progress).filter(c=>route.includes(c.slug)).sort((a,b)=>route.indexOf(a.slug)-route.indexOf(b.slug)),[data,route.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const skills=useMemo(()=>[...skillMastery(data?.attempts).values()].sort((a,b)=>a.pct-b.pct),[data]);
  const history=weeklyHistory(sessions.data??null,learning.data?.entries??null);
  const p=pace(data?.progress??null,elective);
  const goal=data?.prefs?.weekly_minutes??null;
  // Escala: si el objetivo queda muy por encima de lo estudiado, se escala a los datos para que se lean las barras.
  const top=Math.max(...(history||[]).map(h=>h.minutes),1);
  const max=goal&&goal<=top*2?Math.max(goal,top):top;
  const goalLine=!!goal&&goal<=max;
  const thisWeek=history?.at(-1)?.minutes??null;
  const avg4=history?Math.round(history.slice(-5,-1).reduce((a,h)=>a+h.minutes,0)/4):null;
  const mocks=(data?.mocks||[]).filter(m=>m.total_score!==null||m.auto_score!==null).sort((a,b)=>String(a.submitted_at).localeCompare(String(b.submitted_at)));

  if(uoc.isLoading)return <Loading/>;
  return <div className="space-y-5">
    <div>
      <p className="eyebrow">Progreso</p>
      <h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">¿Voy a tiempo?</h1>
    </div>
    {uoc.error&&<Notice tone="warn">No se pudo cargar todo tu progreso de +25.</Notice>}

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi label="Lecciones hechas" value={p?`${p.done}/${p.total}`:"—"} hint="de tu ruta +25"/>
      <Kpi label="Ritmo necesario" value={p?`${p.perWeek}/sem`:"—"} hint={p?`${p.left} lecciones en ${p.days} días`:"sin fecha"}/>
      <Kpi label="Esta semana" value={thisWeek===null?"—":`${thisWeek} min`} hint={goal?`objetivo ${goal} min`:"medido"} tone={goal&&thisWeek!==null?thisWeek>=goal?"good":"warn":"muted"}/>
      <Kpi label="Media 4 semanas" value={avg4===null?"—":`${avg4} min`} hint="minutos medidos"/>
    </div>

    <Card eyebrow="Últimas 12 semanas" title="Minutos de estudio medidos">
      {!history?<p className="text-sm text-muted-foreground">Sin datos.</p>:<>
        <div className="relative flex h-40 items-end gap-1.5 sm:gap-2" role="img" aria-label="Minutos de estudio por semana">
          {goalLine&&<div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-learn/50" style={{bottom:`${(goal||0)/max*100}%`}}>
            <span className="absolute -top-4 right-0 text-[10px] text-learn">objetivo {goal}</span></div>}
          {history.map((h,i)=><div key={h.start} className="flex h-full flex-1 flex-col justify-end" title={`Semana del ${dayShort(h.start)}: ${h.minutes} min`}>
            <div className={cn("w-full rounded-t-md",i===history.length-1?"bg-learn":"bg-learn/45")} style={{height:`${Math.max(h.minutes?3:0,h.minutes/max*100)}%`}}/>
          </div>)}
        </div>
        <div className="mt-1.5 flex gap-1.5 sm:gap-2">{history.map((h,i)=><span key={h.start} className="flex-1 text-center text-[9px] text-muted-foreground">{i%3===2||i===history.length-1?dayShort(h.start):""}</span>)}</div>
        {goal&&!goalLine&&<p className="mt-2 text-xs text-muted-foreground">Tu objetivo es {goal} min por semana (fuera de escala).</p>}
        <p className="mt-3 text-xs text-muted-foreground">Cuenta el tiempo en modo foco y el de idiomas. Lo estudiado fuera del modo foco no aparece aquí.</p>
      </>}
    </Card>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card eyebrow="Por materia" title="Lecciones completadas">
        <ul className="space-y-4">{courses.map(c=><li key={c.slug}>
          <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{c.title}</span><span className="tabular shrink-0 text-muted-foreground">{c.done}/{c.withContent}{c.mastered?` · ${c.mastered} dominadas`:""}</span></div>
          <Progress value={c.done} max={c.withContent||1} label={c.title}/></li>)}</ul>
      </Card>
      <Card eyebrow="Por habilidad" title="Dominio (últimos 10 intentos)">
        {!skills.length?<p className="text-sm text-muted-foreground">Sin intentos todavía. Haz un diagnóstico en Repasar › Práctica libre.</p>:
        <ul className="max-h-80 space-y-2 overflow-y-auto pr-1 text-sm">{skills.slice(0,30).map(k=><li key={k.skill} className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate">{k.skill.replace(/_/g," ")} <span className="text-xs text-muted-foreground">· {courseTitle(k.course)}</span></span>
          <span className={cn("tabular shrink-0",k.pct>=80?"text-[color:var(--status-good)]":k.pct>=60?"text-[color:var(--status-warning)]":"text-[color:var(--status-critical)]")}>{k.pct} %</span></li>)}</ul>}
      </Card>
    </div>

    <Card eyebrow="Simulacros" title={mocks.length?`${mocks.length} corregidos`:"Aún sin simulacros"}>
      {!mocks.length?<p className="text-sm text-muted-foreground">Haz uno en Exámenes para tener tu primera nota.</p>:
      <ul className="space-y-2 text-sm">{mocks.slice(-8).reverse().map(m=><li key={m.id} className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate">{courseTitle(m.course)} <span className="text-xs text-muted-foreground">· {m.submitted_at?dayShort(m.submitted_at):""}</span></span>
        <span className="tabular shrink-0 font-semibold">{(m.total_score??m.auto_score)?.toLocaleString("es-ES",{maximumFractionDigits:2})}{m.total_score===null?" (sin abiertas)":""}</span></li>)}</ul>}
    </Card>
  </div>;
}
