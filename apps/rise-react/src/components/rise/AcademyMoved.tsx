import {ArrowUpRight,GraduationCap} from "lucide-react";
import {academyAppUrl,academyPathFor} from "@/lib/academy-app.mjs";

/**
 * Academy vive ahora en su propia app (Rise Academy, 02-12-2026). Las rutas antiguas de Rise
 * enlazan a la pantalla equivalente (un toque, sin redirección automática a otro dominio); el progreso es el mismo (misma cuenta, misma base de datos).
 */
export function AcademyMoved({route,search}:{route:"/academy"|"/academia"|"/aprender";search?:Record<string,unknown>}){
  const host=typeof window==="undefined"?"":window.location.hostname;
  const href=academyAppUrl(host,academyPathFor(route,search||{}));
  return <div className="mx-auto max-w-xl py-10">
    <section className="surface rim p-6 text-center sm:p-8">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full border border-learn/40 bg-learn/15 text-learn"><GraduationCap className="h-6 w-6"/></div>
      <p className="eyebrow text-learn">Academy</p>
      <h1 className="mt-2 font-display text-3xl">Ahora es una app propia</h1>
      <p className="mt-2 text-sm text-muted-foreground">Prueba +25 e idiomas en Rise Academy, con tu misma cuenta y tu mismo progreso. Sin nada más que distraiga.</p>
      <a href={href} className="btn-gold mt-6 min-h-12 px-6">Abrir Rise Academy <ArrowUpRight className="h-4 w-4"/></a>
    </section>
  </div>;
}
