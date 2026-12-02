// Avisos push de My Finance. Usa la misma función push-notify y la misma tabla que Rise, pero el dispositivo se guarda
// con la etiqueta "My Finance · …": así recibe solo los avisos de My Finance y los de Rise no le llegan.
import type {SupabaseClient} from "@supabase/supabase-js";
import {pushSupport,b64uToBytes,deviceLabel,subscriptionRow} from "@/lib/push-client.mjs";
export {pushSupport};
export const LABEL_PREFIX="My Finance";

async function publicKey(client:SupabaseClient){
  const {data,error}=await client.functions.invoke("push-notify",{method:"GET"});
  if(error||!data?.publicKey)throw Error("No se pudo preparar el servidor de avisos.");
  return data.publicKey as string;
}
export async function registerWorker(){
  if(!("serviceWorker" in navigator))return null;
  try{return await navigator.serviceWorker.register("/sw.js",{scope:"/"});}catch{return null;}
}
export async function enablePush(client:SupabaseClient){
  const s=pushSupport();
  if(!s.supported)throw Error("Este navegador no admite avisos.");
  if(s.needsInstall)throw Error("En iPhone, primero añade My Finance a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y ábrela desde allí.");
  const perm=await Notification.requestPermission();
  if(perm!=="granted")throw Error(perm==="denied"?"Has bloqueado los avisos. Actívalos en Ajustes del iPhone › Notificaciones › My Finance.":"No se concedió el permiso.");
  await registerWorker();
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uToBytes(await publicKey(client)) as Uint8Array<ArrayBuffer>});
  const row=subscriptionRow(sub,`${LABEL_PREFIX} · ${deviceLabel()}`);
  const {error}=await client.from("push_subscriptions").insert(row);
  if(error&&error.code!=="23505")throw Error("No se pudo guardar este dispositivo.");
  return row;
}
export async function disablePush(client:SupabaseClient){
  const reg=await navigator.serviceWorker.getRegistration();
  const sub=await reg?.pushManager.getSubscription();
  if(sub){await client.from("push_subscriptions").delete().eq("endpoint",sub.endpoint);await sub.unsubscribe();}
}
export async function thisDeviceEnabled(client:SupabaseClient){
  if(!pushSupport().supported)return false;
  const reg=await navigator.serviceWorker.getRegistration();
  const sub=await reg?.pushManager.getSubscription();
  if(!sub)return false;
  const {data}=await client.from("push_subscriptions").select("id,label").eq("endpoint",sub.endpoint).maybeSingle();
  return !!data&&String(data.label||"").startsWith(LABEL_PREFIX);
}
export async function sendTest(client:SupabaseClient){
  const {data,error}=await client.functions.invoke("push-notify",{body:{action:"test",app:"my-finance"}});
  if(error)throw Error("No se pudo enviar la prueba.");
  if(!data?.delivered)throw Error("El servicio de avisos no aceptó el envío. Desactiva y vuelve a activar.");
}
