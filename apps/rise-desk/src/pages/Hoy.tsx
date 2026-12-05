import {useState} from "react";
import {Link} from "react-router-dom";
import {AlertTriangle,Bot,CheckCircle2,ListChecks,Plus,Sparkles} from "lucide-react";
import {Card,Empty,Kpi,Loading,PageTitle} from "~/components/ui";
import {ActorBadge,BackendState,FeedCard,TaskRow,TaskSheet} from "~/components/desk";
import {useActivity,useFeed,useRuns,useTasks} from "~/hooks/data";
import {STALE_HOURS,automationStatus,counts,describeActivity,filterFeed,filterTasks,isStale,isUnread,sortTasks,timeAgo,todayAms,type Task} from "~/lib/desk";

export function Hoy(){
  const tasks=useTasks();const feed=useFeed();const act=useActivity();const runs=useRuns();
  const [open,setOpen]=useState<Task|null|"new">(null);
  if(tasks.isLoading)return <Loading/>;
  if(tasks.error)return <><PageTitle eyebrow="Rise Desk" title="Hoy"/><BackendState error={tasks.error}/></>;
  const list=tasks.data??[];const c=counts(list);
  const mine=sortTasks(filterTasks(list,"mias")).slice(0,5);
  const ai=sortTasks([...filterTasks(list,"claude"),...filterTasks(list,"chatgpt")]).slice(0,5);
  const today=todayAms();
  const unreadAll=filterFeed(feed.data??[],"todo").filter(isUnread);
  const fresh=unreadAll.slice(0,4);
  const auto=automationStatus(runs.data??[]);
  const late=auto.filter(a=>a.late);
  const lastRun=auto[0]?.last.created_at;
  const titles=new Map(list.map(t=>[t.id,t.title] as [string,string]));
  return <>
    <PageTitle eyebrow={new Intl.DateTimeFormat("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/Amsterdam"}).format(new Date())}
      title="Hoy" subtitle="Lo tuyo, lo que llevan Claude y ChatGPT, y lo nuevo del feed."
      action={<button className="btn-learn" onClick={()=>setOpen("new")}><Plus className="h-4 w-4"/>Tarea</button>}/>
    <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <Kpi label="Tuyas abiertas" value={c.mine} icon={<ListChecks className="h-4 w-4"/>}/>
      <Kpi label="Vencidas" value={c.overdue} tone={c.overdue?"bad":"muted"} hint={c.overdue?"revisa las fechas":"ninguna"} icon={<AlertTriangle className="h-4 w-4"/>}/>
      <Kpi label="Claude" value={c.claude} hint="abiertas" icon={<Sparkles className="h-4 w-4"/>}/>
      <Kpi label="ChatGPT" value={c.chatgpt} hint="abiertas" icon={<Bot className="h-4 w-4"/>}/>
    </div>
    <Link to="/actividad?t=automatizaciones" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-hairline bg-white/[0.02] px-3.5 py-2.5 text-sm hover:bg-white/[0.04]">
      <span className="font-semibold text-foreground">Automatizaciones</span>
      <span className="text-muted-foreground">{lastRun?`última publicación ${timeAgo(lastRun)}`:"sin publicaciones todavía"}</span>
      {late.length>0?<span className="text-[color:var(--status-warning)]">· {late.length} con retraso</span>:auto.length>0?<span className="text-[color:var(--status-good)]">· todas al día</span>:null}
      <span className="ml-auto text-learn">{unreadAll.length} nuevo{unreadAll.length===1?"":"s"} en el feed</span>
    </Link>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Lo siguiente para ti" action={<Link to="/tareas" className="text-xs text-learn">Ver todas</Link>}>
        {mine.length?<ul className="space-y-2">{mine.map(t=><TaskRow key={t.id} task={t} onOpen={setOpen}/>)}</ul>
          :<Empty icon={<CheckCircle2 className="h-5 w-5"/>} title="Nada pendiente" text="Cuando tú, Claude o ChatGPT anotéis algo para ti, aparecerá aquí."/>}
        {c.doneToday>0&&<p className="mt-3 text-xs text-muted-foreground">{c.doneToday} hecha{c.doneToday===1?"":"s"} hoy.</p>}
      </Card>
      <Card title="Lo que llevan las IA" action={<Link to="/tareas?t=claude" className="text-xs text-learn">Ver</Link>}>
        {ai.some(t=>isStale(t))&&<p className="mb-2 text-xs text-[color:var(--status-warning)]">{ai.filter(t=>isStale(t)).length} sin cambios en más de {STALE_HOURS} h: ciérralas con «Hecha» o confirma con «Sigue».</p>}
        {ai.length?<ul className="space-y-2">{ai.map(t=><TaskRow key={t.id} task={t} onOpen={setOpen}/>)}</ul>
          :<p className="text-sm text-muted-foreground">Ni Claude ni ChatGPT tienen tareas abiertas.</p>}
      </Card>
      <Card title="Nuevo en el feed" action={<Link to="/feed" className="text-xs text-learn">Abrir feed</Link>}>
        {feed.error?<BackendState error={feed.error}/>:fresh.length?<div className="space-y-2">{fresh.map(i=><FeedCard key={i.id} item={i}/>)}</div>
          :<p className="text-sm text-muted-foreground">Sin novedades sin leer. ChatGPT publica aquí noticias, empleos y oportunidades ZZP.</p>}
      </Card>
      <Card title="Últimos movimientos" action={<Link to="/actividad" className="text-xs text-learn">Registro</Link>}>
        {(act.data??[]).length?<ul className="space-y-2.5">{(act.data??[]).slice(0,6).map(a=><li key={a.id} className="flex items-start gap-2 text-sm">
          <ActorBadge actor={a.actor}/><span className="min-w-0 flex-1 text-muted-foreground">{describeActivity(a,titles)}</span>
          <span className="shrink-0 text-[11px] text-muted-foreground/70">{timeAgo(a.occurred_at)}</span></li>)}</ul>
          :<p className="text-sm text-muted-foreground">Todavía no hay movimientos.</p>}
      </Card>
    </div>
    <p className="sr-only">Fecha de referencia {today}</p>
    <TaskSheet open={open!==null} task={open==="new"?null:open} onClose={()=>setOpen(null)}/>
  </>;
}
