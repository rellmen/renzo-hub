import {createFileRoute} from "@tanstack/react-router";
import {pageHead} from "@/lib/seo";
import {AcademyMoved} from "@/components/rise/AcademyMoved";

// 02-12-2026: UOC +25 vive en Rise Academy. Se conservan los parámetros para abrir la misma lección o vista.
type View="plan"|"cursos"|"practicar"|"examenes"|"resultados";
const VIEWS:View[]=["plan","cursos","practicar","examenes","resultados"];
type Search={v?:View|undefined;leccion?:string|undefined;curso?:string|undefined};
export const Route=createFileRoute("/academia")({
  head:()=>pageHead("Rise Academy","UOC +25 está ahora en Rise Academy."),
  validateSearch:(s:Record<string,unknown>):Search=>({
    v:VIEWS.includes(s["v"] as View)?s["v"] as View:undefined,
    leccion:typeof s["leccion"]==="string"&&/^[a-z0-9-]{3,64}$/.test(s["leccion"])?s["leccion"]:undefined,
    curso:typeof s["curso"]==="string"&&/^[a-z0-9-]{2,64}$/.test(s["curso"])?s["curso"]:undefined,
  }),
  component:Academia,
});
function Academia(){return <AcademyMoved route="/academia" search={Route.useSearch()}/>;}
