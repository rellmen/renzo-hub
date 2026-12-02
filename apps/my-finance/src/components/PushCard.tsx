import {useEffect,useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {Bell,BellOff,Send} from "lucide-react";
import {useSession,useZzp} from "~/hooks/data";
import {Card,Notice} from "~/components/ui";
import {DEFAULT_SETTINGS} from "~/lib/zzp";
import {saveSettings} from "~/lib/zzp-records";
import {disablePush,enablePush,pushSupport,sendTest,thisDeviceEnabled} from "~/lib/push";
import {cn} from "~/lib/format";

const TYPES=[
  {id:"btw",label:"Plazo del BTW",hint:"A 14, 7, 3, 1 y 0 días del último día para declarar."},
  {id:"payday",label:"Miércoles de nómina",hint:"Recordatorio para subir la nómina de SD Worx."},
  {id:"timer",label:"Temporizador olvidado",hint:"Si lleva más de 10 horas en marcha."},
  {id:"invoices",label:"Facturas vencidas",hint:"Cuando una factura enviada pasa su vencimiento sin cobrar."},
] as const;
type Key=(typeof TYPES)[number]["id"];

export function PushCard(){
  const {client,uid}=useSession();const zzp=useZzp();const qc=useQueryClient();
  const [on,setOn]=useState<boolean|null>(null);
  const [msg,setMsg]=useState("");const [err,setErr]=useState("");
  const support=pushSupport();
  useEffect(()=>{if(client)void thisDeviceEnabled(client).then(setOn).catch(()=>setOn(false));},[client]);
  const run=(fn:()=>Promise<unknown>,ok:string)=>{setMsg("");setErr("");fn().then(()=>setMsg(ok)).catch(e=>setErr(e instanceof Error?e.message:"No se pudo."));};
  const prefs={btw:true,payday:true,timer:true,invoices:true,...(zzp.data?.settings?.payload.notify||{})};
  const savePref=useMutation({mutationFn:(k:Key)=>saveSettings(client!,uid,{...(zzp.data?.settings?.payload||DEFAULT_SETTINGS),notify:{...prefs,[k]:!prefs[k]}},zzp.data?.settings||null),
    onSuccess:()=>qc.invalidateQueries({queryKey:["zzp",uid]}),onError:e=>setErr(e instanceof Error?e.message:"No se pudo guardar.")});
  return <Card eyebrow="Avisos al móvil" title={on?"Activados en este dispositivo":"Recordatorios de My Finance"}>
    {!support.supported?<Notice tone="warn">Este navegador no admite avisos.</Notice>
    :support.needsInstall?<Notice tone="info">En iPhone los avisos solo funcionan con la app instalada: Safari › Compartir › «Añadir a pantalla de inicio» y ábrela desde el icono.</Notice>
    :<div className="flex flex-wrap gap-2">
      {on?<>
        <button type="button" className="btn-ghost" onClick={()=>run(()=>sendTest(client!),"Aviso de prueba enviado.")}><Send className="h-4 w-4"/>Probar</button>
        <button type="button" className="btn-ghost" onClick={()=>run(async()=>{await disablePush(client!);setOn(false);},"Avisos desactivados en este dispositivo.")}><BellOff className="h-4 w-4"/>Desactivar</button>
      </>:<button type="button" className="btn-gold" disabled={on===null} onClick={()=>run(async()=>{await enablePush(client!);setOn(true);},"Avisos activados. Pulsa «Probar» para comprobarlo.")}><Bell className="h-4 w-4"/>Activar avisos</button>}
    </div>}
    <ul className="mt-4 space-y-2">{TYPES.map(t=><li key={t.id}>
      <button type="button" role="switch" aria-checked={prefs[t.id]} disabled={savePref.isPending||!zzp.data} onClick={()=>savePref.mutate(t.id)}
        className="flex w-full items-center gap-3 rounded-xl border border-hairline p-3 text-left">
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{t.label}</span><span className="block text-xs text-muted-foreground">{t.hint}</span></span>
        <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors",prefs[t.id]?"bg-[color:var(--series-3)]":"bg-white/10")}>
          <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all",prefs[t.id]?"left-[22px]":"left-0.5")}/></span>
      </button></li>)}</ul>
    {msg&&<Notice tone="ok" className="mt-3">{msg}</Notice>}{err&&<Notice tone="error" className="mt-3">{err}</Notice>}
    <p className="mt-3 text-xs text-muted-foreground">Llegan solo a los dispositivos activados aquí, no a Rise. Los recordatorios del día salen cada mañana.</p>
  </Card>;
}
