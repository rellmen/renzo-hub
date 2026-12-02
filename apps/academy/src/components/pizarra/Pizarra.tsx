import {useCallback,useEffect,useRef,useState} from "react";
import {Calculator,Check,CloudOff,FunctionSquare,Loader2,PenLine,Type,X} from "lucide-react";
import {MODE_LABEL,emptyPizarra,loadPizarra,modesFor,paperFor,savePizarra,type Mode,type PizarraData} from "~/lib/pizarra";
import {useSession} from "~/hooks/data";
import {cn} from "~/lib/format";
import {Dibujo} from "./Dibujo";
import {Formulas} from "./Formulas";
import {Calculadora} from "./Calculadora";
import {Texto} from "./Texto";

const ICON:Record<Mode,typeof PenLine>={mano:PenLine,formulas:FunctionSquare,texto:Type,calc:Calculator};
type Status="loading"|"idle"|"saving"|"saved"|"error"|"offline";

/**
 * Pizarra de la lección, adaptada a la materia: Matemáticas (a mano + fórmulas), Economía (a mano + calculadora),
 * lenguas y comentario (texto + a mano). Se guarda sola por lección, en el móvil y en el ordenador.
 */
export function Pizarra({lesson,onClose}:{lesson:{id:string;course:string;title:string};onClose:()=>void}){
  const {client,uid}=useSession();
  const modes=modesFor(lesson.course);
  const [mode,setMode]=useState<Mode>(modes[0]!);
  const [data,setData]=useState<PizarraData>(emptyPizarra);
  const [status,setStatus]=useState<Status>("loading");
  const dirty=useRef(false);const timer=useRef<number|null>(null);const latest=useRef(data);latest.current=data;

  useEffect(()=>{
    let alive=true;
    if(!client||!uid){setStatus("offline");return;}
    loadPizarra(client,uid,lesson.id).then(d=>{if(alive){setData(d);setStatus("idle");}}).catch(()=>{if(alive)setStatus("error");});
    return()=>{alive=false;};
  },[client,uid,lesson.id]);

  const flush=useCallback(async()=>{
    if(timer.current){window.clearTimeout(timer.current);timer.current=null;}
    if(!dirty.current||!client||!uid)return;
    dirty.current=false;setStatus("saving");
    try{await savePizarra(client,uid,lesson,latest.current);setStatus(s=>dirty.current?s:"saved");}
    catch{dirty.current=true;setStatus("error");}
  },[client,uid,lesson]);

  const change=(d:PizarraData)=>{
    setData(d);dirty.current=true;
    if(status==="loading")return; // no pisar lo guardado antes de cargarlo
    if(timer.current)window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>void flush(),1200);
  };
  // Guardar al cerrar el panel, al salir de la lección o al ocultar la app.
  useEffect(()=>{
    const hide=()=>{if(document.visibilityState==="hidden")void flush();};
    document.addEventListener("visibilitychange",hide);
    return()=>{document.removeEventListener("visibilitychange",hide);void flush();};
  },[flush]);

  const close=()=>{void flush();onClose();};
  const badge=status==="loading"?<><Loader2 className="h-3.5 w-3.5 animate-spin"/>Cargando</>:
    status==="saving"?<><Loader2 className="h-3.5 w-3.5 animate-spin"/>Guardando</>:
    status==="saved"?<><Check className="h-3.5 w-3.5"/>Guardado</>:
    status==="error"?<button type="button" onClick={()=>{dirty.current=true;void flush();}} className="inline-flex items-center gap-1 text-[color:var(--status-warning)] underline"><CloudOff className="h-3.5 w-3.5"/>Sin guardar · reintentar</button>:
    status==="offline"?<><CloudOff className="h-3.5 w-3.5"/>Sin sesión: no se guarda</>:null;

  return <section aria-label="Pizarra" className="flex h-full min-h-0 flex-1 flex-col gap-2">
    <div className="flex items-center gap-2">
      <div role="tablist" aria-label="Tipo de pizarra" className="flex min-w-0 flex-1 gap-1 rounded-full border border-hairline bg-white/[0.03] p-0.5">
        {modes.map(m=>{const I=ICON[m];return <button key={m} type="button" role="tab" aria-selected={mode===m} onClick={()=>setMode(m)}
          className={cn("inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold",mode===m?"bg-learn/20 text-foreground":"text-muted-foreground")}>
          <I className="h-4 w-4"/>{MODE_LABEL[m]}</button>;})}
      </div>
      <button type="button" onClick={close} aria-label="Cerrar pizarra" className="icon-btn h-10 w-10 shrink-0"><X className="h-4 w-4"/></button>
    </div>
    {badge&&<p className="flex items-center gap-1 text-[11px] text-muted-foreground" role="status">{badge}</p>}
    <div className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-0.5",status==="loading"&&"pointer-events-none opacity-50")} aria-busy={status==="loading"}>
      {mode==="mano"&&<Dibujo data={data} onChange={change} paper={paperFor(lesson.course)}/>}
      {mode==="formulas"&&<Formulas data={data} onChange={change}/>}
      {mode==="calc"&&<Calculadora data={data} onChange={change}/>}
      {mode==="texto"&&<Texto data={data} onChange={change} course={lesson.course}/>}
    </div>
  </section>;
}
