// Consultas compartidas. Las claves coinciden con las de Rise para que los componentes reutilizados
// (importar extracto, presupuesto, objetivos, nóminas) refresquen también estas pantallas.
import {useQuery} from "@tanstack/react-query";
import {useAuth} from "@/lib/auth/AuthProvider";
import {loadRealMoney} from "@/lib/money-records.mjs";
import {loadGastos} from "@/lib/gastos-editor.mjs";
import {monthSummary} from "@/lib/legacy-money/gastos/categories.js";
import {withRealIncome} from "@/lib/money-income.mjs";
import {offlineUid,useReadOnlyOffline} from "~/lib/offline";
import {loadPayrollOverview} from "@/lib/payroll-overview.mjs";
import {loadZzp} from "~/lib/zzp-records";

export function useSession(){
  const auth=useAuth();const offline=useReadOnlyOffline();
  // Sin conexión y sin sesión renovable: solo la copia guardada de esta cuenta, sin cliente (nada se escribe).
  if(offline&&!auth.user)return {client:null,uid:offlineUid.get(),user:null,signOut:auth.signOut,session:null};
  return {client:auth.client,uid:auth.user?.id||"",user:auth.user,signOut:auth.signOut,session:auth.session};
}
export function useMoney(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["money-real",uid],enabled:!!client&&!!uid,queryFn:()=>loadRealMoney(client!,uid),staleTime:20000});
}
type Gastos=Awaited<ReturnType<typeof loadGastos>>;
const withSummary=(d:Omit<Gastos,"summary">):Gastos=>({...d,summary:(month:string)=>withRealIncome(monthSummary(d.items,month),d.items,month)});
export function useGastos(){
  const {client,uid}=useSession();
  // Se guarda solo la parte de datos (para verla sin conexión); el resumen por mes se recalcula al leer.
  return useQuery({queryKey:["gastos-bank",uid],enabled:!!client&&!!uid,staleTime:20000,
    queryFn:async()=>{const {summary:_s,...plain}=await loadGastos(client!,uid);return plain;},
    select:withSummary});
}
export function usePayroll(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["payroll-overview",uid],enabled:!!client&&!!uid,queryFn:()=>loadPayrollOverview(client!,uid),staleTime:30000});
}
export function useZzp(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["zzp",uid],enabled:!!client&&!!uid,queryFn:()=>loadZzp(client!,uid),staleTime:20000});
}
