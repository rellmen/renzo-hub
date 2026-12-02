import {useCallback,useEffect,useRef,useState} from "react";
import {ChevronDown,ChevronLeft,ChevronRight,ChevronUp,Eraser,FilePlus2,Maximize2,Minimize2,PenLine,Redo2,Trash2,Undo2} from "lucide-react";
import {MAX_PAGES,SHEET_H,SHEET_W,canAddPoints,simplify,type Page,type PizarraData,type Stroke,type Tool} from "~/lib/pizarra";
import {cn} from "~/lib/format";

const COLORS=[{c:"#f4f1ea",n:"Tiza"},{c:"#b48cff",n:"Violeta"},{c:"#ffd166",n:"Amarillo"},{c:"#ff7a7a",n:"Rojo"}];
const WIDTHS=[{w:3,n:"Fino"},{w:5,n:"Medio"},{w:10,n:"Grueso"}];
const ERASE_R=18;

/**
 * Pizarra a mano: dedo, ratón o lápiz (con presión si el lápiz la da). Los trazos se guardan como vectores
 * en coordenadas de hoja (1000 × 1400), así se ven igual en el móvil y en el ordenador.
 * Con un lápiz apoyado se ignoran los toques de la palma. La hoja ocupa todo el ancho; si no cabe entera en alto,
 * se desplaza con dos dedos, la rueda del ratón o las flechas.
 */
export function Dibujo({data,onChange,paper}:{data:PizarraData;onChange:(d:PizarraData)=>void;paper:"grid"|"lines"}){
  const wrap=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState({w:0,h:0});
  const [page,setPage]=useState(0);
  const [tool,setTool]=useState<Tool>("pen");
  const [color,setColor]=useState(COLORS[0]!.c);
  const [width,setWidth]=useState(5);
  const [confirmClear,setConfirmClear]=useState(false);
  const [full,setFull]=useState(false);
  const undo=useRef<Page[][]>([]);const redo=useRef<Page[][]>([]);
  const live=useRef<{id:number;pts:number[];type:string;pressure:number}|null>(null);
  const penSeen=useRef(false);
  const [oy,setOy]=useState(0); // desplazamiento vertical de la vista, en unidades de hoja
  const touches=useRef(new Map<number,number>()); // pointerId → clientY de cada dedo apoyado
  const pan=useRef<number|null>(null);
  const pages=data.pages;
  const current=pages[Math.min(page,pages.length-1)]!;

  // Tamaño de la vista.
  useEffect(()=>{
    const el=wrap.current;if(!el)return;
    // Ancho completo; alto: lo que quepa (máximo la hoja entera).
    const fit=()=>{const r=el.getBoundingClientRect();const w=Math.floor(r.width);const h=Math.floor(Math.min(Math.max(160,r.height),w*SHEET_H/SHEET_W));setSize({w,h});};
    fit();const ro=new ResizeObserver(fit);ro.observe(el);return()=>ro.disconnect();
  },[]);

  const draw=useCallback((extra?:Stroke)=>{
    const cv=canvas.current;if(!cv||!size.w)return;
    const dpr=Math.min(3,window.devicePixelRatio||1);
    if(cv.width!==Math.round(size.w*dpr)){cv.width=Math.round(size.w*dpr);cv.height=Math.round(size.h*dpr);}
    const ctx=cv.getContext("2d");if(!ctx)return;
    const k=size.w/SHEET_W*dpr;
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);
    ctx.setTransform(k,0,0,k,0,-oy*k);
    // Fondo
    ctx.strokeStyle="rgba(255,255,255,0.07)";ctx.lineWidth=1.2;ctx.beginPath();
    if(paper==="grid"){for(let x=50;x<SHEET_W;x+=50){ctx.moveTo(x,0);ctx.lineTo(x,SHEET_H);}for(let y=50;y<SHEET_H;y+=50){ctx.moveTo(0,y);ctx.lineTo(SHEET_W,y);}}
    else{for(let y=70;y<SHEET_H;y+=56){ctx.moveTo(0,y);ctx.lineTo(SHEET_W,y);}}
    ctx.stroke();
    ctx.lineCap="round";ctx.lineJoin="round";
    for(const s of extra?[...current.strokes,extra]:current.strokes){
      const p=s.p;ctx.strokeStyle=s.c;ctx.lineWidth=s.w;ctx.beginPath();
      ctx.moveTo(p[0]!,p[1]!);
      if(p.length===2){ctx.lineTo(p[0]!+0.1,p[1]!+0.1);}
      for(let i=2;i<p.length-2;i+=2){const mx=(p[i]!+p[i+2]!)/2,my=(p[i+1]!+p[i+3]!)/2;ctx.quadraticCurveTo(p[i]!,p[i+1]!,mx,my);}
      if(p.length>=4)ctx.lineTo(p[p.length-2]!,p[p.length-1]!);
      ctx.stroke();
    }
  },[current,size,paper,oy]);
  const k=size.w?size.w/SHEET_W:1;
  const maxOy=size.w?Math.max(0,SHEET_H-size.h/k):0;
  const clampOy=useCallback((v:number)=>Math.min(Math.max(0,v),maxOy),[maxOy]);
  useEffect(()=>{setOy(v=>clampOy(v));},[clampOy]);
  useEffect(()=>{setOy(0);},[page]);
  useEffect(()=>{draw();},[draw]);

  const toSheet=(e:{clientX:number;clientY:number})=>{const r=canvas.current!.getBoundingClientRect();return [(e.clientX-r.left)/r.width*SHEET_W,(e.clientY-r.top)/r.width*SHEET_W+oy] as const;};
  const commit=(next:Page)=>{
    undo.current.push(pages.map(p=>({strokes:p.strokes})));if(undo.current.length>60)undo.current.shift();redo.current=[];
    onChange({...data,pages:pages.map((p,i)=>i===page?next:p)});
  };
  const eraseAt=(x:number,y:number,strokes:Stroke[])=>strokes.filter(s=>{for(let i=0;i<s.p.length;i+=2){const dx=s.p[i]!-x,dy=s.p[i+1]!-y;if(dx*dx+dy*dy<=(ERASE_R+s.w)**2)return false;}return true;});

  const down=(e:React.PointerEvent)=>{
    if(e.pointerType==="pen")penSeen.current=true;
    else if(e.pointerType==="touch"&&penSeen.current)return; // palma apoyada mientras se usa lápiz
    if(e.pointerType==="touch"){
      touches.current.set(e.pointerId,e.clientY);
      if(touches.current.size>=2){ // dos dedos: desplazar la hoja y descartar el trazo a medias
        live.current=null;draw();
        pan.current=[...touches.current.values()].reduce((a,b)=>a+b,0)/touches.current.size;return;
      }
    }
    if(live.current)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x,y]=toSheet(e);
    live.current={id:e.pointerId,pts:[x,y],type:e.pointerType,pressure:e.pressure};
    if(tool==="eraser"){ // un solo paso de deshacer por pasada de borrador
      undo.current.push(pages.map(p=>({strokes:p.strokes})));if(undo.current.length>60)undo.current.shift();redo.current=[];
      const left=eraseAt(x,y,current.strokes);if(left.length!==current.strokes.length)onChange({...data,pages:pages.map((p,i)=>i===page?{strokes:left}:p)});}
  };
  const move=(e:React.PointerEvent)=>{
    if(e.pointerType==="touch"&&touches.current.has(e.pointerId)){
      touches.current.set(e.pointerId,e.clientY);
      if(pan.current!==null&&touches.current.size>=2){
        const avg=[...touches.current.values()].reduce((a,b)=>a+b,0)/touches.current.size;
        setOy(v=>clampOy(v-(avg-pan.current!)/k));pan.current=avg;return;
      }
    }
    const l=live.current;if(!l||l.id!==e.pointerId)return;
    const evs=(e.nativeEvent as PointerEvent).getCoalescedEvents?.()||[e.nativeEvent];
    for(const ev of evs){const [x,y]=toSheet(ev);l.pts.push(x,y);}
    if(l.type==="pen"&&e.pressure>0)l.pressure=Math.max(l.pressure,e.pressure);
    if(tool==="eraser"){const [x,y]=toSheet(e);const left=eraseAt(x,y,current.strokes);if(left.length!==current.strokes.length)onChange({...data,pages:pages.map((p,i)=>i===page?{strokes:left}:p)});return;}
    draw({c:color,w:width,p:l.pts});
  };
  const up=(e:React.PointerEvent)=>{
    if(e.pointerType==="touch"){touches.current.delete(e.pointerId);if(touches.current.size<2)pan.current=null;}
    const l=live.current;if(!l||l.id!==e.pointerId)return;
    live.current=null;
    if(tool!=="pen")return;
    const p=simplify(l.pts);
    if(!canAddPoints(data,p.length/2)){draw();return;}
    const w=l.type==="pen"&&l.pressure>0?Math.round(width*(0.6+l.pressure*0.8)*10)/10:width;
    commit({strokes:[...current.strokes,{c:color,w,p}]});
  };

  const doUndo=()=>{const prev=undo.current.pop();if(!prev)return;redo.current.push(pages.map(p=>({strokes:p.strokes})));onChange({...data,pages:prev});if(page>=prev.length)setPage(prev.length-1);};
  const doRedo=()=>{const nx=redo.current.pop();if(!nx)return;undo.current.push(pages.map(p=>({strokes:p.strokes})));onChange({...data,pages:nx});};
  const addPage=()=>{if(pages.length>=MAX_PAGES)return;undo.current.push(pages);onChange({...data,pages:[...pages,{strokes:[]}]});setPage(pages.length);};
  const clear=()=>{if(!confirmClear){setConfirmClear(true);window.setTimeout(()=>setConfirmClear(false),3000);return;}setConfirmClear(false);commit({strokes:[]});};

  const btn="grid h-10 w-10 shrink-0 place-items-center rounded-full border text-foreground transition-colors disabled:opacity-35";
  return <div className={cn("flex min-h-0 flex-1 flex-col gap-2",full&&"fixed inset-0 z-[60] bg-background p-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]")}>
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5" role="toolbar" aria-label="Herramientas de la pizarra">
      <button type="button" aria-pressed={tool==="pen"} aria-label="Lápiz" onClick={()=>setTool("pen")} className={cn(btn,tool==="pen"?"border-learn bg-learn/20":"border-hairline")}><PenLine className="h-4 w-4"/></button>
      <button type="button" aria-pressed={tool==="eraser"} aria-label="Borrador (borra trazos enteros)" onClick={()=>setTool("eraser")} className={cn(btn,tool==="eraser"?"border-learn bg-learn/20":"border-hairline")}><Eraser className="h-4 w-4"/></button>
      <span className="mx-0.5 h-6 w-px shrink-0 bg-hairline" aria-hidden/>
      {COLORS.map(c=><button key={c.c} type="button" aria-label={`Color ${c.n}`} aria-pressed={color===c.c&&tool==="pen"} onClick={()=>{setColor(c.c);setTool("pen");}}
        className={cn("h-8 w-8 shrink-0 rounded-full border-2",color===c.c&&tool==="pen"?"border-foreground":"border-transparent")} style={{background:c.c}}/>)}
      <span className="mx-0.5 h-6 w-px shrink-0 bg-hairline" aria-hidden/>
      {WIDTHS.map(x=><button key={x.w} type="button" aria-label={`Grosor ${x.n}`} aria-pressed={width===x.w} onClick={()=>{setWidth(x.w);setTool("pen");}}
        className={cn(btn,width===x.w?"border-learn":"border-hairline")}><span className="rounded-full bg-foreground" style={{width:x.w+2,height:x.w+2}}/></button>)}
      <span className="mx-0.5 h-6 w-px shrink-0 bg-hairline" aria-hidden/>
      <button type="button" aria-label="Deshacer" onClick={doUndo} disabled={!undo.current.length} className={cn(btn,"border-hairline")}><Undo2 className="h-4 w-4"/></button>
      <button type="button" aria-label="Rehacer" onClick={doRedo} disabled={!redo.current.length} className={cn(btn,"border-hairline")}><Redo2 className="h-4 w-4"/></button>
      <button type="button" aria-label={confirmClear?"Pulsa otra vez para borrar la hoja":"Borrar hoja"} onClick={clear} disabled={!current.strokes.length}
        className={cn(btn,confirmClear?"w-auto border-[color:var(--status-critical)] px-3 text-xs text-[color:var(--status-critical)]":"border-hairline")}>
        {confirmClear?"¿Borrar hoja?":<Trash2 className="h-4 w-4"/>}</button>
      <button type="button" aria-label={full?"Salir de pantalla completa":"Pantalla completa"} aria-pressed={full} onClick={()=>setFull(f=>!f)} className={cn(btn,full?"border-learn bg-learn/20":"border-hairline")}>
        {full?<Minimize2 className="h-4 w-4"/>:<Maximize2 className="h-4 w-4"/>}</button>
    </div>
    <div ref={wrap} className="relative flex min-h-0 flex-1 items-start justify-center">
      <canvas ref={canvas} aria-label={`Hoja ${page+1} de ${pages.length}. Dibuja con el dedo, el ratón o un lápiz.`} role="img"
        className="rounded-xl border border-hairline bg-[#16131b] shadow-inner"
        style={{width:size.w,height:size.h,touchAction:"none",cursor:tool==="eraser"?"cell":"crosshair"}}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
        onWheel={e=>{if(maxOy>0)setOy(v=>clampOy(v+e.deltaY/k));}}/>
      {maxOy>0&&<div className="pointer-events-none absolute top-1 right-1 bottom-1 w-1 rounded-full bg-white/[0.06]" aria-hidden>
        <div className="absolute right-0 left-0 rounded-full bg-learn/60" style={{top:`${oy/SHEET_H*100}%`,height:`${(size.h/k)/SHEET_H*100}%`}}/></div>}
    </div>
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Hoja anterior" disabled={page===0} onClick={()=>setPage(p=>p-1)} className={cn(btn,"h-9 w-9 border-hairline")}><ChevronLeft className="h-4 w-4"/></button>
        <span className="tabular min-w-14 text-center text-xs text-muted-foreground">Hoja {page+1}/{pages.length}</span>
        <button type="button" aria-label="Hoja siguiente" disabled={page>=pages.length-1} onClick={()=>setPage(p=>p+1)} className={cn(btn,"h-9 w-9 border-hairline")}><ChevronRight className="h-4 w-4"/></button>
        <button type="button" onClick={addPage} disabled={pages.length>=MAX_PAGES} aria-label="Hoja nueva" className="btn-ghost ml-1 min-h-9 px-3 text-xs"><FilePlus2 className="h-4 w-4"/><span className="hidden sm:inline">Hoja nueva</span></button>
      </div>
      {maxOy>0&&<div className="flex items-center gap-1">
        <button type="button" aria-label="Subir la hoja" disabled={oy<=0} onClick={()=>setOy(v=>clampOy(v-size.h/k*0.6))} className={cn(btn,"h-9 w-9 border-hairline")}><ChevronUp className="h-4 w-4"/></button>
        <button type="button" aria-label="Bajar la hoja" disabled={oy>=maxOy} onClick={()=>setOy(v=>clampOy(v+size.h/k*0.6))} className={cn(btn,"h-9 w-9 border-hairline")}><ChevronDown className="h-4 w-4"/></button>
      </div>}
    </div>
  </div>;
}
