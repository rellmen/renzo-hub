import type {PizarraData} from "~/lib/pizarra";

const words=(t:string)=>(t.trim().match(/[\p{L}\p{N}'’-]+/gu)||[]).length;

/** Hoja de texto para redacciones, resúmenes y comentarios, con contador de palabras. */
export function Texto({data,onChange,course}:{data:PizarraData;onChange:(d:PizarraData)=>void;course:string}){
  const lang=course==="catalan"?"ca":course==="ingles"?"en":"es";
  const n=words(data.text);
  return <div className="flex min-h-0 flex-1 flex-col gap-2">
    <textarea value={data.text} onChange={e=>onChange({...data,text:e.target.value.slice(0,50000)})} lang={lang} spellCheck
      aria-label="Texto de la pizarra" placeholder={course==="comentario"?"Tema, resumen, estructura y valoración crítica…":course==="ingles"?"Write your answer here…":course==="catalan"?"Escriu aquí la teva resposta…":"Escribe aquí tu respuesta…"}
      className="min-h-[6rem] flex-1 resize-none rounded-2xl border border-hairline bg-black/20 p-4 text-[16px] leading-7 outline-none focus:border-learn/60"/>
    <p className="tabular text-right text-xs text-muted-foreground" aria-live="polite">{n} palabra{n===1?"":"s"} · {data.text.length} caracteres</p>
  </div>;
}
