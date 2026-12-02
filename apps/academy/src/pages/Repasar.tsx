import {useMemo} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {ChevronRight,Languages,Repeat} from "lucide-react";
import {CATALOG,lessonMeta} from "@/lib/academy/content";
import {skillMastery,todayPlan} from "@/lib/academy/engine.mjs";
import {reviewQueue} from "@/lib/academy-today.mjs";
import {courseTitle} from "@/lib/academy/content";
import {AcademyPractice} from "@/components/rise/academy/AcademyPractice";
import {SelfLearnVocabularyReview} from "@/components/rise/SelfLearnVocabularyReview";
import {useQueryClient} from "@tanstack/react-query";
import {useAcademy,useLearning,useSession} from "~/hooks/data";
import {linkFor} from "~/lib/study";
import {cn} from "~/lib/format";
import {Card,Empty,Loading,Notice,Tabs,useTab} from "~/components/ui";

const lessonInfo=(id:string)=>{const m=lessonMeta(id);return m?{title:m.title,course_title:m.course_title}:null;};
const VIEWS=[{id:"hoy",label:"Para hoy"},{id:"vocab",label:"Vocabulario"},{id:"practica",label:"Práctica libre"}] as const;
type View=(typeof VIEWS)[number]["id"];

/** Repasar: lo que se está olvidando primero (repasos espaciados de +25 y vocabulario), y práctica libre por habilidad. */
export function Repasar(){
  const [params,setParams]=useSearchParams();
  const idioma=params.get("idioma")==="en"?"en":params.get("idioma")==="nl"?"nl":null;
  const [view,setView]=useTab<View>(VIEWS.map(v=>v.id),idioma?"vocab":"hoy");
  const {client,uid}=useSession();
  const qc=useQueryClient();
  const uoc=useAcademy(),learning=useLearning();
  const data=uoc.data;
  const plan=useMemo(()=>data?todayPlan(CATALOG,{progressRows:data.progress,reviews:data.reviews,attempts:data.attempts,prefs:data.prefs}):null,[data]);
  const queue=reviewQueue({learning:learning.data??null,uocDue:plan?plan.due:null,lessonInfo});
  const weak=useMemo(()=>[...skillMastery(data?.attempts).values()].filter(s=>s.n>=3&&s.pct<70).sort((a,b)=>a.pct-b.pct).slice(0,5),[data]);
  const course:"nl"|"en"=idioma||(learning.data&&learning.data.reviewDue.en>learning.data.reviewDue.nl?"en":"nl");
  const setCourse=(c:"nl"|"en")=>{const p=new URLSearchParams(params);p.set("idioma",c);p.set("t","vocab");setParams(p,{replace:true});};
  const elective=data?.prefs?.elective||"economia";

  return <div className="space-y-5">
    <div>
      <p className="eyebrow">Repasar</p>
      <h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">Lo que se te está olvidando</h1>
    </div>
    <Tabs tabs={VIEWS.map(v=>v.id==="hoy"&&queue.items.length?{...v,badge:queue.items.reduce((a,i)=>a+i.count,0)}:v)} value={view} onChange={setView} label="Tipo de repaso"/>

    {view==="hoy"&&<>
      {(uoc.isLoading||learning.isLoading)&&<Loading/>}
      {(uoc.error||learning.error)&&<Notice tone="warn">Una de las fuentes no respondió: la lista puede estar incompleta.</Notice>}
      {!uoc.isLoading&&!learning.isLoading&&!queue.items.length&&<Empty icon={<Repeat className="h-5 w-5"/>} title="Al día" text="No hay repasos vencidos. Aprovecha para practicar tu habilidad más floja."/>}
      {queue.items.length>0&&<ul className="space-y-2">{queue.items.map(i=><li key={i.id}>
        <Link to={i.source==="uoc"?linkFor(i.to,i.search):`/repasar?idioma=${i.source}&t=vocab`}
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-hairline bg-foreground/[0.025] p-3 hover:border-learn/40">
          {i.source==="uoc"?<Repeat className="h-5 w-5 shrink-0 text-learn"/>:<Languages className="h-5 w-5 shrink-0 text-learn"/>}
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{i.label}</span><span className="block truncate text-xs text-muted-foreground">{i.detail} · ≈{i.minutes} min</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/></Link></li>)}</ul>}
      {weak.length>0&&<Card eyebrow="Habilidades más flojas" title="Para reforzar">
        <ul className="space-y-2 text-sm">{weak.map(s=><li key={s.skill} className="flex items-center justify-between gap-3">
          <span className="min-w-0 truncate">{s.skill.replace(/_/g," ")} <span className="text-xs text-muted-foreground">· {courseTitle(s.course)}</span></span>
          <span className={cn("tabular shrink-0",s.pct<50?"text-[color:var(--status-critical)]":"text-[color:var(--status-warning)]")}>{s.pct} % <span className="text-xs text-muted-foreground">({s.correct}/{s.n})</span></span>
        </li>)}</ul>
        <button type="button" className="btn-ghost mt-3" onClick={()=>setView("practica")}>Practicar ahora</button>
      </Card>}
    </>}

    {view==="vocab"&&<>
      <div role="radiogroup" aria-label="Idioma" className="inline-flex rounded-full border border-hairline bg-white/[0.03] p-0.5">
        {(["nl","en"] as const).map(c=><button key={c} type="button" role="radio" aria-checked={course===c} onClick={()=>setCourse(c)}
          className={cn("min-h-10 rounded-full px-4 text-sm font-semibold",course===c?"bg-learn/20 text-foreground":"text-muted-foreground")}>
          {c==="nl"?"Neerlandés":"Inglés"}{learning.data?` · ${learning.data.reviewDue[c]}`:""}</button>)}
      </div>
      {learning.isLoading?<Loading/>:learning.data?
        <SelfLearnVocabularyReview key={uid+course} client={client} uid={uid} course={course} cards={learning.data.vocabulary} legacyActive={!!learning.data.learningRuns[course]}/>:
        <Notice tone="error">No se pudo cargar tu vocabulario.</Notice>}
    </>}

    {view==="practica"&&<AcademyPractice client={data?client:null} elective={elective} onChanged={()=>void qc.invalidateQueries({queryKey:["academy-state",uid]})}/>}
  </div>;
}
