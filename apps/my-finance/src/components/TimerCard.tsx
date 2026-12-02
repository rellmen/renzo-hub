// Temporizador de horas ZZP: Empezar → Terminar. El inicio se guarda en tu cuenta, así sigue
// contando aunque cierres la app, bloquees el móvil o cambies de dispositivo.
import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {Play,Square,Timer as TimerIcon,X} from "lucide-react";
import {useSession,useZzp} from "~/hooks/data";
import {Notice,Sheet} from "~/components/ui";
import {clock,entryFromTimer,fromLocal,HOURS_KINDS,hoursBetween,localDate,localTime,type HoursKind,type Timer} from "~/lib/zzp";
import {deleteZzp,startTimer,stopTimer,type Row} from "~/lib/zzp-records";
import {cn} from "~/lib/format";
import {useOnline} from "~/lib/offline";

function useNow(active:boolean){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{if(!active)return;setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[active]);
  return now;
}

/** Pastilla para la cabecera: solo aparece con el temporizador en marcha. */
export function TimerPill(){
  const zzp=useZzp();const timer=zzp.data?.timer;const now=useNow(!!timer);
  if(!timer)return null;
  return <Link to="/zzp?t=horas" aria-label="Temporizador en marcha" className="inline-flex h-10 items-center gap-2 rounded-full border border-[color:var(--series-3)]/50 bg-[color:var(--series-3)]/12 px-3 text-xs font-semibold text-[color:var(--series-3)]">
    <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--series-3)] opacity-60"/><span className="relative inline-flex h-2 w-2 rounded-full bg-[color:var(--series-3)]"/></span>
    <span className="tabular">{clock(now-Date.parse(timer.payload.started_at))}</span>
  </Link>;
}

export function TimerCard({compact=false}:{compact?:boolean}){
  const {client,uid}=useSession();const qc=useQueryClient();
  const zzp=useZzp();const timer=zzp.data?.timer||null;
  const now=useNow(!!timer);
  const online=useOnline();
  const [kind,setKind]=useState<HoursKind>("facturable");
  const [note,setNote]=useState("");
  const [stopping,setStopping]=useState(false);
  const [err,setErr]=useState("");
  const refresh=()=>qc.invalidateQueries({queryKey:["zzp",uid]});
  const start=useMutation({mutationFn:()=>startTimer(client!,uid,{started_at:new Date().toISOString(),kind,note:note.trim()}),
    onSuccess:()=>{setErr("");setNote("");return refresh();},onError:e=>setErr(e instanceof Error?e.message:"No se pudo empezar.")});
  const discard=useMutation({mutationFn:(t:Row<Timer>)=>deleteZzp(client!,uid,t as Row<unknown>),onSuccess:refresh,onError:e=>setErr(e instanceof Error?e.message:"No se pudo descartar.")});
  if(zzp.isLoading)return null;
  return <section className={cn("surface rim relative overflow-hidden",compact?"p-4":"p-5 sm:p-6")} aria-label="Temporizador de horas">
    {timer&&<div aria-hidden className="pointer-events-none absolute -top-20 -right-10 h-48 w-48 rounded-full opacity-30 blur-3xl" style={{background:"radial-gradient(circle, var(--series-3), transparent 70%)"}}/>}
    <div className="relative">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-1.5"><TimerIcon className="h-3.5 w-3.5"/>{compact?"Horas ZZP":"Temporizador"}</p>
        {timer&&<span className="text-xs text-muted-foreground">Desde las {localTime(timer.payload.started_at)}{localDate(timer.payload.started_at)!==localDate(new Date(now).toISOString())?` del ${localDate(timer.payload.started_at)}`:""}</span>}
      </div>
      {timer?<>
        <p className={cn("tabular mt-2 leading-none font-semibold tracking-tight text-foreground",compact?"text-4xl":"text-5xl sm:text-6xl")} aria-live="off">{clock(now-Date.parse(timer.payload.started_at))}</p>
        <p className="mt-2 truncate text-sm text-muted-foreground">{HOURS_KINDS[timer.payload.kind]}{timer.payload.note?` · ${timer.payload.note}`:""}</p>
        {now-Date.parse(timer.payload.started_at)>10*3600e3&&<Notice tone="warn" className="mt-3">Lleva más de 10 horas en marcha. ¿Se te olvidó pararlo? Al terminar puedes corregir la hora de fin.</Notice>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn-gold flex-1 sm:flex-none" disabled={!online} onClick={()=>{setErr("");setStopping(true);}}><Square className="h-4 w-4"/>Terminar</button>
          <button type="button" className="btn-ghost" disabled={discard.isPending} onClick={()=>{if(confirm("¿Descartar este tiempo sin guardarlo?"))discard.mutate(timer);}}><X className="h-4 w-4"/>Descartar</button>
        </div>
      </>:<>
        {compact?<div className="mt-2.5 flex gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">Tipo de trabajo</span>
            <select className="field min-h-11" value={kind} onChange={e=>setKind(e.target.value as HoursKind)}>
              {(Object.entries(HOURS_KINDS) as [HoursKind,string][]).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select></label>
          <button type="button" className="btn-gold shrink-0" disabled={start.isPending||!online} onClick={()=>start.mutate()}><Play className="h-4 w-4"/>Empezar</button>
        </div>:<>
        <p className="mt-1 text-sm text-muted-foreground">Pulsa al empezar y al acabar: las horas se guardan solas.</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de trabajo">
          {(Object.entries(HOURS_KINDS) as [HoursKind,string][]).map(([k,v])=><button key={k} type="button" role="radio" aria-checked={kind===k} onClick={()=>setKind(k)}
            className={cn("min-h-9 rounded-full border px-3 text-xs font-semibold",kind===k?"border-[color:var(--series-3)]/60 bg-[color:var(--series-3)]/15 text-[color:var(--series-3)]":"border-hairline text-muted-foreground")}>{v}</button>)}
        </div>
        <div className="mt-3 flex gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">Nota</span><input className="field" placeholder="Nota (opcional): ruta Isero, web…" value={note} onChange={e=>setNote(e.target.value)} maxLength={120}/></label>
          <button type="button" className="btn-gold shrink-0" disabled={start.isPending||!online} onClick={()=>start.mutate()}><Play className="h-4 w-4"/>Empezar</button>
        </div></>}
      </>}
      {err&&<Notice tone="error" className="mt-3">{err}</Notice>}
    </div>
    {timer&&<StopSheet open={stopping} timer={timer} onClose={()=>setStopping(false)} onDone={()=>setStopping(false)}/>}
  </section>;
}

function StopSheet({open,timer,onClose,onDone}:{open:boolean;timer:Row<Timer>;onClose:()=>void;onDone:()=>void}){
  const {client,uid}=useSession();const qc=useQueryClient();
  const nowIso=()=>new Date().toISOString();
  const [startDate,setStartDate]=useState(localDate(timer.payload.started_at));
  const [startTime,setStartTime]=useState(localTime(timer.payload.started_at));
  const [endDate,setEndDate]=useState(localDate(nowIso()));
  const [endTime,setEndTime]=useState(localTime(nowIso()));
  const [kind,setKind]=useState<HoursKind>(timer.payload.kind);
  const [note,setNote]=useState(timer.payload.note||"");
  const [err,setErr]=useState("");
  useEffect(()=>{if(open){const n=nowIso();setEndDate(localDate(n));setEndTime(localTime(n));setErr("");}},[open]);
  // Si no se toca la hora de inicio, se usa el instante exacto (con segundos) del temporizador.
  const startIso=startDate===localDate(timer.payload.started_at)&&startTime===localTime(timer.payload.started_at)?timer.payload.started_at:fromLocal(startDate,startTime);
  const endIso=fromLocal(endDate,endTime);
  const hours=hoursBetween(startIso,endIso);
  const save=useMutation({mutationFn:async()=>{
    const {entry,error}=entryFromTimer({...timer.payload,kind,note:note.trim()},startIso,endIso);
    if(error||!entry)throw Error(error||"Revisa las horas.");
    await stopTimer(client!,uid,timer,entry);return entry.hours;
  },onSuccess:async()=>{await qc.invalidateQueries({queryKey:["zzp",uid]});onDone();},onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  return <Sheet open={open} onClose={onClose} title="Terminar y guardar">
    <div className="space-y-4">
      <div className="rounded-xl border border-[color:var(--series-3)]/40 bg-[color:var(--series-3)]/[0.07] p-4 text-center">
        <p className="text-xs text-muted-foreground">Se guardarán</p>
        <p className="tabular text-4xl font-semibold">{hours.toLocaleString("es-ES",{maximumFractionDigits:2})} h</p>
        <p className="text-xs text-muted-foreground">{Math.floor(hours)} h {Math.round((hours%1)*60)} min</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label">Inicio · día</span><input type="date" className="field" value={startDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label><span className="label">Inicio · hora</span><input type="time" className="field" value={startTime} onChange={e=>setStartTime(e.target.value)}/></label>
        <label><span className="label">Fin · día</span><input type="date" className="field" value={endDate} onChange={e=>setEndDate(e.target.value)}/></label>
        <label><span className="label">Fin · hora</span><input type="time" className="field" value={endTime} onChange={e=>setEndTime(e.target.value)}/></label>
      </div>
      <label className="block"><span className="label">Tipo</span><select className="field" value={kind} onChange={e=>setKind(e.target.value as HoursKind)}>
        {Object.entries(HOURS_KINDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label className="block"><span className="label">Nota</span><input className="field" value={note} onChange={e=>setNote(e.target.value)} maxLength={120}/></label>
      <p className="text-xs text-muted-foreground">¿Se te olvidó pararlo a tiempo? Corrige la hora de fin antes de guardar.</p>
      {err&&<Notice tone="error">{err}</Notice>}
      <button type="button" className="btn-gold w-full" disabled={save.isPending} onClick={()=>{setErr("");save.mutate();}}>{save.isPending?"Guardando…":"Guardar horas"}</button>
    </div>
  </Sheet>;
}
