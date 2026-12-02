// My Finance · acceso a los registros ZZP en hub_records (domain "money", RLS por dueño, sin migraciones).
// Escrituras con control de versión (updated_at): si otro dispositivo cambió el registro, no se pisa.
import type {SupabaseClient} from "@supabase/supabase-js";
import type {BankTx} from "./knab";
import {DEFAULT_SETTINGS,type Expense,type HoursEntry,type Invoice,type Settings,type Timer} from "./zzp";

export const ZZP_TYPES=["zzp_settings","zzp_invoice","zzp_expense","zzp_hours","zzp_vat_filing","zzp_timer","zzp_bank_tx"] as const;
export type ZzpType=(typeof ZZP_TYPES)[number];
export type Row<P>={id:string;record_type:ZzpType;status:string|null;payload:P;updated_at:string;occurred_at:string};
export type VatFiling={quarter:string;filed_date:string;paid:boolean};
export type ZzpData={
  settings:Row<Settings>|null;
  invoices:Row<Invoice>[];
  expenses:Row<Expense>[];
  hours:Row<HoursEntry>[];
  filings:Row<VatFiling>[];
  timer:Row<Timer>|null;
  bank:Row<BankTx>[];
};
const COLS="id,record_type,status,payload,updated_at,occurred_at";

export async function loadZzp(client:SupabaseClient,uid:string):Promise<ZzpData>{
  if(!client?.from||!uid)throw Error("Inicia sesión para ver tus datos ZZP.");
  const rows:Row<unknown>[]=[];
  for(let from=0;;from+=1000){
    const {data,error}=await client.from("hub_records").select(COLS).eq("owner_id",uid).eq("domain","money")
      .in("record_type",ZZP_TYPES as unknown as string[]).order("occurred_at",{ascending:false}).range(from,from+999);
    if(error)throw Error("No se pudieron cargar los registros ZZP.");
    rows.push(...((data||[]) as Row<unknown>[]));
    if((data||[]).length<1000)break;
  }
  const live=rows.filter(r=>r.status!=="archived");
  const of=<P,>(t:ZzpType)=>live.filter(r=>r.record_type===t) as Row<P>[];
  const settingsRows=of<Settings>("zzp_settings");
  const settings=settingsRows[0]?{...settingsRows[0],payload:{...DEFAULT_SETTINGS,...settingsRows[0].payload}}:null;
  return{settings,invoices:of<Invoice>("zzp_invoice"),expenses:of<Expense>("zzp_expense"),hours:of<HoursEntry>("zzp_hours"),filings:of<VatFiling>("zzp_vat_filing"),timer:of<Timer>("zzp_timer")[0]||null,bank:of<BankTx>("zzp_bank_tx").sort((a,b)=>b.payload.date.localeCompare(a.payload.date))};
}

async function stableId(seed:string){
  if(!globalThis.crypto?.subtle)throw Error("Se necesita una conexión segura (HTTPS).");
  const b=new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",new TextEncoder().encode(seed)));
  b[6]=(b[6]!&15)|80;b[8]=(b[8]!&63)|128;
  const h=Array.from(b.slice(0,16),x=>x.toString(16).padStart(2,"0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}`;
}
async function requireOwner(client:SupabaseClient,uid:string){
  const {data,error}=await client.auth.getUser();
  if(error||data?.user?.id!==uid)throw Error("La sesión cambió. No se ha guardado nada.");
}
const titleOf=(type:ZzpType,p:any):string=>{
  if(type==="zzp_invoice")return `Factura ${p.number} · ${p.client?.name||""}`;
  if(type==="zzp_expense")return `Gasto ZZP · ${p.supplier}`;
  if(type==="zzp_hours")return `Horas ZZP · ${p.hours} h`;
  if(type==="zzp_vat_filing")return `BTW ${p.quarter} declarado`;
  if(type==="zzp_timer")return "Temporizador ZZP en marcha";
  return "Datos ZZP";
};
const dateOf=(type:ZzpType,p:any):string=>{
  if(type==="zzp_timer"&&p.started_at)return p.started_at;
  const d=type==="zzp_invoice"?p.issue_date:type==="zzp_vat_filing"?p.filed_date:p.date;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(d||""))?`${d}T12:00:00.000Z`:new Date().toISOString();
};

/** Crea (sin original) o actualiza (con original y su updated_at) un registro ZZP. */
export async function saveZzp<P extends object>(client:SupabaseClient,uid:string,type:ZzpType,payload:P,original?:Row<P>|null,opts:{id?:string;status?:string}={}){
  await requireOwner(client,uid);
  const now=new Date().toISOString();
  const fields={title:titleOf(type,payload).slice(0,500),payload,occurred_at:dateOf(type,payload),updated_at:now,status:opts.status??original?.status??"active"};
  if(original){
    const {data,error}=await client.from("hub_records").update(fields).eq("id",original.id).eq("owner_id",uid)
      .eq("domain","money").eq("record_type",type).eq("updated_at",original.updated_at).select(COLS).maybeSingle();
    if(error)throw Error("No se pudo guardar. Comprueba la conexión.");
    if(!data)throw Error("Este registro cambió en otro dispositivo. Actualiza y vuelve a intentarlo.");
    return data as Row<P>;
  }
  const id=opts.id||globalThis.crypto.randomUUID();
  const {data,error}=await client.from("hub_records").insert({id,owner_id:uid,domain:"money",record_type:type,source:"manual",requires_review:false,...fields})
    .select(COLS).single();
  if(error||!data)throw Error(type==="zzp_settings"?"Los datos ya se crearon en otro dispositivo. Actualiza.":"No se pudo guardar. Comprueba la conexión.");
  return data as Row<P>;
}
export async function saveSettings(client:SupabaseClient,uid:string,payload:Settings,original:Row<Settings>|null){
  return saveZzp(client,uid,"zzp_settings",payload,original,{id:original?undefined:await stableId(uid+":zzp-settings-v1")});
}
/** Marca un trimestre como declarado (un registro por trimestre, id estable: nunca se duplica). */
export async function markVatFiled(client:SupabaseClient,uid:string,filing:VatFiling,original:Row<VatFiling>|null){
  return saveZzp(client,uid,"zzp_vat_filing",filing,original,{id:original?undefined:await stableId(uid+":zzp-vat:"+filing.quarter)});
}
/** Borra un registro tuyo (gasto, horas, borrador de factura o marca de BTW). Comprueba la versión. */
export async function deleteZzp(client:SupabaseClient,uid:string,row:Row<unknown>){
  await requireOwner(client,uid);
  if(row.record_type==="zzp_invoice"&&(row.payload as Invoice).status!=="draft")
    throw Error("Una factura emitida no se borra: anúlala para conservar la serie.");
  const {data,error}=await client.from("hub_records").delete().eq("id",row.id).eq("owner_id",uid).eq("domain","money")
    .eq("record_type",row.record_type).eq("updated_at",row.updated_at).select("id");
  if(error||!Array.isArray(data)||data.length!==1)throw Error("El registro cambió o ya no existe. Actualiza.");
  return true;
}

/** Arranca el temporizador. Id estable por usuario: nunca puede haber dos en marcha. */
export async function startTimer(client:SupabaseClient,uid:string,timer:Timer){
  try{return await saveZzp(client,uid,"zzp_timer",timer,null,{id:await stableId(uid+":zzp-timer-v1")});}
  catch{throw Error("Ya hay un temporizador en marcha (quizá en otro dispositivo). Actualiza.");}
}
/** Para el temporizador: guarda las horas (id estable según el inicio, así un reintento no duplica) y lo borra. */
export async function stopTimer(client:SupabaseClient,uid:string,timer:Row<Timer>,entry:HoursEntry){
  const id=await stableId(uid+":zzp-hours-timer:"+timer.payload.started_at);
  try{await saveZzp(client,uid,"zzp_hours",entry,null,{id});}
  catch(e){
    // Si ya existe (reintento tras un fallo de red), seguimos y solo quitamos el temporizador.
    const {data}=await client.from("hub_records").select("id").eq("id",id).eq("owner_id",uid).maybeSingle();
    if(!data)throw e;
  }
  await deleteZzp(client,uid,timer as Row<unknown>);
}

/** Importa movimientos de Knab. Id estable por movimiento: reimportar el mismo periodo no duplica nada. */
export async function importKnab(client:SupabaseClient,uid:string,rows:BankTx[]){
  await requireOwner(client,uid);
  let inserted=0;
  for(let i=0;i<rows.length;i+=200){
    const batch=await Promise.all(rows.slice(i,i+200).map(async r=>({id:await stableId(uid+":knab:"+r.key),owner_id:uid,domain:"money",record_type:"zzp_bank_tx",
      source:"import",requires_review:false,status:"active",title:`Knab · ${r.counterparty||r.description||"movimiento"}`.slice(0,500),
      occurred_at:`${r.date}T12:00:00.000Z`,payload:r})));
    const {data,error}=await client.from("hub_records").upsert(batch,{onConflict:"id",ignoreDuplicates:true}).select("id");
    if(error)throw Error(`No se pudo guardar el extracto (se guardaron ${inserted} movimientos nuevos antes del fallo). Vuelve a importarlo: no se duplicará nada.`);
    inserted+=(data||[]).length;
  }
  return {inserted,skipped:rows.length-inserted};
}
