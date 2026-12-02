import {useRef,useState} from "react";
import {CornerDownLeft,Trash2} from "lucide-react";
import {evaluate,formatResult} from "~/lib/calc";
import type {PizarraData} from "~/lib/pizarra";

const KEYS=["7","8","9","/","(",")","4","5","6","*","^","%","1","2","3","-","sqrt(","ans","0",",","+","ln(","log(","pi"];

/** Calculadora con historial: cada cuenta queda apuntada (y se guarda con la lección). */
export function Calculadora({data,onChange}:{data:PizarraData;onChange:(d:PizarraData)=>void}){
  const [expr,setExpr]=useState("");
  const [error,setError]=useState<string|null>(null);
  const input=useRef<HTMLInputElement>(null);
  const lastNum=()=>{const l=data.calc.at(-1);if(!l)return null;const n=Number(l.result.replace(",","."));return Number.isFinite(n)?n:null;};
  const run=()=>{
    if(!expr.trim())return;
    try{const v=evaluate(expr,lastNum());onChange({...data,calc:[...data.calc,{expr:expr.trim(),result:formatResult(v)}].slice(-100)});setExpr("");setError(null);}
    catch(e){setError(e instanceof Error?e.message:"No se pudo calcular");}
  };
  const press=(k:string)=>{const el=input.current;const a=el?.selectionStart??expr.length,b=el?.selectionEnd??expr.length;
    const v=expr.slice(0,a)+k+expr.slice(b);setExpr(v);setError(null);const pos=a+k.length;requestAnimationFrame(()=>{el?.setSelectionRange(pos,pos);});};
  return <div className="relative flex min-h-0 flex-1 flex-col gap-2">
    {data.calc.length>0&&<button type="button" onClick={()=>onChange({...data,calc:[]})} aria-label="Vaciar historial"
      className="absolute top-1.5 right-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/40 text-muted-foreground hover:text-foreground"><Trash2 className="h-3.5 w-3.5"/></button>}
    <ol className="min-h-[3.25rem] flex-1 space-y-1 overflow-y-auto rounded-2xl border border-hairline bg-black/20 p-3 font-mono text-sm" aria-label="Historial de cuentas" aria-live="polite">
      {!data.calc.length&&<li className="font-sans text-xs text-muted-foreground">Las cuentas que hagas quedan aquí. Toca una para reutilizarla; «ans» es el último resultado.</li>}
      {data.calc.map((l,i)=><li key={i}>
        <button type="button" onClick={()=>{setExpr(l.expr);input.current?.focus();}} className="flex w-full items-baseline justify-between gap-3 rounded-lg py-1 pr-9 pl-1 text-left hover:bg-white/[0.04]">
          <span className="min-w-0 truncate text-muted-foreground">{l.expr}</span><span className="shrink-0 text-base text-foreground">= {l.result}</span></button></li>)}
    </ol>
    <div className="flex items-center gap-2">
      <input ref={input} value={expr} onChange={e=>{setExpr(e.target.value);setError(null);}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();run();}}}
        aria-label="Operación" placeholder="1000*(1+5%)^3" inputMode="text" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        className="field min-w-0 flex-1 font-mono"/>
      <button type="button" onClick={run} className="btn-learn min-h-11 px-4" aria-label="Calcular"><CornerDownLeft className="h-4 w-4"/>=</button>
    </div>
    {error&&<p role="alert" className="text-xs text-[color:var(--status-critical)]">{error}</p>}
    <div className="grid grid-cols-6 gap-1">
      {KEYS.map(k=><button key={k} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>press(k==="pi"?"pi":k)}
        className="min-h-[2.4rem] rounded-xl border border-hairline bg-white/[0.04] font-mono text-sm sm:min-h-10">{k.length>1&&k.endsWith("(")?k.slice(0,-1):k==="*"?"×":k==="/"?"÷":k==="pi"?"π":k}</button>)}
    </div>
  </div>;
}
