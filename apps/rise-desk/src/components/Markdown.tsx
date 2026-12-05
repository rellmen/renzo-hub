import {isValidElement,useState,type ReactElement,type ReactNode} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {Check,Copy} from "lucide-react";
import {cn,safeUrl} from "~/lib/desk";
import {isNotionUrl} from "~/lib/editorial";

/** Texto plano de un nodo de React (para los bloques especiales). */
function textOf(n:ReactNode):string{
  if(n==null||typeof n==="boolean")return "";
  if(typeof n==="string"||typeof n==="number")return String(n);
  if(Array.isArray(n))return n.map(textOf).join("");
  if(isValidElement(n))return textOf((n.props as {children?:ReactNode}).children);
  return "";
}

/** ```indicadores: una línea por indicador, «Etiqueta | Valor | Variación | Nota». */
function Indicators({text}:{text:string}){
  const rows=text.split(/\r?\n/).map(l=>l.split("|").map(c=>c.trim())).filter(r=>r[0]&&r[1]);
  return <div className="md-kpis not-prose">{rows.map(([label,value,change,note],i)=>{
    const tone=change?.startsWith("+")?"var(--status-good)":change?.startsWith("-")||change?.startsWith("−")?"var(--status-critical)":"var(--muted-foreground)";
    return <div key={i} className="md-kpi">
      <div className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">{label}</div>
      <div className="tabular mt-1 text-xl font-semibold text-foreground">{value}</div>
      {(change||note)&&<div className="mt-0.5 text-xs"><span className="tabular font-semibold" style={{color:tone}}>{change}</span>{note&&<span className="text-muted-foreground"> {note}</span>}</div>}
    </div>;})}</div>;
}

/** ```borrador / ```propuesta: texto listo para copiar (p. ej. propuesta freelance). */
function CopyBlock({text,label}:{text:string;label:string}){
  const [done,setDone]=useState(false);
  const copy=async()=>{try{await navigator.clipboard.writeText(text);setDone(true);setTimeout(()=>setDone(false),2000);}catch{setDone(false);}};
  return <div className="md-copy">
    <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2">
      <span className="text-[11px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">{label}</span>
      <button type="button" onClick={copy} className="btn-ghost min-h-8 px-2.5 text-xs">{done?<><Check className="h-3.5 w-3.5"/>Copiado</>:<><Copy className="h-3.5 w-3.5"/>Copiar</>}</button>
    </div>
    <pre className="p-3">{text}</pre>
  </div>;
}

const SPECIAL:Record<string,string>={indicadores:"kpi",kpi:"kpi",borrador:"Borrador",propuesta:"Propuesta",plantilla:"Plantilla",mensaje:"Mensaje"};

/**
 * Informe en Markdown (GFM). Seguro: sin HTML crudo (skipHtml), sin imágenes externas, solo enlaces http(s)
 * y nunca enlaces a Notion (se muestran como texto). Bloques propios: ```indicadores y ```borrador.
 */
export function Markdown({children,article=false}:{children:string;article?:boolean}){
  return <div className={cn("md",article&&"article")}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]} unwrapDisallowed
      urlTransform={u=>safeUrl(u)??""}
      components={{
        a:({href,children})=>href&&!isNotionUrl(href)?<a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>:<span>{children}</span>,
        table:({children})=><div className="md-table" tabIndex={0}><table>{children}</table></div>,
        pre:({children})=>{
          const code=(Array.isArray(children)?children[0]:children) as ReactElement<{className?:string;children?:ReactNode}>|undefined;
          const lang=isValidElement(code)?/language-([\w-]+)/.exec(code.props.className??"")?.[1]?.toLowerCase():undefined;
          const kind=lang?SPECIAL[lang]:undefined;
          if(kind&&isValidElement(code)){
            const text=textOf(code.props.children).replace(/\n$/,"");
            return kind==="kpi"?<Indicators text={text}/>:<CopyBlock text={text} label={kind}/>;
          }
          return <pre>{children}</pre>;
        },
      }}>{children}</ReactMarkdown>
  </div>;
}
