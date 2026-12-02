import {NavLink,Outlet,useLocation} from "react-router-dom";
import {useEffect} from "react";
import {ArrowLeftRight,Briefcase,Building2,CloudOff,Home,Landmark,RefreshCw,Settings} from "lucide-react";
import {useIsFetching,useQueryClient} from "@tanstack/react-query";
import {cn} from "~/lib/format";
import {useSession} from "~/hooks/data";
import {TimerPill} from "~/components/TimerCard";
import {useOnline,useReadOnlyOffline} from "~/lib/offline";

export const NAV=[
  {to:"/",label:"Inicio",icon:Home},
  {to:"/movimientos",label:"Movimientos",icon:ArrowLeftRight},
  {to:"/ingresos",label:"Ingresos",icon:Briefcase},
  {to:"/zzp",label:"ZZP",icon:Building2},
  {to:"/patrimonio",label:"Patrimonio",icon:Landmark},
] as const;

export function Wordmark({className}:{className?:string}){
  return <span className={cn("inline-flex items-baseline gap-1.5",className)}>
    <span className="rise-wordmark text-[1.6rem]">My Finance</span>
  </span>;
}

function OfflineBanner(){
  const online=useOnline(),readOnly=useReadOnlyOffline();
  if(online&&!readOnly)return null;
  return <div role="status" className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[color:var(--status-warning)]/40 bg-[color:var(--status-warning)]/10 px-4 py-3 text-sm">
    <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--status-warning)]"/>
    <p><strong>Sin conexión.</strong> Ves la última copia guardada en este dispositivo. Para guardar cambios, subir archivos o usar el temporizador necesitas internet.{readOnly&&" Al volver la conexión se renueva tu sesión sola."}</p>
  </div>;
}

function RefreshButton(){
  const qc=useQueryClient(),fetching=useIsFetching(),online=useOnline();
  return <button type="button" className="icon-btn h-10 w-10" aria-label="Actualizar datos" disabled={fetching>0||!online}
    onClick={()=>void qc.invalidateQueries()}><RefreshCw className={cn("h-4 w-4",fetching>0&&"animate-spin")}/></button>;
}

export function Shell(){
  const {user}=useSession();
  const loc=useLocation();
  useEffect(()=>{window.scrollTo({top:0});},[loc.pathname]);
  return <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
    {/* Ordenador: barra lateral */}
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-hairline bg-sidebar/70 px-4 py-6 backdrop-blur lg:flex">
      <div className="px-2"><Wordmark/><p className="mt-1 text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Personal · ZZP</p></div>
      <nav aria-label="Secciones" className="mt-8 space-y-1">
        {NAV.map(n=><NavLink key={n.to} to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
          isActive?"bg-gold/12 text-gold ring-1 ring-gold/30":"text-muted-foreground hover:bg-white/[0.04] hover:text-foreground")}>
          <n.icon className="h-[18px] w-[18px]"/>{n.label}
        </NavLink>)}
      </nav>
      <div className="mt-auto space-y-1">
        <NavLink to="/ajustes" className={({isActive})=>cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",isActive?"bg-gold/12 text-gold":"text-muted-foreground hover:text-foreground")}>
          <Settings className="h-[18px] w-[18px]"/>Ajustes
        </NavLink>
        <p className="truncate px-3 text-[11px] text-muted-foreground/70">{user?.email}</p>
      </div>
    </aside>

    <div className="min-w-0">
      {/* Móvil: cabecera */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-hairline bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center"><Wordmark className="scale-90 origin-left"/></div>
        <div className="flex items-center gap-1.5">
          <TimerPill/>
          <RefreshButton/>
          <NavLink to="/ajustes" aria-label="Ajustes" className="icon-btn h-10 w-10"><Settings className="h-4 w-4"/></NavLink>
        </div>
      </header>
      <div className="hidden justify-end gap-2 px-8 pt-6 lg:flex"><TimerPill/><RefreshButton/></div>

      <main className="mx-auto w-full max-w-[1240px] px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-2 lg:pb-12">
        <OfflineBanner/>
        <Outlet/>
      </main>

      {/* Móvil: barra inferior */}
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-[color:var(--ink)]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map(n=><li key={n.to}><NavLink to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-[58px] flex-col items-center justify-center gap-1 text-[10.5px] font-semibold",
            isActive?"text-gold":"text-muted-foreground")}>
            {({isActive})=><><span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors",isActive&&"bg-gold/15")}><n.icon className="h-[19px] w-[19px]"/></span>{n.label}</>}
          </NavLink></li>)}
        </ul>
      </nav>
    </div>
  </div>;
}
