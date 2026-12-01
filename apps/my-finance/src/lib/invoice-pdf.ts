// Factura en PDF generada en el navegador (jsPDF). No sale nada del dispositivo.
// Incluye lo que exige una factura en NL: datos de la empresa (KVK, btw-id), número único,
// fechas, cliente, descripción, base, tipo y cuota de BTW, total y forma de pago.
import {invoiceTotals,type Invoice,type Settings} from "./zzp";

const nl=new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR"});
const money=(v:number)=>nl.format(v).replace(/ /g," ");
const date=(iso:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||"");return m?`${m[3]}-${m[2]}-${m[1]}`:iso;};

export async function invoicePdf(inv:Invoice,s:Settings):Promise<Blob>{
  const {jsPDF}=await import("jspdf");
  const doc=new jsPDF({unit:"mm",format:"a4"});
  const W=210,L=18,R=W-18;
  const gold:[number,number,number]=[176,138,84],ink:[number,number,number]=[28,24,32],mute:[number,number,number]=[110,104,118];
  const t=invoiceTotals(inv);

  doc.setFillColor(...gold);doc.rect(0,0,W,4,"F");
  doc.setTextColor(...ink);doc.setFont("helvetica","bold");doc.setFontSize(20);
  doc.text(s.business_name||"—",L,22);
  doc.setFont("helvetica","normal");doc.setFontSize(9);doc.setTextColor(...mute);
  const own=[s.owner_name,s.address,s.postal_city,s.email,s.phone].filter(Boolean);
  own.forEach((line,i)=>doc.text(line,L,29+i*4.4));
  const ids=[s.kvk&&`KVK ${s.kvk}`,s.vat_id&&`Btw-id ${s.vat_id}`,s.iban&&`IBAN ${s.iban}`].filter(Boolean) as string[];
  ids.forEach((line,i)=>doc.text(line,R,29+i*4.4,{align:"right"}));

  doc.setTextColor(...ink);doc.setFont("helvetica","bold");doc.setFontSize(26);
  doc.text("FACTUUR",L,62);
  doc.setFontSize(9);doc.setFont("helvetica","normal");doc.setTextColor(...mute);
  const meta:[string,string][]=[["Factuurnummer",inv.number],["Factuurdatum",date(inv.issue_date)],["Vervaldatum",date(inv.due_date)]];
  if(inv.service_period)meta.push(["Periode",inv.service_period]);
  meta.forEach(([k,v],i)=>{doc.setTextColor(...mute);doc.text(k,L,72+i*5);doc.setTextColor(...ink);doc.text(v,L+32,72+i*5);});

  doc.setTextColor(...mute);doc.text("Factuur aan",120,72);
  doc.setTextColor(...ink);doc.setFont("helvetica","bold");doc.text(inv.client.name,120,77);
  doc.setFont("helvetica","normal");
  [inv.client.address,inv.client.kvk&&`KVK ${inv.client.kvk}`,inv.client.vat&&`Btw-id ${inv.client.vat}`,inv.client.email]
    .filter(Boolean).flatMap(l=>doc.splitTextToSize(String(l),72) as string[]).forEach((l,i)=>doc.text(l,120,82+i*4.6));

  let y=104;
  doc.setFillColor(244,240,234);doc.rect(L,y-5,R-L,8,"F");
  doc.setFont("helvetica","bold");doc.setTextColor(...ink);
  doc.text("Omschrijving",L+2,y);doc.text("Aantal",128,y,{align:"right"});doc.text("Prijs",156,y,{align:"right"});doc.text("Bedrag",R-2,y,{align:"right"});
  doc.setFont("helvetica","normal");y+=8;
  for(const l of inv.lines){
    const desc=doc.splitTextToSize(l.description,95) as string[];
    if(y+desc.length*4.6>250){doc.addPage();y=24;}
    doc.text(desc,L+2,y);
    doc.text(`${String(l.quantity).replace(".",",")} ${l.unit||""}`.trim(),128,y,{align:"right"});
    doc.text(money(l.price),156,y,{align:"right"});
    doc.text(money(Math.round(l.quantity*l.price*100)/100),R-2,y,{align:"right"});
    y+=desc.length*4.6+2.5;
    doc.setDrawColor(230,226,220);doc.line(L,y-1.5,R,y-1.5);y+=2;
  }
  y+=4;
  const row=(k:string,v:string,bold=false)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setTextColor(...(bold?ink:mute));doc.text(k,150,y,{align:"right"});doc.setTextColor(...ink);doc.text(v,R-2,y,{align:"right"});y+=6;};
  row("Subtotaal",money(t.net));
  row(`Btw ${inv.vat_rate}%`,money(t.vat));
  doc.setDrawColor(...gold);doc.line(118,y-3.5,R,y-3.5);y+=1;
  doc.setFontSize(12);row("Totaal",money(t.total),true);doc.setFontSize(9);

  y+=8;doc.setFont("helvetica","normal");doc.setTextColor(...mute);
  const pay=`Gelieve het totaalbedrag van ${money(t.total)} uiterlijk ${date(inv.due_date)} over te maken${s.iban?` naar ${s.iban}`:""} t.n.v. ${s.business_name||s.owner_name}, onder vermelding van factuurnummer ${inv.number}.`;
  doc.text(doc.splitTextToSize(pay,R-L) as string[],L,y);
  if(inv.notes){y+=12;doc.text(doc.splitTextToSize(inv.notes,R-L) as string[],L,y);}
  doc.setFillColor(...gold);doc.rect(0,293,W,4,"F");
  return doc.output("blob");
}

export async function downloadInvoice(inv:Invoice,s:Settings){
  const blob=await invoicePdf(inv,s);
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`${inv.number}.pdf`;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
