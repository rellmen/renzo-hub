import {describe,expect,it} from "vitest";
import {counts,dayLabel,describeActivity,filterFeed,filterTasks,groupFeedByDay,isOverdue,safeUrl,sortTasks,todayAms,validateTask,type Activity,type FeedItem,type Task} from "./desk";

const base:Task={id:"1",owner_id:"o",title:"t",details:null,assignee:"renzo",status:"todo",priority:3,due_date:null,project:null,source:"manual",
  source_ref:null,dedupe_key:null,created_by:"renzo",updated_by:"renzo",owner_edited:true,version:1,completed_at:null,archived_at:null,
  created_at:"2026-12-01T10:00:00Z",updated_at:"2026-12-01T10:00:00Z"};
const T=(o:Partial<Task>):Task=>({...base,...o});
const item=(o:Partial<FeedItem>):FeedItem=>({id:"f",kind:"news",title:"n",summary:null,body_md:null,url:null,source_name:null,topic:null,tags:[],
  relevance:null,published_at:null,feed_date:"2026-12-05",run_key:null,created_by:"chatgpt",read_at:null,saved_at:null,archived_at:null,
  created_at:"2026-12-05T08:00:00Z",version:1,...o});

describe("fechas",()=>{
  it("usa la zona de Ámsterdam",()=>{expect(todayAms(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");});
  it("etiquetas relativas",()=>{
    expect(dayLabel("2026-12-05","2026-12-05")).toBe("Hoy");
    expect(dayLabel("2026-12-06","2026-12-05")).toBe("Mañana");
    expect(dayLabel("2026-12-04","2026-12-05")).toBe("Ayer");
    expect(dayLabel("2027-01-10","2026-12-05")).toBe("10 ene 2027");
  });
  it("vencida solo si no está hecha",()=>{
    expect(isOverdue({due_date:"2026-12-01",status:"todo"},"2026-12-05")).toBe(true);
    expect(isOverdue({due_date:"2026-12-01",status:"done"},"2026-12-05")).toBe(false);
    expect(isOverdue({due_date:null,status:"todo"},"2026-12-05")).toBe(false);
  });
});

describe("tareas",()=>{
  const list=[
    T({id:"a",assignee:"renzo",priority:3}),
    T({id:"b",assignee:"renzo",priority:1}),
    T({id:"c",assignee:"renzo",priority:3,due_date:"2026-12-01"}),
    T({id:"d",assignee:"claude",status:"doing"}),
    T({id:"e",assignee:"chatgpt",status:"done",completed_at:"2026-12-05T09:00:00Z"}),
    T({id:"f",assignee:"renzo",archived_at:"2026-12-02T00:00:00Z"}),
  ];
  it("ordena vencidas y prioridad primero",()=>{
    expect(sortTasks(filterTasks(list,"mias"),"2026-12-05").map(t=>t.id)).toEqual(["c","b","a"]);
  });
  it("filtra por dueño, hechas y archivadas",()=>{
    expect(filterTasks(list,"claude").map(t=>t.id)).toEqual(["d"]);
    expect(filterTasks(list,"chatgpt")).toEqual([]);
    expect(filterTasks(list,"hechas").map(t=>t.id)).toEqual(["e"]);
    expect(filterTasks(list,"archivadas").map(t=>t.id)).toEqual(["f"]);
  });
  it("cuenta sin archivadas",()=>{
    expect(counts(list,"2026-12-05")).toEqual({mine:3,claude:1,chatgpt:0,overdue:1,doneToday:1});
  });
  it("valida el título",()=>{
    expect(validateTask({title:"  "})).toMatch(/título/);
    expect(validateTask({title:"x".repeat(301)})).toMatch(/300/);
    expect(validateTask({title:"Llamar"})).toBeNull();
  });
});

describe("feed",()=>{
  const list=[item({id:"1",kind:"news",relevance:40}),item({id:"2",kind:"job",relevance:90}),item({id:"3",kind:"zzp",saved_at:"x",feed_date:"2026-12-04"}),
    item({id:"4",kind:"news",archived_at:"x"})];
  it("filtra y oculta archivados",()=>{
    expect(filterFeed(list,"todo").map(i=>i.id)).toEqual(["1","2","3"]);
    expect(filterFeed(list,"news").map(i=>i.id)).toEqual(["1"]);
    expect(filterFeed(list,"trabajo").map(i=>i.id)).toEqual(["2","3"]);
    expect(filterFeed(list,"guardados").map(i=>i.id)).toEqual(["3"]);
  });
  it("agrupa por día y relevancia",()=>{
    const g=groupFeedByDay(filterFeed(list,"todo"));
    expect(g.map(x=>x.day)).toEqual(["2026-12-05","2026-12-04"]);
    expect(g[0].items.map(i=>i.id)).toEqual(["2","1"]);
  });
  it("solo enlaces http(s)",()=>{
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("https://example.org/a")).toBe("https://example.org/a");
    expect(safeUrl("no es url")).toBeNull();
  });
});

describe("actividad",()=>{
  it("describe cambios de estado y publicaciones",()=>{
    const a:Activity={id:1,actor:"chatgpt",operation:"status",table_name:"hub_tasks",record_id:"r",changes:{status:["todo","done"]},request_ref:null,occurred_at:""};
    expect(describeActivity(a,new Map([["r","Llamar"]]))).toBe("cambió el estado de la tarea «Llamar» → Hecha");
    const p:Activity={...a,operation:"publish_run",table_name:"hub_agent_runs",changes:{new:3}};
    expect(describeActivity(p,new Map())).toBe("publicó en el feed: 3 nuevos");
  });
});

import {automationStatus,isReport,sectionOf,sourcesOf,taskFromItem} from "./desk";
describe("secciones",()=>{
  it("clasifica por kind, topic, tags y run_key",()=>{
    expect(sectionOf({kind:"report",topic:"empleo",tags:[],run_key:"employment-2026-12-04"})).toBe("radar");
    expect(sectionOf({kind:"job",topic:null,tags:[],run_key:null})).toBe("radar");
    expect(sectionOf({kind:"report",topic:"Negocio",tags:[],run_key:"business-2026-12-06"})).toBe("negocio");
    expect(sectionOf({kind:"news",topic:null,tags:["IA"],run_key:null})).toBe("negocio");
    expect(sectionOf({kind:"report",topic:"Carrera",tags:[],run_key:"career-2026-w49"})).toBe("carrera");
    expect(sectionOf({kind:"news",topic:"Logística NL",tags:["asml"],run_key:"news-2026-12-05"})).toBe("actualidad");
  });
  it("informe y fuentes",()=>{
    expect(isReport({kind:"report",body_md:null})).toBe(true);
    expect(sourcesOf({url:"https://a.org/x",body_md:"ver [b](https://b.org/y). y https://a.org/x"}).map(s=>s.host)).toEqual(["a.org","b.org"]);
  });
  it("tarea desde el feed sin duplicar",()=>{
    const t=taskFromItem({id:"abc",title:"Vacante",url:"https://x.org",kind:"report",topic:"empleo",tags:[],run_key:null});
    expect(t.dedupe_key).toBe("feed:abc");expect(t.project).toBe("Empleo");expect(t.details).toContain("https://x.org");
  });
  it("estado de automatizaciones",()=>{
    const now=new Date("2026-12-05T12:00:00Z");
    const s=automationStatus([
      {id:"1",actor:"chatgpt",operation:"feed_publish",run_key:"employment-2026-12-04",result:{new:1},created_at:"2026-12-04T07:00:00Z"},
      {id:"2",actor:"chatgpt",operation:"feed_publish",run_key:"employment-2026-12-05",result:{new:3},created_at:"2026-12-05T07:00:00Z"},
      {id:"3",actor:"chatgpt",operation:"feed_publish",run_key:"career-2026-w45",result:{new:0},created_at:"2026-11-02T07:00:00Z"}],now);
    expect(s.map(x=>[x.source,x.runs,x.late,x.newCount])).toEqual([["employment",2,false,3],["career",1,true,0]]);
  });
});

import {isStale} from "./desk";
describe("isStale",()=>{
  const now=new Date("2026-12-06T12:00:00Z");
  const base={assignee:"claude" as const,status:"todo" as const,archived_at:null,updated_at:"2026-12-05T11:00:00Z"};
  it("marca tareas de IA abiertas sin cambios en 24 h",()=>{expect(isStale(base,now)).toBe(true);expect(isStale({...base,assignee:"chatgpt",status:"waiting"},now)).toBe(true);});
  it("no marca las recientes, las hechas, las archivadas ni las de Renzo",()=>{
    expect(isStale({...base,updated_at:"2026-12-06T01:00:00Z"},now)).toBe(false);
    expect(isStale({...base,status:"done"},now)).toBe(false);
    expect(isStale({...base,archived_at:"2026-12-05T12:00:00Z"},now)).toBe(false);
    expect(isStale({...base,assignee:"renzo"},now)).toBe(false);
  });
});
