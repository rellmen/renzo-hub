import {useMemo,useRef,useState} from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import {Plus,X} from "lucide-react";
import {toLatex} from "~/lib/latex";
import type {PizarraData} from "~/lib/pizarra";

// Atajos: lo que se inserta y dónde queda el cursor (posición dentro del texto insertado).
const KEYS:{label:string;ins:string;caret?:number;aria:string}[]=[
  {label:"x²",ins:"^2",aria:"Al cuadrado"},{label:"xⁿ",ins:"^()",caret:2,aria:"Potencia"},
  {label:"a⁄b",ins:"()/()",caret:1,aria:"Fracción"},{label:"√",ins:"sqrt()",caret:5,aria:"Raíz cuadrada"},
  {label:"(",ins:"(",aria:"Abrir paréntesis"},{label:")",ins:")",aria:"Cerrar paréntesis"},
  {label:"·",ins:"*",aria:"Por"},{label:"=",ins:" = ",aria:"Igual"},{label:"≤",ins:"<=",aria:"Menor o igual"},{label:"≥",ins:">=",aria:"Mayor o igual"},
  {label:"π",ins:"pi",aria:"Pi"},{label:"|x|",ins:"abs()",caret:4,aria:"Valor absoluto"},{label:"log",ins:"log()",caret:4,aria:"Logaritmo"},
];

function Preview({src}:{src:string}){
  const out=useMemo(()=>{
    const tex=toLatex(src);if(!tex)return null;
    try{return {ok:true,html:katex.renderToString(tex,{throwOnError:true,displayMode:true,strict:"ignore",trust:false,maxSize:20,maxExpand:200})};}
    catch{return {ok:false,html:""};}
  },[src]);
  if(!out)return null;
  // KaTeX genera el HTML a partir de texto escapado (trust:false): no ejecuta nada de lo escrito.
  return out.ok?<div className="overflow-x-auto py-1 text-[1.05rem]" dangerouslySetInnerHTML={{__html:out.html}}/>:
    <p className="text-xs text-[color:var(--status-warning)]">Aún incompleta: revisa paréntesis o símbolos.</p>;
}

/** Fórmulas tecleadas, una por línea, con vista previa como en el libro. */
export function Formulas({data,onChange}:{data:PizarraData;onChange:(d:PizarraData)=>void}){
  const [active,setActive]=useState(0);
  const refs=useRef<(HTMLInputElement|null)[]>([]);
  const lines=data.formulas;
  const set=(i:number,v:string)=>onChange({...data,formulas:lines.map((l,j)=>j===i?v:l)});
  const add=(after:number)=>{const next=[...lines];next.splice(after+1,0,"");onChange({...data,formulas:next.slice(0,200)});setActive(after+1);
    requestAnimationFrame(()=>refs.current[after+1]?.focus());};
  const remove=(i:number)=>{const next=lines.filter((_,j)=>j!==i);onChange({...data,formulas:next.length?next:[""]});setActive(Math.max(0,i-1));};
  const insert=(k:typeof KEYS[number])=>{
    const el=refs.current[active];const v=lines[active]??"";
    const a=el?.selectionStart??v.length,b=el?.selectionEnd??v.length;
    set(active,v.slice(0,a)+k.ins+v.slice(b));
    const pos=a+(k.caret??k.ins.length);
    requestAnimationFrame(()=>{el?.focus();el?.setSelectionRange(pos,pos);});
  };
  return <div className="flex min-h-0 flex-1 flex-col gap-2">
    <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5" role="toolbar" aria-label="Símbolos">
      {KEYS.map(k=><button key={k.label} type="button" aria-label={k.aria} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(k)}
        className="min-h-10 min-w-10 shrink-0 rounded-xl border border-hairline bg-white/[0.04] px-2.5 font-mono text-sm">{k.label}</button>)}
    </div>
    <ol className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
      {lines.map((l,i)=><li key={i} className={"rounded-2xl border p-2.5 "+(i===active?"border-learn/50 bg-learn/[0.06]":"border-hairline")}>
        <div className="flex items-center gap-2">
          <span className="w-5 shrink-0 text-right text-[11px] text-muted-foreground tabular">{i+1}</span>
          <input ref={el=>{refs.current[i]=el;}} value={l} onFocus={()=>setActive(i)} onChange={e=>set(i,e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();add(i);}if(e.key==="Backspace"&&!l&&lines.length>1){e.preventDefault();remove(i);requestAnimationFrame(()=>refs.current[i-1]?.focus());}}}
            aria-label={`Línea ${i+1}`} placeholder={i===0?"Ej.: (x+1)^2 = x^2 + 2x + 1":"Siguiente paso…"} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="min-h-10 min-w-0 flex-1 bg-transparent font-mono text-[15px] outline-none placeholder:text-muted-foreground/50"/>
          {lines.length>1&&<button type="button" aria-label={`Quitar línea ${i+1}`} onClick={()=>remove(i)} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground"><X className="h-4 w-4"/></button>}
        </div>
        <div className="pl-7"><Preview src={l}/></div>
      </li>)}
    </ol>
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={()=>add(lines.length-1)} className="btn-ghost min-h-9 px-3 text-xs"><Plus className="h-4 w-4"/> Línea</button>
      <p className="truncate text-[11px] text-muted-foreground">x^2 · 3/4 · sqrt(x) · pi · o LaTeX con \</p>
    </div>
  </div>;
}
