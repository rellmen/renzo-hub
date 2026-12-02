import {Link,useSearchParams} from "react-router-dom";
import {Check,ChevronRight,ExternalLink,Lock} from "lucide-react";
import {CATALOG} from "@/lib/academy/content";
import {progressMap} from "@/lib/academy/engine.mjs";
import {useAcademy} from "~/hooks/data";
import {routeCourses} from "~/lib/study";
import {cn} from "~/lib/format";
import {Badge,Card,Loading,Progress} from "~/components/ui";
import {Idioma} from "~/components/Idioma";

const LANGS=[{slug:"nl",title:"Neerlandés B2"},{slug:"en",title:"Inglés C1"}] as const;

/** Estudiar: elige materia y abre una lección en modo foco. */
export function Estudiar(){
  const [params,setParams]=useSearchParams();
  const state=useAcademy();
  const elective=state.data?.prefs?.elective||"economia";
  const route=routeCourses(elective);
  const courses=CATALOG.courses.filter(c=>route.includes(c.slug)).sort((a,b)=>route.indexOf(a.slug)-route.indexOf(b.slug));
  const extra=CATALOG.courses.filter(c=>!route.includes(c.slug));
  const raw=params.get("materia")||"matematicas";
  const materia=[...CATALOG.courses.map(c=>c.slug),"nl","en"].includes(raw)?raw:"matematicas";
  const pick=(m:string)=>{const p=new URLSearchParams();p.set("materia",m);setParams(p,{replace:true});};
  const progress=progressMap(state.data?.progress);
  const lessonCount=(slug:string)=>{const c=CATALOG.courses.find(x=>x.slug===slug);if(!c)return {done:0,total:0};
    let done=0,total=0;for(const m of c.modules)for(const l of m.lessons){if(!l.has_content)continue;total++;const p=progress.get(l.id);if(p&&p.status!=="in_progress")done++;}
    return {done,total};};

  return <div className="space-y-5">
    <div>
      <p className="eyebrow">Estudiar</p>
      <h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">¿Qué materia toca?</h1>
    </div>

    <div role="tablist" aria-label="Materia" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      {courses.map(c=><Tab key={c.slug} on={materia===c.slug} onClick={()=>pick(c.slug)}>{c.title}</Tab>)}
      <span className="mx-1 self-center text-muted-foreground/40" aria-hidden>|</span>
      {LANGS.map(l=><Tab key={l.slug} on={materia===l.slug} onClick={()=>pick(l.slug)}>{l.title}</Tab>)}
      {extra.map(c=><Tab key={c.slug} on={materia===c.slug} onClick={()=>pick(c.slug)} muted>{c.title}</Tab>)}
    </div>

    {(materia==="nl"||materia==="en")?<Idioma course={materia}/>:
      state.isLoading?<Loading/>:<CourseView slug={materia} progress={progress} count={lessonCount(materia)} inRoute={route.includes(materia)}/>}
  </div>;
}

function Tab({on,onClick,children,muted}:{on:boolean;onClick:()=>void;children:React.ReactNode;muted?:boolean}){
  return <button type="button" role="tab" aria-selected={on} onClick={onClick}
    className={cn("min-h-10 shrink-0 rounded-full border px-4 text-[13px] font-semibold transition-colors",
      on?"border-learn/60 bg-learn/15 text-foreground":muted?"border-dashed border-hairline text-muted-foreground/70":"border-hairline bg-white/[0.03] text-muted-foreground hover:text-foreground")}>{children}</button>;
}

function CourseView({slug,progress,count,inRoute}:{slug:string;progress:ReturnType<typeof progressMap>;count:{done:number;total:number};inRoute:boolean}){
  const course=CATALOG.courses.find(c=>c.slug===slug)!;
  // Siguiente lección del curso: la primera con texto que no está completada.
  const flat=course.modules.flatMap(m=>m.lessons.filter(l=>l.has_content));
  const next=flat.find(l=>{const p=progress.get(l.id);return !p||p.status==="in_progress";});
  return <div className="space-y-4">
    <Card eyebrow={inRoute?course.role_label:"Fuera de tu ruta (complementaria)"} title={course.title}
      action={<a className="inline-flex items-center gap-1 text-xs text-muted-foreground underline" href={course.official_syllabus_url} target="_blank" rel="noopener noreferrer">Temario oficial <ExternalLink className="h-3 w-3"/></a>}>
      <div className="flex items-center gap-3 text-sm"><span className="tabular font-semibold">{count.done}/{count.total}</span><span className="text-muted-foreground">lecciones completadas</span></div>
      <div className="mt-2"><Progress value={count.done} max={count.total||1} label={`Progreso de ${course.title}`}/></div>
      {next&&<Link to={`/leccion/${next.id}`} className="btn-learn mt-4 w-full sm:w-auto">{progress.get(next.id)?"Continuar":"Empezar"}: {next.title}<ChevronRight className="h-4 w-4"/></Link>}
    </Card>

    {course.modules.map(m=><section key={m.id}>
      <p className="eyebrow mb-2 px-1">{m.id} · {m.title}</p>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">{m.lessons.map(l=>{
        const p=progress.get(l.id);const open=l.has_content;
        const doneL=p&&p.status!=="in_progress";
        const inner=<>
          <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs",doneL?"border-learn bg-learn text-white":p?"border-learn/60 text-learn":"border-hairline text-muted-foreground")}>
            {doneL?<Check className="h-4 w-4"/>:open?"":<Lock className="h-3.5 w-3.5"/>}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold leading-snug">{l.title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>{l.estimated_minutes} min</span>
              {p?.status==="in_progress"&&<Badge tone="info">En curso</Badge>}
              {p?.status==="mastered"&&<Badge tone="good">Dominada</Badge>}
              {l.status!=="published"&&l.status!=="planned"&&<span className="opacity-70">· borrador</span>}
              {!open&&<span>· sin redactar</span>}
            </span>
          </span>
          {open&&<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground"/>}
        </>;
        return <li key={l.id} className="min-w-0">{open
          ?<Link to={`/leccion/${l.id}`} className="flex min-h-14 items-center gap-3 rounded-2xl border border-hairline bg-foreground/[0.025] p-3 hover:border-learn/40">{inner}</Link>
          :<div className="flex min-h-14 items-center gap-3 rounded-2xl border border-dashed border-hairline p-3 opacity-60">{inner}</div>}</li>;
      })}</ul>
    </section>)}
    <p className="px-1 text-xs text-muted-foreground">«Borrador»: lección redactada que aún no has revisado. Puedes estudiarla; al final de cada lección puedes marcarla como revisada.</p>
  </div>;
}
