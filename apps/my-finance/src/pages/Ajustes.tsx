import {useEffect,useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {LogOut,Save,Smartphone,ExternalLink} from "lucide-react";
import {useSession,useZzp} from "~/hooks/data";
import {Card,Notice,PageTitle} from "~/components/ui";
import {DEFAULT_SETTINGS,type Settings} from "~/lib/zzp";
import {saveSettings} from "~/lib/zzp-records";
import {PushCard} from "~/components/PushCard";

const FIELDS:[keyof Settings,string,string?][]=[
  ["business_name","Nombre comercial","Nodalys"],["owner_name","Titular"],["address","Dirección"],["postal_city","Código postal y ciudad"],
  ["kvk","Número KVK"],["vat_id","Btw-id (NL…B..)"],["iban","IBAN de cobro"],["email","Correo de facturación"],["phone","Teléfono"],["personal_iban","Tu IBAN personal (ING)","Para reconocer retiradas desde Knab"],
];

export function Ajustes(){
  const {user,signOut,client,uid}=useSession();
  const zzp=useZzp();const qc=useQueryClient();
  const [s,setS]=useState<Settings>(DEFAULT_SETTINGS);
  const [msg,setMsg]=useState("");const [err,setErr]=useState("");
  useEffect(()=>{if(zzp.data)setS(zzp.data.settings?.payload||DEFAULT_SETTINGS);},[zzp.data]);
  const save=useMutation({mutationFn:async()=>{
    const pctv=Number(s.ib_reserve_pct),days=Number(s.payment_days);
    if(!(pctv>=0&&pctv<=60))throw Error("La reserva debe estar entre 0 y 60 %.");
    if(!(days>=0&&days<=90))throw Error("Plazo de pago entre 0 y 90 días.");
    if(s.iban&&!/^[A-Z]{2}\d{2}[A-Z0-9 ]{10,32}$/i.test(s.iban.trim()))throw Error("El IBAN no parece válido.");
    return saveSettings(client!,uid,{...s,ib_reserve_pct:pctv,payment_days:days,invoice_prefix:(s.invoice_prefix||"NOD").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6)||"NOD"},zzp.data?.settings||null);
  },onSuccess:async()=>{setMsg("Datos guardados.");setErr("");await qc.invalidateQueries({queryKey:["zzp",uid]});},onError:e=>{setErr(e instanceof Error?e.message:"No se pudo guardar.");setMsg("");}});
  const riseUrl=location.hostname.includes("staging")||location.hostname.includes("-git-")?"https://renzo-hub-2-1-staging.vercel.app":"https://renzo-hub.vercel.app";
  return <div className="space-y-4">
    <PageTitle eyebrow="Ajustes" title="Tu cuenta"/>
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card eyebrow="ZZP · Nodalys" title="Datos de tu empresa" action={null}>
        <p className="mb-4 text-sm text-muted-foreground">Aparecen en tus facturas en PDF. Se guardan solo en tu cuenta privada.</p>
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();save.mutate();}}>
          <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(([k,label,ph])=><label key={k} className={k==="address"?"sm:col-span-2":""}>
            <span className="label">{label}</span><input className="field" value={String(s[k]??"")} placeholder={ph} onChange={e=>setS({...s,[k]:e.target.value})}/></label>)}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className="label">Prefijo de factura</span><input className="field" value={s.invoice_prefix} onChange={e=>setS({...s,invoice_prefix:e.target.value})}/></label>
            <label><span className="label">Días para pagar</span><input className="field" type="number" min={0} max={90} value={s.payment_days} onChange={e=>setS({...s,payment_days:Number(e.target.value)})}/></label>
            <label><span className="label">Reserva impuesto renta %</span><input className="field" type="number" min={0} max={60} value={s.ib_reserve_pct} onChange={e=>setS({...s,ib_reserve_pct:Number(e.target.value)})}/></label>
          </div>
          <label className="block sm:max-w-xs"><span className="label">Inicio de actividad</span><input className="field" type="date" value={s.started} onChange={e=>setS({...s,started:e.target.value})}/></label>
          <p className="text-xs text-muted-foreground">La reserva por defecto es del 30 % del beneficio. Es una estimación prudente, no un cálculo fiscal: confírmala con tu asesor.</p>
          {msg&&<Notice tone="ok">{msg}</Notice>}{err&&<Notice tone="error">{err}</Notice>}
          <button className="btn-gold" disabled={save.isPending||zzp.isLoading}><Save className="h-4 w-4"/>{save.isPending?"Guardando…":"Guardar datos"}</button>
        </form>
      </Card>
      <div className="space-y-4">
        <PushCard/>
        <Card eyebrow="Sesión" title={user?.email||"Cuenta"}>
          <p className="mb-3 text-sm text-muted-foreground">La misma cuenta que usas en Rise. Tus datos están protegidos para que solo tú los veas.</p>
          <button type="button" className="btn-ghost" onClick={()=>void signOut()}><LogOut className="h-4 w-4"/>Cerrar sesión</button>
        </Card>
        <Card eyebrow="En el iPhone" title="Instálala como app">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-platinum/85"><li>Abre esta página en Safari.</li><li>Pulsa Compartir.</li><li>«Añadir a pantalla de inicio».</li></ol>
          <Smartphone className="mt-3 h-5 w-5 text-gold"/>
        </Card>
        <Card eyebrow="Rise" title="Tus otras apps">
          <a className="btn-ghost" href={riseUrl}><ExternalLink className="h-4 w-4"/>Abrir Rise</a>
        </Card>
      </div>
    </div>
  </div>;
}
