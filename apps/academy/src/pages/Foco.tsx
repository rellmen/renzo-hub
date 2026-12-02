import {useCallback,useEffect,useRef,useState} from "react";
import {Link,useNavigate,useParams} from "react-router-dom";
import {useQueryClient} from "@tanstack/react-query";
import {Pause,Play,X} from "lucide-react";
import {lessonMeta} from "@/lib/academy/content";
import {AcademyLessonReader} from "@/components/rise/academy/AcademyLessonReader";
import {useAcademy,useSession} from "~/hooks/data";
import {newSessionId,saveSession} from "~/lib/sessions";
import {clock} from "~/lib/study";
import {cn} from "~/lib/format";
import {Notice} from "~/components/ui";

/**
 * Modo foco: la lección a pantalla completa, sin barra de navegación, con temporizador de sesión.
 * El tiempo solo corre con la pantalla visible y se guarda como sesión real (cada minuto y al salir).
 */
export function Foco(){
  const {id=""}=useParams();
  const nav=useNavigate();
  const qc=useQueryClient();
  const {client,uid}=useSession();
  const state=useAcademy();
  const meta=lessonMeta(id);
  const target=(state.data?.prefs?.session_minutes||25)*60;

  const [seconds,setSeconds]=useState(0);
  const [paused,setPaused]=useState(false);
  const [saveError,setSaveError]=useState(false);
  const session=useRef<{id:string;started:string}|null>(null);
  const lastSaved=useRef(0);

  const persist=useCallback(async(sec:number)=>{
    if(!client||!uid||!meta||sec<60)return;
    if(!session.current)session.current={id:newSessionId(),started:new Date(Date.now()-sec*1000).toISOString()};
    const minutes=Math.round(sec/60);
    if(minutes===lastSaved.current)return;
    try{
      await saveSession(client,uid,{id:session.current.id,lesson_id:id,course:meta.course,started_at:session.current.started,
        ended_at:new Date().toISOString(),minutes,title:meta.title});
      lastSaved.current=minutes;setSaveError(false);
    }catch{setSaveError(true);}
  },[client,uid,meta,id]);

  // Reloj: solo avanza con la pestaña visible y sin pausa.
  useEffect(()=>{
    const t=window.setInterval(()=>{if(!paused&&document.visibilityState==="visible")setSeconds(s=>s+1);},1000);
    return()=>window.clearInterval(t);
  },[paused]);
  // Guardado cada minuto completo.
  useEffect(()=>{if(seconds>0&&seconds%60===0)void persist(seconds);},[seconds,persist]);
  // Pantalla encendida mientras estudias (si el navegador lo permite).
  useEffect(()=>{
    let lock:{release:()=>Promise<void>}|null=null;
    const nav2=navigator as Navigator&{wakeLock?:{request:(t:"screen")=>Promise<{release:()=>Promise<void>}>}};
    const ask=()=>{if(document.visibilityState==="visible"&&nav2.wakeLock)nav2.wakeLock.request("screen").then(l=>{lock=l;}).catch(()=>{});};
    ask();document.addEventListener("visibilitychange",ask);
    return()=>{document.removeEventListener("visibilitychange",ask);void lock?.release().catch(()=>{});};
  },[]);

  const exit=useCallback(async()=>{
    await persist(seconds);
    void qc.invalidateQueries({queryKey:["study-sessions",uid]});
    if(window.history.length>1)nav(-1);else nav("/");
  },[persist,seconds,qc,uid,nav]);

  const refresh=useCallback(()=>{void qc.invalidateQueries({queryKey:["academy-state",uid]});},[qc,uid]);

  if(!meta)return <main className="grid min-h-dvh place-items-center p-6 text-center">
    <div className="space-y-3"><p className="font-display text-2xl">Esta lección no existe</p><Link to="/estudiar" className="btn-learn">Volver a Estudiar</Link></div>
  </main>;

  const pct=Math.min(100,Math.round(seconds/target*100));
  const done=seconds>=target;
  return <div className="min-h-dvh">
    <header className="sticky top-0 z-40 border-b border-hairline bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
        <button type="button" onClick={()=>void exit()} className="icon-btn h-10 w-10 shrink-0" aria-label="Salir del modo foco"><X className="h-5 w-5"/></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-learn">{meta.course_title} · modo foco</p>
          <p className="truncate text-sm font-semibold">{meta.title}</p>
        </div>
        <button type="button" onClick={()=>setPaused(p=>!p)} aria-label={paused?"Reanudar temporizador":"Pausar temporizador"}
          className={cn("inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold tabular",
            done?"border-[color:var(--status-good)]/60 text-[color:var(--status-good)]":"border-learn/50 text-foreground")}>
          {paused?<Play className="h-4 w-4"/>:<Pause className="h-4 w-4"/>}{clock(seconds)}
        </button>
      </div>
      <div className="h-0.5 w-full bg-white/[0.05]"><div className="h-full bg-learn transition-[width] duration-1000" style={{width:`${pct}%`}}/></div>
    </header>
    <main className="focus-read mx-auto max-w-3xl px-4 pt-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
      {done&&<Notice tone="ok" className="mb-4">Sesión de {Math.round(target/60)} min cumplida. Si terminas la sección, buen momento para parar.</Notice>}
      {saveError&&<Notice tone="warn" className="mb-4">No se pudo guardar el tiempo de esta sesión. Sigue estudiando: se reintenta al minuto siguiente.</Notice>}
      {state.isLoading?<p role="status" className="surface p-5">Cargando tu progreso…</p>:
        <AcademyLessonReader key={id} client={state.data?client:null} uid={uid} lessonId={id}
          progress={state.data?.progress.find(p=>p.lesson_id===id)} review={state.data?.reviews.find(r=>r.lesson_id===id)}
          editorial={state.data?.editorial||[]} onBack={()=>void exit()} onChanged={refresh}/>}
    </main>
  </div>;
}
