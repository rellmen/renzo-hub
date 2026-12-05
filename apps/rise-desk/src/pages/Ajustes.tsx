import {LogOut} from "lucide-react";
import {Card,PageTitle} from "~/components/ui";
import {useSession} from "~/hooks/data";

export function Ajustes(){
  const {user,signOut}=useSession();
  return <>
    <PageTitle eyebrow="Rise Desk" title="Ajustes"/>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Sesión">
        <p className="text-sm text-muted-foreground">Has entrado como <span className="text-foreground">{user?.email}</span>.</p>
        <button className="btn-ghost mt-3" onClick={()=>signOut()}><LogOut className="h-4 w-4"/>Cerrar sesión</button>
      </Card>
      <Card title="Cómo escriben Claude y ChatGPT">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Solo a través de las funciones <code>hub_agent.*</code> de Supabase, con un rol sin acceso al resto de tus datos.</li>
          <li>Repetir una publicación no duplica nada (clave de deduplicación y <code>run_key</code>).</li>
          <li>Si editas una tarea creada por una IA, la IA ya no puede sobrescribir tus cambios.</li>
          <li>Nada se borra: se archiva y se puede restaurar. Todo queda en Actividad.</li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Protocolo completo: docs/AGENT-PROTOCOL.md en el repositorio renzo-hub.</p>
      </Card>
    </div>
  </>;
}
