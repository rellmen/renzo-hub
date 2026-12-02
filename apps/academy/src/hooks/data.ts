// Consultas compartidas. Las claves coinciden con las de Rise para que los componentes reutilizados
// (lector de lecciones, práctica, simulacros, SelfLearn) refresquen también estas pantallas.
import {useQuery} from "@tanstack/react-query";
import {useAuth} from "@/lib/auth/AuthProvider";
import {AcademyBackendMissing,loadAcademyState} from "@/lib/academy/records.mjs";
import {loadLearningSnapshot} from "@/lib/selflearn-snapshot.mjs";
import {loadShiftState} from "@/lib/shift-state.mjs";
import {loadSessions} from "~/lib/sessions";

export function useSession(){
  const auth=useAuth();
  return {client:auth.client,uid:auth.user?.id||"",user:auth.user,signOut:auth.signOut};
}
export function useAcademy(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["academy-state",uid],enabled:!!client&&!!uid,queryFn:()=>loadAcademyState(client!,uid),
    staleTime:15000,retry:(n,e)=>!(e instanceof AcademyBackendMissing)&&n<2});
}
export function useLearning(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["selflearn-snapshot",uid],enabled:!!client&&!!uid,queryFn:()=>loadLearningSnapshot(client!,uid),staleTime:20000});
}
export function useShifts(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["shift-state",uid],enabled:!!client&&!!uid,queryFn:()=>loadShiftState(client!,uid),staleTime:60000});
}
export function useSessions(){
  const {client,uid}=useSession();
  return useQuery({queryKey:["study-sessions",uid],enabled:!!client&&!!uid,queryFn:()=>loadSessions(client!,uid),staleTime:20000});
}
