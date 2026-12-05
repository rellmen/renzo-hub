import {Newspaper} from "lucide-react";
import {Empty,Loading,PageTitle,Tabs,useTab} from "~/components/ui";
import {BackendState,FeedCard} from "~/components/desk";
import {useFeed} from "~/hooks/data";
import {dayLabel,filterFeed,groupFeedByDay} from "~/lib/desk";

const IDS=["todo","news","trabajo","guardados"] as const;

export function Feed(){
  const q=useFeed();
  const [tab,setTab]=useTab(IDS,"todo");
  if(q.isLoading)return <Loading/>;
  const list=q.data??[];
  const unread=filterFeed(list,"todo").filter(i=>!i.read_at).length;
  const groups=groupFeedByDay(filterFeed(list,tab));
  return <>
    <PageTitle eyebrow="Rise Desk" title="Feed" subtitle="Noticias personalizadas, empleos y oportunidades ZZP que publica ChatGPT. Archivar lo quita de la vista sin borrarlo."/>
    {q.error?<BackendState error={q.error}/>:<>
      <Tabs label="Filtrar feed" value={tab} onChange={setTab} tabs={[
        {id:"todo",label:"Todo",badge:unread},{id:"news",label:"Noticias"},{id:"trabajo",label:"Empleo y ZZP"},{id:"guardados",label:"Guardados"}]}/>
      {groups.length?<div className="space-y-5">{groups.map(g=><section key={g.day}>
        <h2 className="eyebrow mb-2">{dayLabel(g.day)}</h2>
        <div className="grid gap-2.5 lg:grid-cols-2">{g.items.map(i=><FeedCard key={i.id} item={i}/>)}</div>
      </section>)}</div>
        :<Empty icon={<Newspaper className="h-5 w-5"/>} title="Feed vacío" text="Cuando ChatGPT publique con su automatización programada, lo verás aquí ordenado por día y relevancia."/>}
    </>}
  </>;
}
