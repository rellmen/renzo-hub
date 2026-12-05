import {useState} from "react";
import {Link} from "react-router-dom";
import {Activity,LogOut} from "lucide-react";
import {Card,PageTitle,Segmented} from "~/components/ui";
import {useSession} from "~/hooks/data";
import {readThemePref,setThemePref,type ThemePref} from "~/lib/theme";

export function Ajustes(){
  const {user,signOut}=useSession();
  const [theme,setTheme]=useState<ThemePref>(readThemePref);
  return <>
    <PageTitle eyebrow="Rise Desk" title="Ajustes"/>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Apariencia">
        <p className="mb-3 text-sm text-muted-foreground">Modo de lectura en este dispositivo.</p>
        <Segmented label="Tema" value={theme} onChange={v=>{setTheme(v);setThemePref(v);}} options={[
          {id:"auto",label:"Automático"},{id:"light",label:"Claro"},{id:"dark",label:"Oscuro"}]}/>
      </Card>
      <Card title="Actividad y automatizaciones">
        <p className="text-sm text-muted-foreground">Registro de quién cambió qué (tú, Claude, ChatGPT) y estado de cada automatización.</p>
        <Link to="/actividad" className="btn-ghost mt-3"><Activity className="h-4 w-4"/>Abrir actividad</Link>
      </Card>
      <Card title="Sesión">
        <p className="text-sm text-muted-foreground">Has entrado como <span className="text-foreground">{user?.email}</span>.</p>
        <button className="btn-ghost mt-3" onClick={()=>signOut()}><LogOut className="h-4 w-4"/>Cerrar sesión</button>
      </Card>
      <Card title="Cómo escriben Claude y ChatGPT">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Solo a través de las funciones <code>hub_agent.*</code> de Supabase, con un rol sin acceso al resto de tus datos.</li>
          <li>Hoy muestra solo lo publicado con la fecha editorial de hoy (Amsterdam). Lo anterior está en Archivo.</li>
          <li>Repetir una publicación no duplica nada (clave de deduplicación y <code>run_key</code>), ni cambia lo leído o guardado.</li>
          <li>Si editas una tarea creada por una IA, la IA ya no puede sobrescribir tus cambios.</li>
          <li>Nada se borra: se archiva y se puede restaurar. Todo queda en Actividad.</li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Protocolos: docs/AGENT-PROTOCOL.md y docs/DAILY-EDITORIAL-PROTOCOL.md en renzo-hub.</p>
      </Card>
    </div>
  </>;
}
