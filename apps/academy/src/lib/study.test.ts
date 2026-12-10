import {describe,expect,it} from "vitest";
import {backendEnvironmentForHost,verifyNocturneBackendIsolation,SUPABASE_PRODUCTION_URL,SUPABASE_STAGING_URL} from "@/lib/nocturne-environment.mjs";
import {CATALOG} from "@/lib/academy/content";
import {clock,linkFor,pace,routeCourses,studyDays,uocLessonMinutes,weeklyHistory,type StudySession} from "./study";

const key="sb_publishable_xxxxxxxxxxxxxxxxxxxx";
const firstLesson=CATALOG.courses.find(c=>c.slug==="matematicas")!.modules[0]!.lessons.find(l=>l.has_content)!;
const s=(started:string,minutes:number,lesson:string|null=firstLesson.id):StudySession=>({id:started,lesson_id:lesson,course:"matematicas",started_at:started,ended_at:started,minutes});
// Miércoles 2 dic 2026 a mediodía (semana del lunes 30 nov al domingo 6 dic).
const NOW=new Date(2026,11,2,12,0,0);

describe("aislamiento de entornos de Rise Academy",()=>{
  it("producción solo en sus dominios; cualquier preview es staging",()=>{
    expect(backendEnvironmentForHost("rise-academy-five.vercel.app")).toBe("production");
    // rise-academy.vercel.app es de otra cuenta: nunca producción (cae en el patrón de previews o en nada).
    expect(backendEnvironmentForHost("rise-academy.vercel.app")).not.toBe("production");
    expect(backendEnvironmentForHost("rise-academy-renzojesus99-1996.vercel.app")).toBe("production");
    expect(backendEnvironmentForHost("rise-academy-git-feature-x-renzojesus99-1996.vercel.app")).toBe("staging");
    expect(backendEnvironmentForHost("rise-academy-abc123-renzojesus99-1996.vercel.app")).toBe("staging");
  });
  it("una preview no puede conectarse a producción, ni producción a staging",()=>{
    expect(()=>verifyNocturneBackendIsolation({supabaseUrl:SUPABASE_PRODUCTION_URL,publishableKey:key},{hostname:"rise-academy-git-x-renzojesus99-1996.vercel.app"})).toThrow();
    expect(()=>verifyNocturneBackendIsolation({supabaseUrl:SUPABASE_STAGING_URL,publishableKey:key},{hostname:"rise-academy-five.vercel.app"})).toThrow();
  });
});

describe("ruta +25 y enlaces",()=>{
  it("Economía es la segunda específica por defecto y Física solo si se elige",()=>{
    expect(routeCourses()).toEqual(["matematicas","economia","catalan","castellano","comentario","ingles"]);
    expect(routeCourses("fisica")).toContain("fisica");
    expect(routeCourses("fisica")).not.toContain("economia");
  });
  it("los pasos del motor de Rise abren la pantalla correcta de la app",()=>{
    expect(linkFor("/academia",{leccion:"m01-l01"})).toBe("/leccion/m01-l01");
    expect(linkFor("/aprender",{idioma:"en"})).toBe("/repasar?idioma=en");
    expect(linkFor("/aprender",{})).toBe("/repasar?idioma=nl");
    expect(linkFor("/academia",{leccion:"../x"})).toBe("/estudiar");
  });
});

describe("minutos de la semana",()=>{
  it("sin fuentes no inventa cero",()=>{
    expect(uocLessonMinutes({sessions:null,progress:[],now:NOW})).toEqual({measured:null,estimated:null});
    expect(weeklyHistory(null,null)).toBeNull();
  });
  it("lo medido manda; la estimación solo cubre lecciones completadas sin sesión medida",()=>{
    const progress=[{lesson_id:firstLesson.id,status:"completed" as const,revision:1,completed_at:"2026-12-01T10:00:00Z"}];
    const measured=uocLessonMinutes({sessions:[s("2026-12-01T09:00:00Z",18)],progress,now:NOW});
    expect(measured).toEqual({measured:18,estimated:0});
    const estimated=uocLessonMinutes({sessions:[],progress,now:NOW});
    expect(estimated.measured).toBe(0);
    expect(estimated.estimated).toBe(firstLesson.estimated_minutes);
  });
  it("ignora sesiones de otras semanas y valores absurdos",()=>{
    const r=uocLessonMinutes({sessions:[s("2026-11-20T09:00:00Z",40),s("2026-12-02T09:00:00Z",-5),s("2026-12-02T10:00:00Z",9999)],progress:[],now:NOW});
    expect(r.measured).toBe(600);
  });
  it("historial de 12 semanas con la actual al final",()=>{
    const h=weeklyHistory([s("2026-12-01T09:00:00Z",25)],[{kind:"learning",date:"2026-11-24",minutes:15}],12,NOW)!;
    expect(h).toHaveLength(12);
    expect(h.at(-1)).toEqual({start:"2026-11-30",minutes:25});
    expect(h.at(-2)).toEqual({start:"2026-11-23",minutes:15});
  });
});

describe("días con estudio",()=>{
  it("marca lunes a domingo, hoy y futuro",()=>{
    const d=studyDays({sessions:[s("2026-11-30T09:00:00Z",10)],entries:[{kind:"learning",date:"2026-12-02"}],now:NOW});
    expect(d.map(x=>x.day)).toEqual(["2026-11-30","2026-12-01","2026-12-02","2026-12-03","2026-12-04","2026-12-05","2026-12-06"]);
    expect(d.filter(x=>x.studied).map(x=>x.day)).toEqual(["2026-11-30","2026-12-02"]);
    expect(d.find(x=>x.today)?.day).toBe("2026-12-02");
    expect(d.filter(x=>x.future)).toHaveLength(4);
  });
});

describe("ritmo hasta el examen",()=>{
  it("lecciones que faltan entre semanas que quedan",()=>{
    const p=pace([],"economia",NOW)!;
    expect(p.done).toBe(0);
    expect(p.left).toBe(p.total);
    expect(p.total).toBeGreaterThan(90);
    expect(p.perWeek).toBe(Math.ceil(p.left/(p.days/7)));
  });
  it("sin progreso cargado o con el examen pasado devuelve null",()=>{
    expect(pace(null,"economia",NOW)).toBeNull();
    expect(pace([],"economia",new Date(2027,5,1))).toBeNull();
  });
});

it("reloj del modo foco",()=>{
  expect(clock(0)).toBe("00:00");expect(clock(65)).toBe("01:05");expect(clock(3725)).toBe("1:02:05");
});
