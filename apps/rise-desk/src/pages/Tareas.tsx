import {useState} from "react";
import {ListChecks,Plus} from "lucide-react";
import {Empty,Loading,Notice,PageTitle,Tabs,useTab} from "~/components/ui";
import {BackendState,TaskRow,TaskSheet} from "~/components/desk";
import {useTasks} from "~/hooks/data";
import {STALE_HOURS,filterTasks,isStale,sortTasks,type Assignee,type Task,type TaskFilter} from "~/lib/desk";

const IDS=["mias","claude","chatgpt","hechas","archivadas"] as const;
const EMPTY:Record<TaskFilter,string>={
  mias:"No tienes nada pendiente. Crea una tarea o pídele a Claude o ChatGPT que la anote.",
  claude:"Claude no tiene tareas abiertas.",chatgpt:"ChatGPT no tiene tareas abiertas.",
  hechas:"Aún no hay tareas hechas.",archivadas:"No hay tareas archivadas. Archivar nunca borra: aquí puedes restaurarlas.",
};

export function Tareas(){
  const q=useTasks();
  const [tab,setTab]=useTab(IDS,"mias");
  const [open,setOpen]=useState<Task|null|"new">(null);
  if(q.isLoading)return <Loading/>;
  const list=q.data??[];
  const n=(f:TaskFilter)=>filterTasks(list,f).length;
  const shown=sortTasks(filterTasks(list,tab));
  const stale=list.filter(t=>isStale(t));
  const assignee:Assignee=tab==="claude"||tab==="chatgpt"?tab:"renzo";
  return <>
    <PageTitle eyebrow="Rise Desk" title="Tareas" subtitle="Quién lleva qué. Los cambios de Claude y ChatGPT quedan en el registro de actividad."
      action={<button className="btn-learn" onClick={()=>setOpen("new")}><Plus className="h-4 w-4"/>Nueva</button>}/>
    {q.error?<BackendState error={q.error}/>:<>
      {stale.length>0&&<Notice tone="warn" className="mb-4">{stale.length} tarea{stale.length===1?"":"s"} de Claude o ChatGPT sin cambios en más de {STALE_HOURS} h. Ciérralas con «Hecha» o confirma con «Sigue».</Notice>}
      <Tabs label="Filtrar tareas" value={tab} onChange={setTab} tabs={[
        {id:"mias",label:"Mías",badge:n("mias")},{id:"claude",label:"Claude",badge:n("claude")},{id:"chatgpt",label:"ChatGPT",badge:n("chatgpt")},
        {id:"hechas",label:"Hechas"},{id:"archivadas",label:"Archivadas"}]}/>
      {shown.length?<ul className="space-y-2">{shown.map(t=><TaskRow key={t.id} task={t} onOpen={setOpen}/>)}</ul>
        :<Empty icon={<ListChecks className="h-5 w-5"/>} title="Nada por aquí" text={EMPTY[tab]}/>}
    </>}
    <TaskSheet open={open!==null} task={open==="new"?null:open} defaultAssignee={assignee} onClose={()=>setOpen(null)}/>
  </>;
}
