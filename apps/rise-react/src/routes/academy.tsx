import {createFileRoute} from "@tanstack/react-router";
import {pageHead} from "@/lib/seo";
import {AcademyMoved} from "@/components/rise/AcademyMoved";

// 02-12-2026: Academy pasa a ser la app independiente Rise Academy. Aquí solo queda el acceso.
export const Route=createFileRoute("/academy")({
  head:()=>pageHead("Rise Academy","Academy es ahora una app propia: prueba +25 e idiomas."),
  component:()=> <AcademyMoved route="/academy"/>,
});
