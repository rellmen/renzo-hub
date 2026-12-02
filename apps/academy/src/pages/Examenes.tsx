import {useQueryClient} from "@tanstack/react-query";
import {AcademyExams} from "@/components/rise/academy/AcademyExams";
import {AcademyBackendMissing} from "@/lib/academy/records.mjs";
import {useAcademy,useSession} from "~/hooks/data";
import {Loading,Notice} from "~/components/ui";

/** Exámenes: simulacros cronometrados (corrección en servidor) y registro de exámenes oficiales hechos en papel. */
export function Examenes(){
  const {client,uid}=useSession();
  const qc=useQueryClient();
  const state=useAcademy();
  const data=state.data;
  const refresh=()=>void qc.invalidateQueries({queryKey:["academy-state",uid]});
  return <div className="space-y-5">
    <div>
      <p className="eyebrow">Exámenes</p>
      <h1 className="mt-1 font-display text-[2.1rem] leading-none sm:text-5xl">¿Estoy listo?</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Simulacros con el tiempo real del examen. El cronómetro lo marca el servidor: si cierras la app, sigue corriendo.</p>
    </div>
    {state.error instanceof AcademyBackendMissing&&<Notice tone="warn">Academia no está instalada en este entorno: no se pueden guardar simulacros.</Notice>}
    {state.isLoading?<Loading/>:
      <AcademyExams client={data?client:null} uid={uid} exams={data?.exams||[]} elective={data?.prefs?.elective||"economia"} onChanged={refresh}
        mocks={data?.mocks||[]} mocksAvailable={!!data?.mocksAvailable}/>}
  </div>;
}
