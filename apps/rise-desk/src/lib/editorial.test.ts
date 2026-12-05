import {describe,expect,it} from "vitest";
import {actionKey,actionsOf,articleSources,buildEdition,categoryOf,editionDate,editionDays,isNotionUrl,longDate,monthGrid,
  msUntilNextEdition,readingMinutes,scheduleFor,shiftMonth,sourceUrl,type EdItem} from "./editorial";

let n=0;
const it_=(o:Partial<EdItem>):EdItem=>({id:`i${++n}`,kind:"news",title:"Título",summary:null,body_md:null,url:null,source_name:null,topic:null,tags:[],
  relevance:null,published_at:null,feed_date:"2026-12-05",run_key:null,created_by:"chatgpt",read_at:null,saved_at:null,archived_at:null,
  created_at:"2026-12-05T08:00:00Z",version:1,...o});
const long="Palabra ".repeat(700);

describe("fecha editorial en Europe/Amsterdam",()=>{
  it("cambia de edición a medianoche de Amsterdam, no de UTC",()=>{
    expect(editionDate(new Date("2026-12-05T22:59:00Z"))).toBe("2026-12-05");   // 23:59 en Amsterdam
    expect(editionDate(new Date("2026-12-05T23:00:30Z"))).toBe("2026-12-06");   // 00:00:30 en Amsterdam
    expect(editionDate(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");   // verano, UTC+2
  });
  it("programa el cambio para la próxima medianoche",()=>{
    expect(msUntilNextEdition(new Date("2026-12-05T22:59:00Z"))).toBe(60_000);
    expect(msUntilNextEdition(new Date("2026-12-05T23:00:00Z"))).toBe(24*3600_000);
  });
  it("fecha larga en español",()=>{expect(longDate("2026-12-05")).toBe("sábado, 5 de diciembre de 2026");});
});

describe("categorías",()=>{
  it("usa topic exacto, alias y lo ya publicado por ChatGPT",()=>{
    expect(categoryOf(it_({topic:"inteligencia-profesional"}))).toBe("inteligencia-profesional");
    expect(categoryOf(it_({kind:"report",topic:"Negocio",run_key:"business-ai-2026-12-05"}))).toBe("negocios-ia");
    expect(categoryOf(it_({kind:"report",topic:"empleo",run_key:"employment-2026-12-05"}))).toBe("empleo");
    expect(categoryOf(it_({kind:"zzp",topic:"zzp"}))).toBe("zzp");
    expect(categoryOf(it_({kind:"report",run_key:"followup-2026-12-07"}))).toBe("seguimiento");
    expect(categoryOf(it_({kind:"report",topic:"investigacion"}))).toBe("investigacion");
    expect(categoryOf(it_({kind:"news",topic:"Logística NL"}))).toBe("actualidad");
  });
});

describe("edición del día",()=>{
  const today="2026-12-05";
  const rep=it_({kind:"report",topic:"empleo",run_key:"employment-2026-12-05",title:"Radar de empleo",body_md:`${long}\n\n## Acciones recomendadas\n- Aplicar a Thermo Fisher\n- **Actualizar** el CV\n\n## Fuentes\n- https://example.com/a`,relevance:70});
  const opp=it_({kind:"job",topic:"empleo",run_key:"employment-2026-12-05",title:"Thermo Fisher"});
  const zzp=it_({kind:"report",topic:"zzp",run_key:"zzp-2026-12-05",title:"Radar ZZP",body_md:long,relevance:90});
  const loose=it_({kind:"zzp",topic:"zzp",run_key:"manual-1",title:"Oportunidad suelta"});
  const yesterday=it_({kind:"report",topic:"empleo",feed_date:"2026-12-04",body_md:long});
  const test=it_({kind:"note",topic:"integracion",tags:["prueba-tecnica"]});
  const archived=it_({kind:"news",archived_at:"2026-12-05T09:00:00Z"});
  const e=buildEdition([rep,opp,zzp,loose,yesterday,test,archived],today);
  it("solo trae lo de hoy: nada de ayer, ni archivado, ni pruebas técnicas",()=>{
    expect(e.items.map(i=>i.id).sort()).toEqual([rep.id,opp.id,zzp.id,loose.id].sort());
  });
  it("destaca el más relevante y no lo repite en su sección",()=>{
    expect(e.featured?.id).toBe(zzp.id);
    expect(e.sections.flatMap(s=>[...s.articles,...s.briefs,...s.opportunities]).map(i=>i.id)).not.toContain(zzp.id);
  });
  it("las oportunidades del informe van dentro del artículo, no sueltas en portada",()=>{
    expect(e.attached.get(rep.id)?.map(i=>i.id)).toEqual([opp.id]);
    const empleo=e.sections.find(s=>s.category==="empleo")!;
    expect(empleo.articles.map(i=>i.id)).toEqual([rep.id]);expect(empleo.opportunities).toEqual([]);
    expect(e.sections.find(s=>s.category==="zzp")!.opportunities.map(i=>i.id)).toEqual([loose.id]);
  });
  it("no crea secciones vacías",()=>{expect(e.sections.map(s=>s.category)).toEqual(["empleo","zzp"]);});
  it("edición vacía: nunca se rellena con días anteriores",()=>{
    const empty=buildEdition([yesterday],today);
    expect(empty.items).toEqual([]);expect(empty.featured).toBeNull();expect(empty.sections).toEqual([]);expect(empty.minutes).toBe(0);
  });
  it("cuenta informes, minutos y no leídos",()=>{
    expect(e.reports).toBe(2);expect(e.minutes).toBeGreaterThanOrEqual(6);expect(e.unread).toBe(4);
  });
  it("prioridades del día desde «Acciones recomendadas», máximo 3 y sin duplicados",()=>{
    expect(e.priorities.map(p=>p.text)).toEqual(["Aplicar a Thermo Fisher","Actualizar el CV"]);
    expect(e.priorities[0].key).toBe(actionKey(rep.id,"Aplicar a Thermo Fisher"));
    expect(actionKey(rep.id,"aplicar a thermo fisher")).toBe(e.priorities[0].key);
  });
});

describe("lectura y fuentes",()=>{
  it("acciones con listas numeradas y casillas",()=>{
    expect(actionsOf("# Informe\n## Próximos pasos\n1. Llamar a SD Worx\n2) [ ] Enviar CV a [VIA](https://via.nl)\n## Otra\n- no")).toEqual(["Llamar a SD Worx","Enviar CV a VIA"]);
  });
  it("Notion nunca es fuente ni acceso de lectura",()=>{
    expect(isNotionUrl("https://app.notion.com/p/42c5")).toBe(true);
    expect(isNotionUrl("https://www.notion.so/x")).toBe(true);
    expect(isNotionUrl("https://example.com/notion.so")).toBe(false);
    expect(sourceUrl({url:"https://app.notion.com/p/1"})).toBeNull();
    expect(articleSources({url:"https://app.notion.com/p/1",body_md:"Ver https://cbs.nl/x. y https://renzo.notion.site/a"}).map(s=>s.host)).toEqual(["cbs.nl"]);
  });
  it("minutos de lectura",()=>{expect(readingMinutes(0)).toBe(1);expect(readingMinutes(1100)).toBe(5);});
});

describe("calendario editorial",()=>{
  const sat="2026-12-05";
  it("según el día: el sábado toca Negocios e IA, no Seguimiento ni Inteligencia profesional",()=>{
    const ids=scheduleFor(sat,[],[],new Date("2026-12-05T06:00:00Z")).map(s=>s.slot.id);
    expect(ids).toEqual(["empleo","zzp","freelance","negocios"]);
    expect(scheduleFor("2026-12-07",[],[],new Date("2026-12-07T06:00:00Z")).map(s=>s.slot.id)).toEqual(["empleo","zzp","freelance","seguimiento","carrera"]);
  });
  it("pendiente antes de la hora y durante el margen; retrasada después; publicada si hay informe",()=>{
    const at=(utc:string,items:EdItem[]=[])=>Object.fromEntries(scheduleFor(sat,items,[],new Date(utc)).map(s=>[s.slot.id,s.state]));
    expect(at("2026-12-05T06:00:00Z").empleo).toBe("pendiente");       // 07:00
    expect(at("2026-12-05T09:30:00Z").empleo).toBe("pendiente");       // 10:30, dentro del margen
    expect(at("2026-12-05T10:30:00Z").empleo).toBe("retrasada");       // 11:30
    expect(at("2026-12-05T10:30:00Z",[it_({kind:"report",topic:"empleo",run_key:"employment-2026-12-05",body_md:long})]).empleo).toBe("publicada");
  });
  it("error solo con evidencia de una ejecución fallida",()=>{
    const s=scheduleFor(sat,[],[{run_key:"zzp-2026-12-05",result:{status:"error"},created_at:"2026-12-05T08:00:00Z"}],new Date("2026-12-05T08:30:00Z"));
    expect(s.find(x=>x.slot.id==="zzp")!.state).toBe("error");
    expect(s.find(x=>x.slot.id==="empleo")!.state).toBe("pendiente");
  });
});

describe("hemeroteca",()=>{
  it("agrupa por día sin archivados ni pruebas",()=>{
    const d=editionDays([it_({feed_date:"2026-12-04",saved_at:"x"}),it_({feed_date:"2026-12-04",kind:"report",read_at:"x"}),it_({feed_date:"2026-12-05",archived_at:"x"}),it_({feed_date:"2026-12-03",tags:["prueba-tecnica"]})]);
    expect(d).toEqual([{date:"2026-12-04",items:2,articles:1,unread:1,saved:1}]);
  });
  it("calendario de diciembre 2026 empieza en martes",()=>{
    const g=monthGrid("2026-12");expect(g[0]).toEqual([null,"2026-12-01","2026-12-02","2026-12-03","2026-12-04","2026-12-05","2026-12-06"]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);expect(shiftMonth("2026-12",1)).toBe("2027-01");expect(shiftMonth("2026-01",-1)).toBe("2025-12");
  });
});
