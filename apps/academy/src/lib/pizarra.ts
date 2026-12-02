// Pizarra por lección: trazos a mano (vectores), fórmulas, texto y cuentas.
// Se guarda en hub_records (domain "learning", record_type "scratchpad"), un registro por lección con id
// determinista (mismo usuario + misma lección = mismo id), así dos dispositivos no crean duplicados. Sin migraciones.
import type {SupabaseClient} from "@supabase/supabase-js";

export type Tool="pen"|"eraser";
/** Un trazo: color, grosor y puntos en coordenadas de la hoja (0..W × 0..H) aplanados [x0,y0,x1,y1…]. */
export type Stroke={c:string;w:number;e?:1;p:number[]};
export type Page={strokes:Stroke[]};
export type CalcLine={expr:string;result:string};
export type PizarraData={v:1;pages:Page[];formulas:string[];text:string;calc:CalcLine[]};

export const SHEET_W=1000,SHEET_H=1400;
export const MAX_PAGES=10;
const MAX_POINTS=120000; // ≈ 1 MB de JSON como mucho

export type Mode="mano"|"formulas"|"texto"|"calc";
export const MODES_BY_COURSE:Record<string,Mode[]>={
  matematicas:["mano","formulas"],fisica:["mano","formulas"],
  economia:["mano","calc"],
  castellano:["texto","mano"],catalan:["texto","mano"],comentario:["texto","mano"],ingles:["texto","mano"],
};
export const MODE_LABEL:Record<Mode,string>={mano:"A mano",formulas:"Fórmulas",texto:"Texto",calc:"Calculadora"};
export function modesFor(course:string|null|undefined):Mode[]{return MODES_BY_COURSE[String(course||"")]||["mano","texto"];}
/** Fondo de la hoja: cuadrícula para números, renglones para lengua. */
export function paperFor(course:string|null|undefined):"grid"|"lines"{
  return ["matematicas","fisica","economia"].includes(String(course||""))?"grid":"lines";
}

export const emptyPizarra=():PizarraData=>({v:1,pages:[{strokes:[]}],formulas:[""],text:"",calc:[]});

/** Quita puntos casi repetidos (distancia < minDist) y redondea a 1 decimal: trazos ligeros sin perder forma. */
export function simplify(points:number[],minDist=1.5):number[]{
  if(points.length<4)return points.map(n=>Math.round(n*10)/10);
  const out=[Math.round(points[0]!*10)/10,Math.round(points[1]!*10)/10];
  for(let i=2;i<points.length-2;i+=2){
    const x=points[i]!,y=points[i+1]!;
    const dx=x-out[out.length-2]!,dy=y-out[out.length-1]!;
    if(dx*dx+dy*dy>=minDist*minDist)out.push(Math.round(x*10)/10,Math.round(y*10)/10);
  }
  out.push(Math.round(points[points.length-2]!*10)/10,Math.round(points[points.length-1]!*10)/10);
  return out;
}

export function countPoints(d:PizarraData){return d.pages.reduce((a,p)=>a+p.strokes.reduce((b,s)=>b+s.p.length/2,0),0);}
export function canAddPoints(d:PizarraData,n:number){return countPoints(d)+n<=MAX_POINTS;}

/** Valida y limpia lo que venga de la base de datos (nunca confiar en la forma guardada). */
export function sanitize(raw:unknown):PizarraData{
  const d=emptyPizarra();
  if(!raw||typeof raw!=="object")return d;
  const r=raw as Partial<PizarraData>;
  const num=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)?n:null;
  if(Array.isArray(r.pages)&&r.pages.length){
    d.pages=r.pages.slice(0,MAX_PAGES).map(pg=>({strokes:(Array.isArray(pg?.strokes)?pg.strokes:[]).flatMap(s=>{
      if(!s||!Array.isArray(s.p))return [];
      const p=s.p.map(num).filter((n):n is number=>n!==null);
      if(p.length<2||p.length%2)return [];
      const c=typeof s.c==="string"&&/^#[0-9a-f]{6}$/i.test(s.c)?s.c:"#f4f1ea";
      const w=Math.min(40,Math.max(1,num(s.w)??3));
      return [{c,w,...(s.e?{e:1 as const}:{}),p}];
    })}));
  }
  if(Array.isArray(r.formulas))d.formulas=r.formulas.filter(f=>typeof f==="string").slice(0,200).map(f=>f.slice(0,2000));
  if(!d.formulas.length)d.formulas=[""];
  if(typeof r.text==="string")d.text=r.text.slice(0,50000);
  if(Array.isArray(r.calc))d.calc=r.calc.filter(l=>l&&typeof l.expr==="string"&&typeof l.result==="string").slice(-100).map(l=>({expr:l.expr.slice(0,500),result:l.result.slice(0,60)}));
  return d;
}

/** UUID determinista (formato v5) a partir de usuario + lección. */
export async function pizarraId(uid:string,lessonId:string){
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`rise-academy:scratchpad:${uid}:${lessonId}`))).slice(0,16);
  bytes[6]=(bytes[6]!&0x0f)|0x50;bytes[8]=(bytes[8]!&0x3f)|0x80;
  const h=[...bytes].map(b=>b.toString(16).padStart(2,"0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

export async function loadPizarra(client:SupabaseClient,uid:string,lessonId:string):Promise<PizarraData>{
  const id=await pizarraId(uid,lessonId);
  const {data,error}=await client.from("hub_records").select("payload").eq("id",id).eq("owner_id",uid).maybeSingle();
  if(error)throw Error("No se pudo cargar tu pizarra.");
  return sanitize((data?.payload as {pizarra?:unknown}|undefined)?.pizarra);
}

export async function savePizarra(client:SupabaseClient,uid:string,lesson:{id:string;course:string;title:string},d:PizarraData){
  const id=await pizarraId(uid,lesson.id);
  const {error}=await client.from("hub_records").upsert({
    id,owner_id:uid,domain:"learning",record_type:"scratchpad",title:`Pizarra · ${lesson.title}`.slice(0,200),status:"active",
    occurred_at:new Date().toISOString(),source:"manual",
    payload:{lesson_id:lesson.id,course:lesson.course,app:"rise-academy",pizarra:d},
  },{onConflict:"id"});
  if(error)throw Error("No se pudo guardar la pizarra.");
}
