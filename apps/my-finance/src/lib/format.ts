// Formato de importes y fechas en español, zona horaria de Renzo (Europe/Amsterdam).
const eur0=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",maximumFractionDigits:0});
const eur2=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2});
export const euro=(v:number|null|undefined,cents=true)=>typeof v==="number"&&Number.isFinite(v)?(cents?eur2:eur0).format(v):"—";
export const euroShort=(v:number)=>Math.abs(v)>=1000?`${(v/1000).toLocaleString("es-ES",{maximumFractionDigits:1})}k`:`${Math.round(v)}`;
export const pct=(v:number|null|undefined)=>typeof v==="number"&&Number.isFinite(v)?`${v} %`:"—";
const MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const MES3=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
export const monthLong=(m:string)=>{const [y,mo]=m.split("-").map(Number);return y&&mo?`${MESES[mo-1]} ${y}`:m;};
export const monthShort=(m:string)=>{const [,mo]=m.split("-").map(Number);return mo?MES3[mo-1]!:m;};
export const dayShort=(d:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||""));return m?`${Number(m[3])} ${MES3[Number(m[2])-1]}`:String(d||"");};
export const dayLong=(d:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(d||""));return m?`${Number(m[3])} ${MES3[Number(m[2])-1]} ${m[1]}`:String(d||"");};
/** Fecha de hoy en Ámsterdam (YYYY-MM-DD), no la del servidor ni UTC. */
export function todayAms(at=new Date()){
  const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(at);
  const g=(t:string)=>p.find(x=>x.type===t)?.value||"";
  return `${g("year")}-${g("month")}-${g("day")}`;
}
export const daysUntil=(from:string,to:string)=>Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/864e5);
export function lastMonths(endMonth:string,n:number){
  const [y,m]=endMonth.split("-").map(Number);const out:string[]=[];
  for(let k=n-1;k>=0;k--){const d=new Date(Date.UTC(y!,m!-1-k,1));out.push(d.toISOString().slice(0,7));}
  return out;
}
export const cn=(...xs:(string|false|null|undefined)[])=>xs.filter(Boolean).join(" ");
