import {describe,expect,it} from "vitest";
import {annualData,annualReportPdf} from "./annual-report";
import {DEFAULT_SETTINGS,type Invoice} from "./zzp";

const inv=(o:Partial<Invoice>):Invoice=>({number:"NOD-EVO-2026-001",client:{name:"Evologix B.V."},issue_date:"2026-11-27",due_date:"2026-12-11",lines:[{description:"x",quantity:40,unit:"h",price:25}],vat_rate:21,status:"paid",paid_date:"2026-12-05",...o});
const input={
  invoices:[inv({}),inv({number:"NOD-EVO-2026-002",status:"cancelled"}),inv({number:"NOD-EVO-2025-009",issue_date:"2025-12-01"}),inv({number:"B",status:"draft"})],
  expenses:[{date:"2026-10-03",supplier:"Figma",description:"",amount_incl:18.15,vat_rate:21 as const,vat_amount:3.15,category:"software"},{date:"2026-11-03",supplier:"KPN",description:"",amount_incl:30.25,vat_rate:21 as const,vat_amount:5.25,category:"telefono"}],
  hours:[{date:"2026-11-02",hours:8,kind:"facturable" as const},{date:"2026-11-03",hours:2,kind:"administracion" as const}],
  filings:["2026-Q3"],
  bank:[{date:"2026-12-05",amount:1210,counterparty:"Evologix",iban:"",description:"",balance:null,key:"a"},{date:"2026-12-06",amount:-300,counterparty:"x",iban:"NL00INGB0001234567",description:"",balance:null,key:"b"}],
  settings:{...DEFAULT_SETTINGS,business_name:"Nodalys",personal_iban:"NL00INGB0001234567"},today:"2027-01-10",
};
describe("informe anual",()=>{
  it("solo el año pedido; sin borradores; anuladas contadas aparte",()=>{
    const d=annualData("2026",input);
    expect(d.invoices.map(i=>i.number)).toEqual(["NOD-EVO-2026-001","NOD-EVO-2026-002"]);
    expect(d.cancelled).toBe(1);
    expect(d.summary.invoiced).toBe(1000);expect(d.summary.costs).toBe(40);expect(d.summary.profit).toBe(960);
    expect(d.byCat.map(([k])=>k)).toEqual(["telefono","software"]);
    expect(d.quarters.map(q=>q.filed)).toEqual([false,false,true,false]);
    expect(d.quarters[3]!.payable).toBe(201.6); // 210 − (3,15 + 5,25)
    expect(d.hoursByKind).toEqual([{kind:"facturable",label:"Trabajo para clientes",hours:8},{kind:"administracion",label:"Administración",hours:2}]);
    expect(d.knab).toEqual({in:1210,out:300,private:300,count:2});
    expect(d.hoursMet).toBe(false);
  });
  it("genera un PDF válido",async()=>{
    const blob=await annualReportPdf(annualData("2026",input),input.settings,"2027-01-10");
    const head=new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()).slice(0,5));
    expect(head).toBe("%PDF-");expect(blob.size).toBeGreaterThan(3000);
  });
});
