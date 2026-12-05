import {useEffect,useRef,type ReactNode} from "react";
import {useSearchParams} from "react-router-dom";
import {AlertTriangle,CheckCircle2,Info,X,XCircle} from "lucide-react";
import {cn} from "~/lib/format";

export function Card({title,eyebrow,action,children,className,pad=true,id}:{title?:ReactNode;eyebrow?:ReactNode;action?:ReactNode;children:ReactNode;className?:string;pad?:boolean;id?:string}){
  return <section id={id} className={cn("surface rim min-w-0",pad&&"p-4 sm:p-5",className)}>
    {(title||eyebrow||action)&&<header className={cn("mb-3 flex items-start justify-between gap-3",!pad&&"px-4 pt-4 sm:px-5 sm:pt-5")}>
      <div className="min-w-0">
        {eyebrow&&<div className="eyebrow mb-1">{eyebrow}</div>}
        {title&&<h2 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h2>}
      </div>
      {action&&<div className="shrink-0">{action}</div>}
    </header>}
    {children}
  </section>;
}

export function Kpi({label,value,hint,tone,icon,className}:{label:string;value:ReactNode;hint?:ReactNode;tone?:"good"|"bad"|"warn"|"muted";icon?:ReactNode;className?:string}){
  const toneCls=tone==="good"?"text-[color:var(--status-good)]":tone==="bad"?"text-[color:var(--status-critical)]":tone==="warn"?"text-[color:var(--status-warning)]":"text-muted-foreground";
  return <div className={cn("surface min-w-0 p-3.5 sm:p-4",className)}>
    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
      <span className="truncate">{label}</span>{icon&&<span className="shrink-0 opacity-80">{icon}</span>}
    </div>
    <div className="tabular mt-1.5 truncate text-xl font-semibold text-foreground sm:text-2xl">{value}</div>
    {hint&&<div className={cn("mt-0.5 truncate text-xs",toneCls)}>{hint}</div>}
  </div>;
}

export function PageTitle({eyebrow,title,subtitle,action}:{eyebrow:string;title:string;subtitle?:string;action?:ReactNode}){
  return <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
    <div className="min-w-0">
      <div className="eyebrow mb-1">{eyebrow}</div>
      <h1 className="font-display text-[2rem] leading-none font-medium text-foreground sm:text-5xl">{title}</h1>
      {subtitle&&<p className="mt-2 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
    </div>
    {action&&<div className="flex shrink-0 items-center gap-2">{action}</div>}
  </div>;
}

type Tab={id:string;label:string;badge?:number|string|null};
/** Pestaña activa guardada en la URL (?t=), así el botón atrás y los enlaces funcionan. */
export function useTab<T extends string>(ids:readonly T[],fallback:T):[T,(t:T)=>void]{
  const [params,setParams]=useSearchParams();
  const raw=params.get("t") as T|null;
  const value=raw&&ids.includes(raw)?raw:fallback;
  const set=(t:T)=>{const next=new URLSearchParams(params);if(t===fallback)next.delete("t");else next.set("t",t);setParams(next,{replace:true});};
  return [value,set];
}
export function Tabs({tabs,value,onChange,label}:{tabs:readonly Tab[];value:string;onChange:(id:any)=>void;label:string}){
  return <div role="tablist" aria-label={label} className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
    {tabs.map(t=><button key={t.id} type="button" role="tab" aria-selected={value===t.id} onClick={()=>onChange(t.id)}
      className={cn("min-h-10 shrink-0 rounded-full border px-4 text-[13px] font-semibold transition-colors",
        value===t.id?"border-learn/60 bg-learn/15 text-foreground":"border-hairline bg-white/[0.03] text-muted-foreground hover:text-foreground")}>
      {t.label}{t.badge!=null&&t.badge!==0&&<span className="ml-1.5 rounded-full bg-[color:var(--status-warning)]/25 px-1.5 text-[10px] text-[color:var(--status-warning)]">{t.badge}</span>}
    </button>)}
  </div>;
}

export function Notice({tone="info",children,className}:{tone?:"info"|"warn"|"error"|"ok";children:ReactNode;className?:string}){
  const Icon=tone==="warn"?AlertTriangle:tone==="error"?XCircle:tone==="ok"?CheckCircle2:Info;
  const color=tone==="warn"?"var(--status-warning)":tone==="error"?"var(--status-critical)":tone==="ok"?"var(--status-good)":"var(--learn)";
  return <div role={tone==="error"?"alert":"status"} className={cn("flex gap-2.5 rounded-xl border p-3 text-sm",className)}
    style={{borderColor:`color-mix(in oklab, ${color} 40%, transparent)`,background:`color-mix(in oklab, ${color} 8%, transparent)`}}>
    <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{color}} aria-hidden/><div className="min-w-0 text-platinum/90">{children}</div>
  </div>;
}

export function Empty({icon,title,text,action}:{icon:ReactNode;title:string;text:string;action?:ReactNode}){
  return <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-input px-6 py-8 text-center">
    <div className="mb-3 grid h-11 w-11 place-items-center rounded-full border border-learn/30 bg-learn/10 text-learn">{icon}</div>
    <div className="font-display text-xl text-foreground">{title}</div>
    <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
    {action&&<div className="mt-4">{action}</div>}
  </div>;
}

/** Barra de progreso. El color de estado va siempre con texto al lado, nunca solo. */
export function Progress({value,max=100,tone="neutral",label}:{value:number;max?:number;tone?:"neutral"|"good"|"warn"|"bad";label?:string}){
  const p=max>0?Math.max(0,Math.min(100,(value/max)*100)):0;
  const color=tone==="good"?"var(--status-good)":tone==="warn"?"var(--status-warning)":tone==="bad"?"var(--status-critical)":"var(--learn)";
  return <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]" role="progressbar" aria-label={label} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
    <div className="h-full rounded-full transition-[width] duration-700" style={{width:`${p}%`,background:color}}/>
  </div>;
}

export function Badge({children,tone="neutral"}:{children:ReactNode;tone?:"neutral"|"good"|"warn"|"bad"|"info"}){
  const color=tone==="good"?"var(--status-good)":tone==="warn"?"var(--status-warning)":tone==="bad"?"var(--status-critical)":tone==="info"?"var(--learn)":"var(--muted-foreground)";
  return <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
    style={{color,borderColor:`color-mix(in oklab, ${color} 45%, transparent)`,background:`color-mix(in oklab, ${color} 12%, transparent)`}}>{children}</span>;
}

/** Hoja inferior en el móvil y ventana centrada en el ordenador. */
export function Sheet({open,onClose,title,children}:{open:boolean;onClose:()=>void;title:string;children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open)return;
    const prev=document.body.style.overflow;document.body.style.overflow="hidden";
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};
    window.addEventListener("keydown",key);
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return()=>{document.body.style.overflow=prev;window.removeEventListener("keydown",key);};
  },[open,onClose]);
  if(!open)return null;
  return <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
    <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}/>
    <div ref={ref} className="surface relative max-h-[92dvh] w-full overflow-y-auto rounded-b-none p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-2xl sm:rounded-b-[var(--radius-2xl)] animate-rise">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl">{title}</h2>
        <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}><X className="h-4 w-4"/></button>
      </div>
      {children}
    </div>
  </div>;
}

export function Loading({text="Cargando…"}:{text?:string}){
  return <div role="status" className="space-y-3">
    <span className="sr-only">{text}</span>
    {[0,1,2].map(i=><div key={i} className="surface h-24 animate-pulse opacity-60"/>)}
  </div>;
}

export function Segmented<T extends string>({options,value,onChange,label}:{options:{id:T;label:string}[];value:T;onChange:(v:T)=>void;label:string}){
  return <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-hairline bg-white/[0.03] p-0.5">
    {options.map(o=><button key={o.id} type="button" role="radio" aria-checked={value===o.id} onClick={()=>onChange(o.id)}
      className={cn("min-h-8 rounded-full px-3 text-xs font-semibold",value===o.id?"bg-learn/20 text-foreground":"text-muted-foreground")}>{o.label}</button>)}
  </div>;
}
