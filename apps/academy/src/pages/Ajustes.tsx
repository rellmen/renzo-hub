import {useEffect,useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {ChevronRight,LogOut} from "lucide-react";
import {CATALOG,courseTitle} from "@/lib/academy/content";
import {DEFAULT_ELECTIVE,DEFAULT_WEEKLY_MINUTES,SESSION_OPTIONS,weeklyPlan,type Prefs} from "@/lib/academy/engine.mjs";
import {savePreferences} from "@/lib/academy/records.mjs";
import {useAcademy,useSession} from "~/hooks/data";
import {cn} from "~/lib/format";
import {Card,Notice} from "~/components/ui";

export function Ajustes(){
  const {client,uid,user,signOut}=useSession();
  const qc=useQueryClient();
  const state=useAcademy();
  const prefs=state.data?.prefs||null;
  const [draft,setDraft]=useState<Omit<Prefs,"revision">>({weekly_minutes:DEFAULT_WEEKLY_MINUTES,session_minutes:25,elective:DEFAULT_ELECTIVE,show_drafts:true});
  useEffect(()=>{if(prefs)setDraft({weekly_minutes:prefs.weekly_minutes,session_minutes:prefs.session_minutes,elective:prefs.elective,show_drafts:prefs.show_drafts});},[prefs]);
  const [msg,setMsg]=useState<{ok:boolean;text:string}|null>(null);
  const save=async()=>{
    if(!client||!state.data)return;
    try{await savePreferences(client,uid,prefs,draft);setMsg({ok:true,text:"Guardado."});void qc.invalidateQueries({queryKey:["academy-state",uid]});}
    catch(e){setMsg({ok:false,text:e instanceof Error?e.message:"No se pudo guardar."});}
  };
  const s=CATALOG.stats;
  return <div className="space-y-5">
    <div><p className="eyebrow">Ajustes</p><h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">Tu ritmo</h1></div>

    <Card eyebrow="Plan" title="Ritmo y sesiones">
      <label className="block"><span className="label">Minutos de estudio por semana</span>
        <input type="number" inputMode="numeric" min={30} max={4000} step={15} className="field" value={draft.weekly_minutes}
          onChange={e=>setDraft(d=>({...d,weekly_minutes:Number(e.target.value)||0}))}/></label>
      <fieldset className="mt-4"><legend className="label">Duración de una sesión (temporizador del modo foco)</legend>
        <div className="flex flex-wrap gap-2">{SESSION_OPTIONS.map(m=><button key={m} type="button" aria-pressed={draft.session_minutes===m} onClick={()=>setDraft(d=>({...d,session_minutes:m}))}
          className={cn("min-h-11 rounded-full border px-4 text-sm",draft.session_minutes===m?"border-learn bg-learn/15":"border-hairline")}>{m} min</button>)}</div></fieldset>
      <fieldset className="mt-4"><legend className="label">Segunda específica (opción E): Economía. Física queda como complementaria.</legend>
        <div className="flex flex-wrap gap-2">{(["economia","fisica"] as const).map(c=><button key={c} type="button" aria-pressed={draft.elective===c} onClick={()=>setDraft(d=>({...d,elective:c}))}
          className={cn("min-h-11 rounded-full border px-4 text-sm",draft.elective===c?"border-learn bg-learn/15":"border-hairline")}>{courseTitle(c)}{c==="fisica"?" (complementaria)":""}</button>)}</div></fieldset>
      <ul className="mt-4 space-y-1.5 text-sm">{weeklyPlan(draft.weekly_minutes,draft.elective).map(w=><li key={w.id} className="flex justify-between gap-2"><span>{w.label}</span><span className="tabular text-muted-foreground">{w.minutes} min</span></li>)}</ul>
      <button type="button" className="btn-learn mt-5" disabled={!state.data} onClick={()=>void save()}>Guardar</button>
      {msg&&<Notice tone={msg.ok?"ok":"error"} className="mt-3">{msg.text}</Notice>}
    </Card>

    <details className="surface rim group p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span><span className="eyebrow block">Contenido</span><span className="text-[15px] font-semibold">{s.lessons_total} lecciones · ninguna revisada todavía</span></span>
        <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-90"/>
      </summary>
      <div className="mt-4 space-y-3 text-sm">
        <p className="text-muted-foreground">Las lecciones están redactadas y comprobadas automáticamente, pero ninguna la ha revisado una persona. Se pueden estudiar ya; al final de cada lección puedes marcarla como revisada o pedir cambios.</p>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[color:var(--learn)]" checked={draft.show_drafts}
          onChange={e=>setDraft(d=>({...d,show_drafts:e.target.checked}))}/> Incluir lecciones en borrador en el plan (recomendado)</label>
        {prefs&&draft.show_drafts!==prefs.show_drafts&&<button type="button" className="btn-ghost" onClick={()=>void save()}>Guardar</button>}
        <p className="text-xs text-muted-foreground">{s.questions_total} preguntas · {s.exit_questions} de salida con corrección en servidor.</p>
      </div>
    </details>

    <Card eyebrow="Cuenta" title={user?.email||"Sesión"}>
      <p className="text-sm text-muted-foreground">Misma cuenta y mismos datos que Rise. Tu progreso se ve igual en las dos apps.</p>
      <button type="button" className="btn-ghost mt-3" onClick={()=>void signOut()}><LogOut className="h-4 w-4"/> Cerrar sesión</button>
    </Card>
  </div>;
}
