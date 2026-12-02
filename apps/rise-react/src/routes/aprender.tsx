import {createFileRoute} from "@tanstack/react-router";
import {pageHead} from "@/lib/seo";
import {AcademyMoved} from "@/components/rise/AcademyMoved";

// 02-12-2026: Idiomas (Neerlandés B2, Inglés C1) vive en Rise Academy.
type Tab="nl"|"en"|"uoc";
export const Route=createFileRoute("/aprender")({
  head:()=>pageHead("Rise Academy","Idiomas está ahora en Rise Academy."),
  validateSearch:(s:Record<string,unknown>):{idioma?:Tab|undefined}=>({idioma:(["nl","en","uoc"] as Tab[]).includes(s["idioma"] as Tab)?s["idioma"] as Tab:undefined}),
  component:Aprender,
});
function Aprender(){return <AcademyMoved route="/aprender" search={Route.useSearch()}/>;}
