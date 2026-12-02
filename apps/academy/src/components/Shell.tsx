import {NavLink,Outlet,useLocation} from "react-router-dom";
import {useEffect} from "react";
import {BarChart3,BookOpen,ClipboardCheck,Repeat,Settings,Sun} from "lucide-react";
import {cn} from "~/lib/format";
import {useSession} from "~/hooks/data";

export const NAV=[
  {to:"/",label:"Hoy",icon:Sun},
  {to:"/estudiar",label:"Estudiar",icon:BookOpen},
  {to:"/repasar",label:"Repasar",icon:Repeat},
  {to:"/examenes",label:"Exámenes",icon:ClipboardCheck},
  {to:"/progreso",label:"Progreso",icon:BarChart3},
] as const;

export function Wordmark({className}:{className?:string}){
  return <span className={cn("inline-flex items-baseline gap-1.5",className)}>
    <span className="rise-wordmark text-[1.6rem]">Academy</span>
  </span>;
}

export function Shell(){
  const {user}=useSession();
  const loc=useLocation();
  useEffect(()=>{window.scrollTo({top:0});},[loc.pathname]);
  return <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
    {/* Ordenador: barra lateral */}
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-hairline bg-sidebar/70 px-4 py-6 backdrop-blur lg:flex">
      <div className="px-2"><Wordmark/><p className="mt-1 text-[11px] tracking-[0.18em] text-muted-foreground uppercase">Rise · estudio</p></div>
      <nav aria-label="Secciones" className="mt-8 space-y-1">
        {NAV.map(n=><NavLink key={n.to} to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
          isActive?"bg-learn/15 text-foreground ring-1 ring-learn/40":"text-muted-foreground hover:bg-white/[0.04] hover:text-foreground")}>
          <n.icon className="h-[18px] w-[18px]"/>{n.label}
        </NavLink>)}
      </nav>
      <div className="mt-auto space-y-1">
        <NavLink to="/ajustes" className={({isActive})=>cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",isActive?"bg-learn/15 text-foreground":"text-muted-foreground hover:text-foreground")}>
          <Settings className="h-[18px] w-[18px]"/>Ajustes
        </NavLink>
        <p className="truncate px-3 text-[11px] text-muted-foreground/70">{user?.email}</p>
      </div>
    </aside>

    <div className="min-w-0">
      {/* Móvil: cabecera mínima */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-hairline bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center"><Wordmark className="scale-90 origin-left"/></div>
        <NavLink to="/ajustes" aria-label="Ajustes" className="icon-btn h-10 w-10"><Settings className="h-4 w-4"/></NavLink>
      </header>

      <main className="mx-auto w-full max-w-[1100px] px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        <Outlet/>
      </main>

      {/* Móvil: barra inferior */}
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-[color:var(--ink)]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {NAV.map(n=><li key={n.to}><NavLink to={n.to} end={n.to==="/"} className={({isActive})=>cn("flex min-h-[58px] flex-col items-center justify-center gap-1 text-[10.5px] font-semibold",
            isActive?"text-foreground":"text-muted-foreground")}>
            {({isActive})=><><span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors",isActive&&"bg-learn/25 text-learn")}><n.icon className="h-[19px] w-[19px]"/></span>{n.label}</>}
          </NavLink></li>)}
        </ul>
      </nav>
    </div>
  </div>;
}
