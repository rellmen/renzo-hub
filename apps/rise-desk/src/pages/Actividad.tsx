import {useState} from "react";
import {History} from "lucide-react";
import {Badge,Card,Empty,Loading,PageTitle,Segmented,Tabs,useTab} from "~/components/ui";
import {ActorBadge,BackendState} from "~/components/desk";
import {useActivity,useFeed,useRuns,useTasks} from "~/hooks/data";
import {ACTOR_LABEL,automationStatus,describeActivity,dayLabel,timeAgo,todayAms,type Actor} from "~/lib/desk";
import {Bot} from "lucide-react";

type F="all"|Extract<Actor,"renzo"|"claude"|"chatgpt">;

const SOURCE_LABEL:Record<string,string>={employment:"Radar de empleo",zzp:"Radar ZZP",freelance:"Freelance",news:"Actualidad",business:"Negocios e IA",
  career:"Carrera",cfo:"Finanzas",follow_up:"Seguimiento","connector-test":"Prueba de conexión"};

/** Panel de automatizaciones: última ejecución de cada fuente, resultado y si va con retraso. */
export function Automatizaciones(){
  const q=useRuns();
  if(q.isLoading)return <Loading/>;
  if(q.error)return <BackendState error={q.error}/>;
  const rows=automationStatus(q.data??[]);
  if(!rows.length)return <Empty icon={<Bot className="h-5 w-5"/>} title="Sin ejecuciones" text="Cada publicación de ChatGPT o Claude en el feed quedará aquí con su resultado."/>;
  return <div className="grid gap-2.5 sm:grid-cols-2">{rows.map(r=><Card key={r.key} pad>
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0"><div className="font-semibold text-foreground">{SOURCE_LABEL[r.source]??r.source}</div>
        <div className="text-xs text-muted-foreground">{ACTOR_LABEL[r.actor as Actor]??r.actor} · {r.runs} {r.runs===1?"ejecución":"ejecuciones"}</div></div>
      {r.late?<Badge tone="warn">Con retraso</Badge>:<Badge tone="good">Al día</Badge>}
    </div>
    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
      <div><dt className="text-muted-foreground">Última</dt><dd className="text-foreground">{timeAgo(r.last.created_at)}</dd></div>
      <div><dt className="text-muted-foreground">Nuevos</dt><dd className="tabular text-foreground">{r.newCount}</dd></div>
      <div className="col-span-2"><dt className="text-muted-foreground">run_key</dt><dd className="truncate text-foreground/80">{r.last.run_key}</dd></div>
    </dl>
  </Card>)}</div>;
}

export function Actividad(){
  const [tab,setTab]=useTab(["registro","automatizaciones"] as const,"registro");
  return <>
    <PageTitle eyebrow="Rise Desk" title="Actividad" subtitle="Quién cambió qué y cuándo, y el estado de las automatizaciones. Solo lectura."/>
    <Tabs label="Actividad" value={tab} onChange={setTab} tabs={[{id:"registro",label:"Registro"},{id:"automatizaciones",label:"Automatizaciones"}]}/>
    {tab==="registro"?<Registro/>:<Automatizaciones/>}
  </>;
}

function Registro(){
  const q=useActivity();const tasks=useTasks();const feed=useFeed();
  const [f,setF]=useState<F>("all");
  if(q.isLoading)return <Loading/>;
  const titles=new Map<string,string>([...(tasks.data??[]).map(t=>[t.id,t.title] as [string,string]),...(feed.data??[]).map(i=>[i.id,i.title] as [string,string])]);
  const list=(q.data??[]).filter(a=>f==="all"||a.actor===f);
  const byDay=new Map<string,typeof list>();
  for(const a of list){const d=todayAms(new Date(a.occurred_at));byDay.set(d,[...(byDay.get(d)??[]),a]);}
  return <>
    {q.error?<BackendState error={q.error}/>:<>
      <div className="mb-4"><Segmented label="Filtrar por autor" value={f} onChange={setF} options={[
        {id:"all",label:"Todos"},{id:"renzo",label:"Tú"},{id:"claude",label:"Claude"},{id:"chatgpt",label:"ChatGPT"}]}/></div>
      {list.length?<div className="space-y-4">{[...byDay.entries()].map(([d,items])=><Card key={d} eyebrow={dayLabel(d)}>
        <ul className="divide-y divide-hairline">{items.map(a=><li key={a.id} className="flex flex-wrap items-start gap-2 py-2.5 text-sm">
          <ActorBadge actor={a.actor}/>
          <span className="min-w-0 flex-1 text-foreground/90">{describeActivity(a,titles)}</span>
          <time className="tabular shrink-0 text-[11px] text-muted-foreground" dateTime={a.occurred_at}>
            {new Intl.DateTimeFormat("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Amsterdam"}).format(new Date(a.occurred_at))}</time>
          {a.request_ref&&<span className="basis-full pl-1 text-[11px] text-muted-foreground/70">ref: {a.request_ref}</span>}
        </li>)}</ul>
      </Card>)}</div>
        :<Empty icon={<History className="h-5 w-5"/>} title="Sin movimientos" text="Cada alta, cambio de estado, archivado o publicación quedará aquí con su autor."/>}
    </>}
  </>;
}
