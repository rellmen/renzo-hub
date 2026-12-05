import {NavLink,Outlet,useLocation} from "react-router-dom";
import {useEffect,useState} from "react";
import {Activity,Archive,Bookmark,ListChecks,Newspaper,RefreshCw,Settings} from "lucide-react";
import {cn} from "~/lib/desk";
import {useEditionItems,useLiveSync,useRefresh,useSession,useToday,type LiveStatus} from "~/hooks/data";
import {isTechnical} from "~/lib/editorial";

export const NAV=[
  {to:"/",label:"Hoy",icon:Newspaper},
  {to:"/tareas",label:"Tareas",icon:ListChecks},
  {to:"/guardados",label:"Guardados",icon:Bookmark},
  {to:"/archivo",label:"Archivo",icon:Archive},
  {to:"/ajustes",label:"Ajustes",icon:Settings},
] as const;

export function Wordmark({className}:{className?:string}){
  return <span className={cn("inline-flex items-baseline gap-1.5",className)}>
    <span className="rise-wordmark text-[1.6rem]">Desk</span>
  </span>;
}

function ago(ts:number,now:number){
  if(!ts)return "sin datos aún";
  const s=Math.max(0,Math.round((now-ts)/1000));
  if(s<10)return "ahora mismo";if(s<60)return `hace ${s} s`;
  const m=Math.round(s/60);return `hace ${m} min`;
}
/** Botón Actualizar + estado: «En vivo» (tiempo real) o «Auto 15 s» (sondeo). El color va siempre con texto. */
export function RefreshButton({live,compact}:{live:LiveStatus;compact?:boolean}){
  const {fetching,updatedAt,refresh}=useRefresh();
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),5000);return()=>clearInterval(t);},[]);
  const label=live==="live"?"En vivo":live==="polling"?"Auto 15 s":"Conectando…";
  const dot=live==="live"?"bg-[color:var(--status-good)]":live==="polling"?"bg-[color:var(--status-warning)]":"bg-muted-foreground";
  return <div className={cn("flex items-center gap-2",compact?"":"px-2")}>
    <button type="button" onClick={refresh} disabled={fetching} aria-label="Actualizar ahora"
      className={cn("icon-btn h-10 shrink-0",compact?"w-10":"w-auto gap-2 px-3 text-xs font-semibold")}>
      <RefreshCw className={cn("h-4 w-4",fetching&&"animate-spin")} aria-hidden/>{!compact&&(fetching?"Actualizando…":"Actualizar")}
    </button>
    <span className="min-w-0 text-[11px] leading-tight text-muted-foreground" aria-live="polite">
      <span className="inline-flex items-center gap-1 font-semibold text-foreground/80"><span className={cn("h-1.5 w-1.5 rounded-full",dot)} aria-hidden/>{label}</span>
      {!compact&&<span className="block">{ago(updatedAt,now)}</span>}
    </span>
  </div>;
}

/** Indicador de contenido nuevo: número de elementos del feed sin leer. */
function NewBadge({n,className}:{n:number;className?:string}){
  if(!n)return null;
  return <span className={cn("rounded-full bg-learn px-1.5 text-[10px] font-bold leading-4 text-[color:var(--ink)] tabular",className)} aria-label={`${n} sin leer`}>{n>99?"99+":n}</span>;
}

export function Shell(){
  const {user}=useSession();
  const live=useLiveSync();
  const today=useToday();
  const edition=useEditionItems(today);
  const unread=(edition.data??[]).filter(i=>!i.read_at&&!i.archived_at&&!isTechnical(i)).length;
  const loc=useLocation();
  useEffect(()=>{window.scrollTo({top:0});},[loc.pathname]);
  return <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-hairline bg-sidebar/70 px-4 py-6 backdrop-blur lg:flex">
      <div className="px-2"><Wordmark/><p className="mt-1 text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Rise · tú, Claude y ChatGPT</p></div>
      <div className="mt-5"><RefreshButton live={live}/></div>
      <nav aria-label="Secciones" className="mt-6 space-y-1">
        {NAV.map(n=><NavLink key={n.to} to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
          isActive?"bg-learn/15 text-foreground ring-1 ring-learn/40":"text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground")}>
          <n.icon className="h-[18px] w-[18px]"/>{n.label}{n.to==="/"&&<NewBadge n={unread} className="ml-auto"/>}
        </NavLink>)}
      </nav>
      <div className="mt-auto space-y-1">
        <NavLink to="/actividad" className={({isActive})=>cn("flex min-h-10 items-center gap-3 rounded-xl px-3 text-xs font-medium",isActive?"text-foreground":"text-muted-foreground hover:text-foreground")}>
          <Activity className="h-4 w-4"/>Actividad y automatizaciones
        </NavLink>
        <p className="truncate px-3 text-[11px] text-muted-foreground/70">{user?.email}</p>
      </div>
    </aside>
    <div className="min-w-0">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-hairline bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center"><Wordmark className="origin-left scale-90"/></div>
        <div className="flex items-center gap-1.5">
          <RefreshButton live={live} compact/>
          <NavLink to="/actividad" aria-label="Actividad y automatizaciones" className="icon-btn h-10 w-10"><Activity className="h-4 w-4"/></NavLink>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1100px] px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        <Outlet/>
      </main>
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-[color:var(--ink)]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map(n=><li key={n.to}><NavLink to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-[58px] flex-col items-center justify-center gap-1 text-[10.5px] font-semibold",
            isActive?"text-foreground":"text-muted-foreground")}>
            {({isActive})=><><span className={cn("relative grid h-7 w-12 place-items-center rounded-full transition-colors",isActive&&"bg-learn/25 text-learn")}><n.icon className="h-[19px] w-[19px]"/>{n.to==="/"&&<NewBadge n={unread} className="absolute -top-1 right-0.5"/>}</span>{n.label}</>}
          </NavLink></li>)}
        </ul>
      </nav>
    </div>
  </div>;
}
