// Modo sin conexión de My Finance.
// - Guarda en este dispositivo la última copia de las consultas de lectura (solo datos JSON simples).
// - Recuerda qué cuenta la guardó para poder enseñarla sin red, en solo lectura.
// - Al cerrar sesión o cambiar de cuenta se borra todo.
import {createContext,useContext,useEffect,useState} from "react";
import type {Query} from "@tanstack/react-query";
import {createSyncStoragePersister} from "@tanstack/query-sync-storage-persister";

export const CACHE_KEY="my-finance-offline-v1";
const UID_KEY="my-finance-offline-uid";
export const CACHE_MAX_AGE=14*24*3600e3;
/** Consultas que se guardan para verlas sin conexión. Nada de estados de servidor ni fotos. */
export const OFFLINE_KEYS=new Set(["money-real","gastos-bank","payroll-overview","zzp"]);

const safe={
  getItem:(k:string)=>{try{return localStorage.getItem(k);}catch{return null;}},
  setItem:(k:string,v:string)=>{try{localStorage.setItem(k,v);}catch{/* lleno o bloqueado: seguimos sin copia */}},
  removeItem:(k:string)=>{try{localStorage.removeItem(k);}catch{/* nada */}},
};
export const persister=createSyncStoragePersister({storage:safe,key:CACHE_KEY,throttleTime:1000});

/** true si el valor se puede guardar como JSON sin perder nada (sin funciones, fechas, Map, Blob…). */
export function isPlainJson(v:unknown,depth=0):boolean{
  if(depth>40)return false;
  if(v===null)return true;
  const t=typeof v;
  if(t==="string"||t==="boolean")return true;
  if(t==="number")return Number.isFinite(v as number);
  if(t!=="object")return false;
  if(Array.isArray(v))return v.every(x=>isPlainJson(x,depth+1));
  const proto=Object.getPrototypeOf(v);
  if(proto!==Object.prototype&&proto!==null)return false;
  return Object.values(v as Record<string,unknown>).every(x=>x===undefined||isPlainJson(x,depth+1));
}
export function shouldPersist(q:Pick<Query,"queryKey"|"state">):boolean{
  const head=q.queryKey[0];
  return q.state.status==="success"&&typeof head==="string"&&OFFLINE_KEYS.has(head)&&isPlainJson(q.state.data);
}

export const offlineUid={
  get:()=>safe.getItem(UID_KEY)||"",
  set:(uid:string)=>{if(uid)safe.setItem(UID_KEY,uid);},
  clear:()=>{safe.removeItem(UID_KEY);safe.removeItem(CACHE_KEY);},
};
export const hasOfflineCopy=()=>!!offlineUid.get()&&!!safe.getItem(CACHE_KEY);

export function useOnline(){
  const [on,setOn]=useState(()=>typeof navigator==="undefined"||navigator.onLine!==false);
  useEffect(()=>{const up=()=>setOn(true),down=()=>setOn(false);
    window.addEventListener("online",up);window.addEventListener("offline",down);
    return ()=>{window.removeEventListener("online",up);window.removeEventListener("offline",down);};},[]);
  return on;
}

/** Activo cuando no hay red ni sesión renovable y se enseña la última copia en solo lectura. */
export const ReadOnlyOffline=createContext(false);
export const useReadOnlyOffline=()=>useContext(ReadOnlyOffline);
