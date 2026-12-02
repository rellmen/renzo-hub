import {useState} from "react";
import {Check,ChevronDown,LockKeyhole} from "lucide-react";
import {officialSelfLearnAwardsEnabled} from "@/lib/nocturne-environment.mjs";
import {useSelfLearnCapabilities} from "@/lib/use-selflearn-capabilities";
import {SelfLearnVocabularyReview} from "@/components/rise/SelfLearnVocabularyReview";
import {SelfLearnCheckpointPractice} from "@/components/rise/SelfLearnCheckpointPractice";
import {SelfLearnTutor} from "@/components/rise/SelfLearnTutor";
import {COURSES,completedUnitIds,levelProgress,nextUnit} from "@/lib/legacy-selflearn/engine.js";
import {useLearning,useSession} from "~/hooks/data";
import {Card,Loading,Notice,Progress,Tabs,useTab} from "~/components/ui";

const MODES=[{id:"practicar",label:"Practicar"},{id:"tutor",label:"Tutor"},{id:"ruta",label:"Ruta y progreso"}] as const;
type Mode=(typeof MODES)[number]["id"];

/** Neerlandés B2 o Inglés C1 (SelfLearn de Rise, mismos datos). Practicar primero. */
export function Idioma({course}:{course:"nl"|"en"}){
  const {client,uid}=useSession();
  const snap=useLearning();
  const [mode,setMode]=useTab<Mode>(MODES.map(m=>m.id),"practicar");
  const [showAll,setShowAll]=useState(false);
  const backendReady=useSelfLearnCapabilities(client,uid);
  const awards=officialSelfLearnAwardsEnabled(import.meta.env["VITE_ENABLE_SELFLEARN_AWARDS"]==="true",{
    hostname:typeof window==="undefined"?"":window.location.hostname,releaseTarget:import.meta.env["VITE_NOCTURNE_RELEASE_TARGET"]||"",backendReady});
  const data=snap.data;
  if(snap.isLoading)return <Loading text="Cargando tu historial de idiomas…"/>;
  if(snap.error||!data)return <Notice tone="error">No se pudo recuperar tu progreso de idiomas.</Notice>;
  const selected=COURSES[course];
  const units=selected.units;
  const done=completedUnitIds(data.entries,course);
  const levels=levelProgress(course,data.entries);
  const next=nextUnit(course,data.entries,data.learningSettings);
  return <div className="space-y-4">
    <Tabs tabs={MODES} value={mode} onChange={setMode} label="Apartados del idioma"/>
    {mode==="practicar"&&<>
      <SelfLearnVocabularyReview key={uid+course} client={client} uid={uid} course={course} cards={data.vocabulary} legacyActive={!!data.learningRuns[course]}/>
      <SelfLearnCheckpointPractice key={uid+course+"p"} client={client} uid={uid} course={course} nextUnitId={next?.id||null} legacyRun={data.learningRuns[course]}/>
    </>}
    {mode==="tutor"&&<SelfLearnTutor key={uid+"-"+course} course={course}/>}
    {mode==="ruta"&&<div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Card eyebrow={`${selected.name} · objetivo ${data.goals[course]}`} title="Ruta del curso">
        <p className="mb-4 text-sm text-muted-foreground">{selected.tagline}</p>
        {next&&<div className="mb-4 rounded-2xl border border-learn/40 bg-learn/[0.08] p-4">
          <p className="eyebrow text-learn">Siguiente unidad</p>
          <p className="mt-1 font-display text-xl">{next.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{next.level} · {next.topic}</p>
          <p className="mt-2 text-xs text-muted-foreground">{awards?"Guarda checkpoints y solicita la acreditación al completar la lección.":"Practica ejercicios reales y guarda checkpoints en Practicar."}</p>
        </div>}
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{units.slice(0,showAll?units.length:10).map(u=>{const ok=done.has(u.id);
          return <li key={u.id} className="min-w-0 rounded-2xl border border-hairline bg-foreground/[0.025] p-3">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[.12em] text-learn">{u.level} · {u.topic}</span>
              {ok?<span className="grid h-6 w-6 place-items-center rounded-full bg-learn text-white"><Check className="h-3.5 w-3.5"/></span>:<LockKeyhole className="h-4 w-4 text-muted-foreground" aria-label="Pendiente"/>}</div>
            <p className="mt-2 text-sm font-semibold leading-snug">{u.title}</p>
            <p className="mt-1 text-xs text-muted-foreground">{u.goal}</p>
          </li>;})}</ul>
        {units.length>10&&<button type="button" className="btn-ghost mt-4" onClick={()=>setShowAll(x=>!x)}>
          {showAll?"Mostrar menos":"Ver todas"} ({units.length})<ChevronDown className={"h-4 w-4 transition-transform "+(showAll?"rotate-180":"")}/></button>}
      </Card>
      <Card eyebrow="Progreso registrado" title={`${done.size} de ${units.length} unidades`}>
        <Progress value={done.size} max={units.length||1} label="Unidades completadas"/>
        <p className="mt-2 text-xs text-muted-foreground">{data.reviewDue[course]} tarjetas de vocabulario por repasar. El porcentaje cuenta unidades, no certifica un nivel MCER.</p>
        <div className="mt-4 space-y-3">{levels.map(l=><div key={l.id}>
          <div className="mb-1 flex justify-between text-xs"><span>{l.label||l.name||l.id}</span><span className="text-muted-foreground">{l.done}/{l.total}</span></div>
          <Progress value={l.done} max={l.total||1} label={String(l.label||l.id)}/></div>)}</div>
      </Card>
    </div>}
  </div>;
}
