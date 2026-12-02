// Informe anual de Nodalys en PDF para preparar la aangifte inkomstenbelasting (o dárselo al asesor).
// Datos calculados con la misma lógica de la app (lógica pura en annualData, con tests). No es una declaración.
import {EXPENSE_CATEGORIES,HOURS_KINDS,HOURS_TARGET,invoiceTotals,round2,STATUS_LABEL,vatQuarter,yearSummary,
  type Expense,type HoursEntry,type Invoice,type Settings} from "./zzp";
import type {BankTx} from "./knab";
import {labelTx} from "./knab";

export function annualData(year:string,{invoices,expenses,hours,filings,bank,settings,today}:{invoices:Invoice[];expenses:Expense[];hours:HoursEntry[];filings:string[];bank:BankTx[];settings:Settings;today:string}){
  const summary=yearSummary(year,invoices,expenses,hours,filings,settings,today);
  const inv=invoices.filter(i=>i.issue_date.startsWith(year)&&i.status!=="draft").sort((a,b)=>a.issue_date.localeCompare(b.issue_date)||a.number.localeCompare(b.number));
  const exp=expenses.filter(e=>e.date.startsWith(year)).sort((a,b)=>a.date.localeCompare(b.date));
  const byCat=Object.entries(exp.reduce<Record<string,{net:number;vat:number;n:number}>>((m,e)=>{const c=m[e.category]||{net:0,vat:0,n:0};
    c.net=round2(c.net+e.amount_incl-e.vat_amount);c.vat=round2(c.vat+e.vat_amount);c.n++;m[e.category]=c;return m;},{})).sort((a,b)=>b[1].net-a[1].net);
  const quarters=([1,2,3,4] as const).map(q=>vatQuarter({year:Number(year),q},invoices,expenses,filings,today));
  const hy=hours.filter(h=>h.date.startsWith(year));
  const hoursByKind=Object.entries(HOURS_KINDS).map(([k,label])=>({kind:k,label,hours:round2(hy.filter(h=>h.kind===k).reduce((s,h)=>s+h.hours,0))})).filter(x=>x.hours>0);
  const by=bank.filter(t=>t.date.startsWith(year));
  const own=[settings.personal_iban].filter(Boolean);
  const knab=by.length?{
    in:round2(by.filter(t=>t.amount>0).reduce((s,t)=>s+t.amount,0)),
    out:round2(-by.filter(t=>t.amount<0).reduce((s,t)=>s+t.amount,0)),
    private:round2(-by.filter(t=>t.amount<0&&labelTx(t,invoices,expenses,own,settings.owner_name).kind==="own").reduce((s,t)=>s+t.amount,0)),
    count:by.length,
  }:null;
  return {year,summary,invoices:inv,cancelled:inv.filter(i=>i.status==="cancelled").length,expenses:exp,byCat,quarters,hoursByKind,knab,
    hoursMet:summary.hours>=HOURS_TARGET};
}

const nl=new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR"});
const m=(v:number)=>nl.format(v).replace(/ /g," ");
const d=(iso:string)=>{const x=/^(\d{4})-(\d{2})-(\d{2})/.exec(iso||"");return x?`${x[3]}-${x[2]}-${x[1]}`:iso;};

export async function annualReportPdf(data:ReturnType<typeof annualData>,s:Settings,generated:string):Promise<Blob>{
  const {jsPDF}=await import("jspdf");
  const doc=new jsPDF({unit:"mm",format:"a4"});
  const W=210,L=16,R=W-16,ink:[number,number,number]=[28,24,32],mute:[number,number,number]=[110,104,118],gold:[number,number,number]=[176,138,84];
  let y=0;
  const page=()=>{doc.setFillColor(...gold);doc.rect(0,0,W,3,"F");y=16;};
  const need=(h:number)=>{if(y+h>282){footer();doc.addPage();page();}};
  const footer=()=>{doc.setFontSize(7.5);doc.setTextColor(...mute);
    doc.text(`${s.business_name||"Nodalys"} · Jaaroverzicht ${data.year} · generado con My Finance el ${d(generated)} · documento de apoyo, no es una declaración`,L,290);
    doc.text(String(doc.getNumberOfPages()),R,290,{align:"right"});};
  const h1=(t:string,sub?:string)=>{need(16);y+=4;doc.setFont("helvetica","bold");doc.setFontSize(12.5);doc.setTextColor(...ink);doc.text(t,L,y);
    if(sub){doc.setFont("helvetica","normal");doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(sub,R,y,{align:"right"});}
    y+=2;doc.setDrawColor(...gold);doc.line(L,y,R,y);y+=6;};
  type Col={t:string;w:number;a?:"right"};
  const table=(cols:Col[],rows:string[][],total?:string[])=>{
    const px=(i:number,x:number)=>{const c=cols[i]!;return c.a==="right"?x+c.w:x+(i>0&&cols[i-1]!.a==="right"?4:0);};
    const head=()=>{doc.setFont("helvetica","bold");doc.setFontSize(8);doc.setTextColor(...mute);let x=L;
      cols.forEach((c,i)=>{doc.text(c.t,px(i,x),y,{align:c.a==="right"?"right":"left"});x+=c.w;});y+=2;doc.setDrawColor(225,220,214);doc.line(L,y,R,y);y+=4.5;};
    need(14);head();
    doc.setFont("helvetica","normal");doc.setFontSize(8.5);doc.setTextColor(...ink);
    for(const r of rows){
      if(y>278){footer();doc.addPage();page();head();doc.setFont("helvetica","normal");doc.setFontSize(8.5);doc.setTextColor(...ink);}
      let x=L;r.forEach((v,i)=>{const c=cols[i]!;const txt=(doc.splitTextToSize(v,c.w-2) as string[])[0]||"";doc.text(txt,px(i,x),y,{align:c.a==="right"?"right":"left"});x+=c.w;});y+=5;
    }
    if(total){doc.setDrawColor(...gold);doc.line(L,y-3,R,y-3);doc.setFont("helvetica","bold");let x=L;
      total.forEach((v,i)=>{const c=cols[i]!;doc.text(v,px(i,x),y+1,{align:c.a==="right"?"right":"left"});x+=c.w;});y+=7;doc.setFont("helvetica","normal");}
    if(!rows.length){doc.setTextColor(...mute);doc.text("Sin datos.",L,y);y+=6;doc.setTextColor(...ink);}
  };
  const kv=(rows:[string,string,boolean?][])=>{doc.setFontSize(9.5);for(const [k,v,b] of rows){need(7);doc.setFont("helvetica",b?"bold":"normal");doc.setTextColor(...(b?ink:mute));doc.text(k,L,y);doc.setTextColor(...ink);doc.text(v,R,y,{align:"right"});y+=6;}};

  page();
  doc.setFont("helvetica","bold");doc.setFontSize(22);doc.setTextColor(...ink);doc.text(`Jaaroverzicht ${data.year}`,L,y+6);
  doc.setFont("helvetica","normal");doc.setFontSize(10);doc.setTextColor(...mute);doc.text("Informe anual de la empresa · para la aangifte inkomstenbelasting",L,y+13);
  doc.setTextColor(...ink);doc.setFontSize(9.5);
  [s.business_name,s.owner_name,[s.address,s.postal_city].filter(Boolean).join(", "),[s.kvk&&`KVK ${s.kvk}`,s.vat_id&&`Btw-id ${s.vat_id}`].filter(Boolean).join(" · ")]
    .filter(Boolean).forEach((t,i)=>doc.text(String(t),L,y+22+i*5));
  y+=22+4*5+4;

  const S=data.summary;
  h1("1. Resumen · Samenvatting","Importes sin BTW");
  kv([["Facturado (omzet)",m(S.invoiced)],["Gastos de empresa (kosten)",m(S.costs)],["Beneficio (winst)",m(S.profit),true],
    ["Cobrado en el año",m(S.collected)],["Pendiente de cobro a fecha del informe (con BTW)",m(S.outstanding)],
    [`Horas registradas (urencriterium ${HOURS_TARGET} h)`,`${S.hours.toLocaleString("es-ES")} h · ${data.hoursMet?"cumple":"no cumple"}`],
    [`Reserva estimada impuesto renta (${s.ib_reserve_pct} %)`,m(S.ibReserve)]]);
  doc.setFontSize(8);doc.setTextColor(...mute);
  need(10);doc.text(doc.splitTextToSize(`Sin ${HOURS_TARGET} h no aplica la zelfstandigenaftrek ni la startersaftrek. La reserva es una estimación de la app, no un cálculo fiscal.`,R-L) as string[],L,y);y+=10;

  h1("2. Facturas · Verkoopfacturen",`${data.invoices.length} emitidas${data.cancelled?` · ${data.cancelled} anuladas`:""}`);
  const live=data.invoices.filter(i=>i.status!=="cancelled");
  table([{t:"Nº",w:34},{t:"Fecha",w:20},{t:"Cliente",w:38},{t:"Base",w:22,a:"right"},{t:"BTW",w:18,a:"right"},{t:"Total",w:22,a:"right"},{t:"Estado",w:24}],
    data.invoices.map(i=>{const t=invoiceTotals(i);return [i.number,d(i.issue_date),i.client.name,m(t.net),m(t.vat),m(t.total),STATUS_LABEL[i.status]];}),
    ["Total","","",m(round2(live.reduce((s,i)=>s+invoiceTotals(i).net,0))),m(round2(live.reduce((s,i)=>s+invoiceTotals(i).vat,0))),m(round2(live.reduce((s,i)=>s+invoiceTotals(i).total,0))),""]);

  h1("3. Gastos por categoría · Kosten per categorie");
  table([{t:"Categoría",w:96},{t:"Nº",w:16,a:"right"},{t:"Base",w:33,a:"right"},{t:"BTW",w:33,a:"right"}],
    data.byCat.map(([k,v])=>[EXPENSE_CATEGORIES[k]||k,String(v.n),m(v.net),m(v.vat)]),
    ["Total",String(data.expenses.length),m(S.costs),m(round2(data.expenses.reduce((s,e)=>s+e.vat_amount,0)))]);

  h1("4. BTW por trimestre · Omzetbelasting");
  table([{t:"Trimestre",w:26},{t:"Base facturada",w:34,a:"right"},{t:"BTW facturas",w:32,a:"right"},{t:"Voorbelasting",w:32,a:"right"},{t:"Saldo",w:26,a:"right"},{t:"Estado",w:28}],
    data.quarters.map(q=>[q.label,m(q.revenue),m(q.output),m(q.input),m(q.payable),q.filed?"Declarado":q.status==="open"?"En curso":"Sin marcar"]),
    ["Total",m(round2(data.quarters.reduce((s,q)=>s+q.revenue,0))),m(round2(data.quarters.reduce((s,q)=>s+q.output,0))),m(round2(data.quarters.reduce((s,q)=>s+q.input,0))),m(round2(data.quarters.reduce((s,q)=>s+q.payable,0))),""]);

  h1("5. Horas · Urenregistratie");
  table([{t:"Tipo",w:130},{t:"Horas",w:48,a:"right"}],data.hoursByKind.map(h=>[h.label,h.hours.toLocaleString("es-ES")]),["Total",S.hours.toLocaleString("es-ES")]);

  if(data.knab){h1("6. Cuenta de empresa (Knab)",`${data.knab.count} movimientos`);
    kv([["Entradas",m(data.knab.in)],["Salidas",m(data.knab.out)],["De ellas, retiradas a tu cuenta personal (privé-opname)",m(data.knab.private)]]);}

  h1("Detalle de gastos · Kostenspecificatie");
  table([{t:"Fecha",w:20},{t:"Proveedor",w:52},{t:"Categoría",w:50},{t:"Base",w:28,a:"right"},{t:"BTW",w:28,a:"right"}],
    data.expenses.map(e=>[d(e.date),e.supplier,EXPENSE_CATEGORIES[e.category]||e.category,m(round2(e.amount_incl-e.vat_amount)),m(e.vat_amount)]));
  footer();
  return doc.output("blob");
}

export async function downloadAnnualReport(data:ReturnType<typeof annualData>,s:Settings,generated:string){
  const blob=await annualReportPdf(data,s,generated);
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`Jaaroverzicht-${(s.business_name||"Nodalys").replace(/[^\w-]+/g,"")}-${data.year}.pdf`;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
