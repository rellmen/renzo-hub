// Gráficas de My Finance (Recharts). Reglas de la guía de visualización:
// marcas finas, extremos redondeados de 4 px, rejilla discreta, un solo eje Y, leyenda cuando hay
// 2 o más series y tooltip al pasar o tocar. El color sigue a la entidad (ingresos siempre azul,
// gastos siempre naranja) y el texto usa los colores de texto, nunca el de la serie.
import {Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,Line,LineChart,Pie,PieChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {ReactNode} from "react";
import {euro,euroShort} from "~/lib/format";

export const SERIES=["var(--series-1)","var(--series-2)","var(--series-3)","var(--series-4)","var(--series-5)","var(--series-6)","var(--series-7)","var(--series-8)"];
export const OTHER="var(--series-other)";
const axisTick={fill:"var(--chart-axis)",fontSize:11};

function TipBox({title,rows}:{title?:ReactNode;rows:{color?:string;label:string;value:string}[]}){
  return <div className="rounded-xl border border-hairline bg-raised/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
    {title&&<div className="mb-1 font-semibold text-foreground">{title}</div>}
    {rows.map(r=><div key={r.label} className="flex items-center gap-2 py-0.5">
      {r.color&&<span className="h-2 w-2 shrink-0 rounded-full" style={{background:r.color}}/>}
      <span className="text-muted-foreground">{r.label}</span><span className="tabular ml-auto pl-3 font-semibold text-foreground">{r.value}</span>
    </div>)}
  </div>;
}
export function Legend({items}:{items:{color:string;label:string;dashed?:boolean}[]}){
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Leyenda">
    {items.map(i=><li key={i.label} className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-[3px]" style={{background:i.dashed?"transparent":i.color,border:i.dashed?`1.5px dashed ${i.color}`:undefined}}/>{i.label}
    </li>)}
  </ul>;
}

/** Barras agrupadas de dos medidas en la misma escala (p. ej. ingresos frente a gastos por mes). */
export function PairBars({data,a,b,height=220,onSelect,selected}:{data:{key:string;label:string;a:number;b:number}[];a:{label:string;color:string};b:{label:string;color:string};height?:number;onSelect?:(key:string)=>void;selected?:string}){
  return <div style={{height}} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{top:8,right:4,left:0,bottom:0}} barGap={2} barCategoryGap="22%"
        onClick={(s:any)=>{const k=s?.activePayload?.[0]?.payload?.key;if(k&&onSelect)onSelect(k);}}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)"/>
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick}/>
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={euroShort}/>
        <Tooltip cursor={{fill:"oklch(1 0 0 / 5%)"}} content={({active,payload}:any)=>active&&payload?.length?
          <TipBox title={payload[0].payload.label} rows={[{color:a.color,label:a.label,value:euro(payload[0].payload.a)},{color:b.color,label:b.label,value:euro(payload[0].payload.b)},
            {label:"Diferencia",value:euro(payload[0].payload.a-payload[0].payload.b)}]}/>:null}/>
        <Bar dataKey="a" name={a.label} fill={a.color} radius={[4,4,0,0]} maxBarSize={26} cursor={onSelect?"pointer":undefined}>
          {data.map(d=><Cell key={d.key} fillOpacity={!selected||selected===d.key?1:0.45}/>)}
        </Bar>
        <Bar dataKey="b" name={b.label} fill={b.color} radius={[4,4,0,0]} maxBarSize={26} cursor={onSelect?"pointer":undefined}>
          {data.map(d=><Cell key={d.key} fillOpacity={!selected||selected===d.key?1:0.45}/>)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export type Slice={id:string;label:string;value:number;color:string};
/** Agrupa categorías: las 6 mayores con color propio y el resto en "Otros". */
export function topSlices(list:{id:string;label:string;value:number}[],max=6):Slice[]{
  const sorted=[...list].filter(x=>x.value>0).sort((x,y)=>y.value-x.value);
  const top=sorted.slice(0,max).map((x,i)=>({...x,color:SERIES[i]!}));
  const rest=sorted.slice(max).reduce((s,x)=>s+x.value,0);
  return rest>0?[...top,{id:"_otros",label:"Otros",value:Math.round(rest*100)/100,color:OTHER}]:top;
}
/** Anillo con el total en el centro y la leyenda (nombre, importe y %) al lado. */
export function Donut({slices,total,centerLabel,size=200,onSelect}:{slices:Slice[];total:number;centerLabel:string;size?:number;onSelect?:(id:string)=>void}){
  return <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
    <div className="relative shrink-0" style={{width:size,height:size}}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="label" innerRadius="68%" outerRadius="100%" paddingAngle={slices.length>1?1.5:0}
            stroke="var(--obsidian)" strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive
            onClick={(s:any)=>onSelect&&s?.payload?.id&&s.payload.id!=="_otros"&&onSelect(s.payload.id)}>
            {slices.map(s=><Cell key={s.id} fill={s.color} cursor={onSelect&&s.id!=="_otros"?"pointer":undefined}/>)}
          </Pie>
          <Tooltip content={({active,payload}:any)=>active&&payload?.length?<TipBox rows={[{color:payload[0].payload.color,label:payload[0].payload.label,
            value:`${euro(payload[0].payload.value)} · ${total>0?Math.round(payload[0].payload.value/total*100):0} %`}]}/>:null}/>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{centerLabel}</div>
          <div className="tabular text-lg font-semibold">{euro(total,false)}</div></div>
      </div>
    </div>
    <ul className="w-full min-w-0 flex-1 space-y-1.5">
      {slices.map(s=><li key={s.id}>
        <button type="button" disabled={!onSelect||s.id==="_otros"} onClick={()=>onSelect?.(s.id)}
          className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left text-sm enabled:hover:bg-white/[0.04]">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{background:s.color}}/>
          <span className="min-w-0 flex-1 truncate text-platinum/90">{s.label}</span>
          <span className="tabular w-10 text-right text-xs text-muted-foreground">{total>0?Math.round(s.value/total*100):0}%</span>
          <span className="tabular w-16 text-right font-semibold">{euro(s.value,false)}</span>
        </button>
      </li>)}
    </ul>
  </div>;
}

/** Evolución de una sola medida (área suave). */
export function Trend({data,color="var(--series-1)",label,height=200,refValue,refLabel}:{data:{key:string;label:string;v:number|null}[];color?:string;label:string;height?:number;refValue?:number;refLabel?:string}){
  const id="tr"+color.replace(/\W/g,"");
  return <div style={{height}} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{top:10,right:6,left:0,bottom:0}}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.35}/><stop offset="1" stopColor={color} stopOpacity={0}/></linearGradient></defs>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)"/>
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={12}/>
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickFormatter={euroShort} domain={["auto","auto"]}/>
        {refValue!=null&&<ReferenceLine y={refValue} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={refLabel?{value:refLabel,fill:"var(--muted-foreground)",fontSize:10,position:"insideTopRight"}:undefined}/>}
        <Tooltip cursor={{stroke:"var(--hairline)",strokeWidth:1}} content={({active,payload}:any)=>active&&payload?.length?
          <TipBox title={payload[0].payload.label} rows={[{color,label,value:euro(payload[0].payload.v)}]}/>:null}/>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${id})`} connectNulls dot={{r:3,fill:color,stroke:"var(--obsidian)",strokeWidth:2}} activeDot={{r:5}}/>
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}

/** Barras simples de una medida, con estado por barra (p. ej. semanas cobradas / pendientes). */
export function Bars({data,height=180,label,format=euro,refValue,refLabel}:{data:{key:string;label:string;v:number;color?:string;note?:string}[];height?:number;label:string;format?:(v:number)=>string;refValue?:number;refLabel?:string}){
  return <div style={{height}} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{top:10,right:4,left:0,bottom:0}}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)"/>
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={6}/>
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={40} tickFormatter={(v:number)=>format===euro?euroShort(v):String(v)}/>
        {refValue!=null&&<ReferenceLine y={refValue} stroke="var(--gold)" strokeDasharray="4 4" label={refLabel?{value:refLabel,fill:"var(--gold)",fontSize:10,position:"insideTopRight"}:undefined}/>}
        <Tooltip cursor={{fill:"oklch(1 0 0 / 5%)"}} content={({active,payload}:any)=>active&&payload?.length?
          <TipBox title={payload[0].payload.label} rows={[{color:payload[0].payload.color||"var(--series-1)",label:payload[0].payload.note||label,value:format(payload[0].payload.v)}]}/>:null}/>
        <Bar dataKey="v" radius={[4,4,0,0]} maxBarSize={30}>
          {data.map(d=><Cell key={d.key} fill={d.color||"var(--series-1)"}/>)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

/** Línea acumulada frente a un objetivo (p. ej. horas del año frente a 1.225 h). */
export function CumulativeLine({data,color="var(--series-3)",label,target,targetLabel,height=180,format=(v:number)=>String(v)}:{data:{key:string;label:string;v:number}[];color?:string;label:string;target?:number;targetLabel?:string;height?:number;format?:(v:number)=>string}){
  return <div style={{height}} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{top:10,right:6,left:0,bottom:0}}>
        <CartesianGrid vertical={false} stroke="var(--chart-grid)"/>
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval="preserveStartEnd"/>
        <YAxis tickLine={false} axisLine={false} tick={axisTick} width={40} domain={[0,(max:number)=>Math.max(max,target||0)]}/>
        {target!=null&&<ReferenceLine y={target} stroke="var(--gold)" strokeDasharray="4 4" label={{value:targetLabel||"",fill:"var(--gold)",fontSize:10,position:"insideBottomRight"}}/>}
        <Tooltip content={({active,payload}:any)=>active&&payload?.length?<TipBox title={payload[0].payload.label} rows={[{color,label,value:format(payload[0].payload.v)}]}/>:null}/>
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} activeDot={{r:5}}/>
      </LineChart>
    </ResponsiveContainer>
  </div>;
}

/** Barra horizontal de una categoría frente a su límite (presupuesto). Texto siempre visible. */
export function LimitBar({label,spent,limit,icon}:{label:string;spent:number;limit:number;icon?:string}){
  const p=limit>0?Math.round(spent/limit*100):0;
  const tone=spent>limit?"var(--status-critical)":p>=80?"var(--status-warning)":"var(--status-good)";
  const state=spent>limit?"Pasado":p>=80?"Cerca":"Bien";
  return <div className="space-y-1.5">
    <div className="flex items-center gap-2 text-sm">
      {icon&&<span aria-hidden className="w-5 text-center">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[11px] font-semibold" style={{color:tone}}>{state}</span>
      <span className="tabular text-xs text-muted-foreground">{euro(spent,false)} / {euro(limit,false)}</span>
    </div>
    <div className="relative h-2 overflow-hidden rounded-full bg-white/[0.06]">
      <div className="h-full rounded-full transition-[width] duration-700" style={{width:`${Math.min(100,p)}%`,background:tone}}/>
    </div>
  </div>;
}
