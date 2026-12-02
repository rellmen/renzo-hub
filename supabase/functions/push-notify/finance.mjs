// My Finance · qué avisar (02-12-2026, petición de Renzo). Puro (sin red ni base de datos): se prueba en Node y se usa en Deno.
// Solo llega a los dispositivos activados desde My Finance (label "My Finance · …"); los de Rise siguen igual.
// Cada aviso tiene una clave en push_private.sent, así no se repite.
//  · BTW: trimestre cerrado sin marcar como declarado, a 14, 7, 3, 1 y 0 días del plazo (último día del mes siguiente).
//  · Nómina: los miércoles (día de cobro de SD Worx), recordatorio para subirla.
//  · Temporizador ZZP: si lleva más de 10 h en marcha (¿se te olvidó pararlo?).
//  · Facturas: la primera vez que una factura enviada pasa su vencimiento sin cobrar.
export const FIN_PREFIX="My Finance";
export const isFinanceSub=s=>String(s?.label||"").startsWith(FIN_PREFIX);
const short=(s,n=150)=>{const t=String(s??"").replace(/\s+/g," ").trim();return t.length>n?t.slice(0,n-1)+"…":t;};
const eur=v=>`${Number(v).toFixed(2).replace(".",",")} €`;
const r2=v=>Math.round(Number((Number(v||0)*100).toFixed(6)))/100;
const days=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);
export const DEFAULT_PREFS={btw:true,payday:true,timer:true,invoices:true};
const prefsOf=s=>({...DEFAULT_PREFS,...(s?.notify||{})});

export function quarterOf(iso){return {year:Number(iso.slice(0,4)),q:Math.floor((Number(iso.slice(5,7))-1)/3)+1};}
export function quarterEnd({year,q}){return new Date(Date.UTC(year,q*3,0)).toISOString().slice(0,10);}
export function quarterDeadline({year,q}){return new Date(Date.UTC(year,q*3+1,0)).toISOString().slice(0,10);}
const prevQ=({year,q})=>q===1?{year:year-1,q:4}:{year,q:q-1};
const invTotal=i=>{const net=r2((i.lines||[]).reduce((s,l)=>s+r2((Number(l.quantity)||0)*(Number(l.price)||0)),0));return r2(net+r2(net*(Number(i.vat_rate)||0)/100));};
const invVat=i=>{const net=r2((i.lines||[]).reduce((s,l)=>s+r2((Number(l.quantity)||0)*(Number(l.price)||0)),0));return r2(net*(Number(i.vat_rate)||0)/100);};

// data: {settings, invoices:[payload], expenses:[payload], filings:[quarter], timer:{started_at}|null}
// today: AAAA-MM-DD en Ámsterdam · weekday: 0=domingo · nowMs: instante actual.
export function financeNotices(data,{today,weekday,nowMs,mode},already=new Set()){
 const p=prefsOf(data.settings);
 const out=[];
 const add=(key,title,body,url)=>{if(!already.has(key))out.push({key,keys:[key],title,body:short(body),url,tag:key.split(":")[0]});};
 if(mode==="digest"){
  if(p.btw&&data.settings){
   // El trimestre anterior (ya cerrado) es el que tiene plazo abierto.
   const q=prevQ(quarterOf(today)),key=`${q.year}-Q${q.q}`;
   const dl=quarterDeadline(q),left=days(today,dl);
   if(!(data.filings||[]).includes(key)&&[14,7,3,1,0].includes(left)){
    const start=`${q.year}-${String((q.q-1)*3+1).padStart(2,"0")}-01`,end=quarterEnd(q);
    const inQ=d=>d>=start&&d<=end;
    const out1=(data.invoices||[]).filter(i=>i.status!=="draft"&&i.status!=="cancelled"&&inQ(i.issue_date)).reduce((s,i)=>s+invVat(i),0);
    const in1=(data.expenses||[]).filter(e=>inQ(e.date)).reduce((s,e)=>s+(Number(e.vat_amount)||0),0);
    const pay=r2(out1-in1);
    add(`fin-btw:${key}:${left}`,left===0?`Hoy termina el plazo del BTW T${q.q}`:`BTW T${q.q}: quedan ${left} ${left===1?"día":"días"}`,
     `${pay>=0?"A pagar":"A devolver"} ${eur(Math.abs(pay))}. Declara en Mijn Belastingdienst Zakelijk y márcalo en My Finance.`,"/zzp?t=btw");
   }
  }
  if(p.payday&&weekday===3)add(`fin-payday:${today}`,"Hoy cobras de SD Worx","Cuando llegue la nómina, súbela para ver el acumulado del mes.","/ingresos?t=subir");
 }
 if(p.invoices){
  for(const i of data.invoices||[]){
   if(i.status==="sent"&&i.due_date&&i.due_date<today)
    add(`fin-overdue:${i.number}`,`Factura vencida: ${i.number}`,`${i.client?.name||"Cliente"} · ${eur(invTotal(i))} · vencía el ${i.due_date.slice(8,10)}/${i.due_date.slice(5,7)}.`,"/zzp?t=facturas");
  }
 }
 if(p.timer&&data.timer?.started_at){
  const h=(nowMs-Date.parse(data.timer.started_at))/36e5;
  if(h>=10)add(`fin-timer:${data.timer.started_at}`,"El temporizador sigue en marcha",`Lleva ${Math.floor(h)} h. Si se te olvidó pararlo, termina y corrige la hora de fin.`,"/zzp?t=horas");
 }
 return out;
}
