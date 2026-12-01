// Consultas compartidas. Las claves coinciden con las de Rise para que los componentes reutilizados
// (importar extracto, presupuesto, objetivos, nóminas) refresquen también estas pantallas.
import {useQuery} from "@tanstack/react-query";
import {useAuth} from "@/lib/auth/AuthProvider";
import {loadRealMoney} from "@/lib/money-records.mjs";
import {loadGastos} from "@/lib/gastos-editor.mjs";
import {loadPayrollOverview} from "@/lib/payroll-overview.mjs";
import {loadZzp} from "~/lib/zzp-records";

export function useSession(){
  const auth=useAuth();
  return {client:auth.client,uid:auth.user?.id||"",user:auth.user,signOut:auth.signOut,session:auth.session};
}
export function useMoney(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["money-real",uid],enabled:!!client&&!!uid,queryFn:()=>loadRealMoney(client!,uid),staleTime:20000});
}
export function useGastos(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["gastos-bank",uid],enabled:!!client&&!!uid,queryFn:()=>loadGastos(client!,uid),staleTime:20000});
}
export function usePayroll(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["payroll-overview",uid],enabled:!!client&&!!uid,queryFn:()=>loadPayrollOverview(client!,uid),staleTime:30000});
}
export function useZzp(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["zzp",uid],enabled:!!client&&!!uid,queryFn:()=>loadZzp(client!,uid),staleTime:20000});
}
