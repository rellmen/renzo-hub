import {useState} from "react";
import {Link} from "react-router-dom";
import {Bookmark} from "lucide-react";
import {Empty,Loading,PageTitle} from "~/components/ui";
import {BackendState} from "~/components/desk";
import {ItemActions,Meta,articlePath} from "~/components/paper";
import {useSaved} from "~/hooks/data";
import {CATEGORIES,CATEGORY_LABEL,categoryOf,isTechnical,shortDate,type Category} from "~/lib/editorial";
import {cn} from "~/lib/desk";

/** Guardados: noticias, informes y oportunidades, de cualquier fecha. Filtros por categoría y fecha de guardado. */
export function Guardados(){
  const q=useSaved();
  const [cat,setCat]=useState<Category|"">("");
  const [from,setFrom]=useState("");const [to,setTo]=useState("");
  const all=(q.data??[]).filter(i=>!isTechnical(i));
  const cats=CATEGORIES.filter(c=>all.some(i=>categoryOf(i)===c));
  const list=all.filter(i=>(!cat||categoryOf(i)===cat)&&(!from||i.saved_at!.slice(0,10)>=from)&&(!to||i.saved_at!.slice(0,10)<=to));
  return <div className="mx-auto max-w-3xl">
    <PageTitle eyebrow="Rise Desk" title="Guardados" subtitle="Lo que has guardado sigue aquí aunque cambie la edición. Las publicaciones nuevas no cambian lo guardado ni lo leído."/>
    {q.isLoading?<Loading/>:q.error?<BackendState error={q.error}/>:!all.length
      ?<Empty icon={<Bookmark className="h-5 w-5"/>} title="Aún no has guardado nada" text="Pulsa Guardar en cualquier artículo u oportunidad para tenerlo siempre a mano."/>
      :<>
      <div className="mb-5 space-y-3">
        <div role="radiogroup" aria-label="Categoría" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {[["","Todas"] as const,...cats.map(c=>[c,CATEGORY_LABEL[c]] as const)].map(([id,label])=>
            <button key={id} type="button" role="radio" aria-checked={cat===id} onClick={()=>setCat(id as Category|"")}
              className={cn("min-h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold",cat===id?"border-learn/60 bg-learn/15 text-foreground":"border-hairline text-muted-foreground")}>{label}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:max-w-md">
          <label className="block"><span className="label">Guardado desde</span><input className="field" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
          <label className="block"><span className="label">Hasta</span><input className="field" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
        </div>
      </div>
      <p className="mb-2 text-xs text-muted-foreground" aria-live="polite">{list.length} guardado{list.length===1?"":"s"}</p>
      <ul className="divide-y divide-hairline border-t border-hairline">{list.map(i=><li key={i.id} className="py-4">
        <p className="mb-1 text-[11px] text-muted-foreground">Edición del {shortDate(i.feed_date)} · guardado el {shortDate(i.saved_at!.slice(0,10))}</p>
        <Link to={articlePath(i)} className="headline story-link text-[1.35rem]">{i.title}</Link>
        {i.summary&&<p className="dek mt-1 text-[15px]">{i.summary}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><Meta item={i}/><ItemActions item={i} compact discard={false}/></div>
      </li>)}</ul>
      {!list.length&&<p className="py-6 text-center text-sm text-muted-foreground">Ningún guardado con esos filtros.</p>}
    </>}
  </div>;
}
