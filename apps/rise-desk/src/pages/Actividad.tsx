import {useState} from "react";
import {History} from "lucide-react";
import {Card,Empty,Loading,PageTitle,Segmented} from "~/components/ui";
import {ActorBadge,BackendState} from "~/components/desk";
import {useActivity,useFeed,useTasks} from "~/hooks/data";
import {describeActivity,dayLabel,todayAms,type Actor} from "~/lib/desk";

type F="all"|Extract<Actor,"renzo"|"claude"|"chatgpt">;

export function Actividad(){
  const q=useActivity();const tasks=useTasks();const feed=useFeed();
  const [f,setF]=useState<F>("all");
  if(q.isLoading)return <Loading/>;
  const titles=new Map<string,string>([...(tasks.data??[]).map(t=>[t.id,t.title] as [string,string]),...(feed.data??[]).map(i=>[i.id,i.title] as [string,string])]);
  const list=(q.data??[]).filter(a=>f==="all"||a.actor===f);
  const byDay=new Map<string,typeof list>();
  for(const a of list){const d=todayAms(new Date(a.occurred_at));byDay.set(d,[...(byDay.get(d)??[]),a]);}
  return <>
    <PageTitle eyebrow="Rise Desk" title="Actividad" subtitle="Registro de solo lectura: quién cambió qué y cuándo. No se puede editar ni borrar."/>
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
