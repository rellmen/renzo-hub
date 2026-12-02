import {describe,expect,it} from "vitest";
import {amountOf,dateOf,labelTx,lastBalance,parseKnabCsv,KnabError} from "./knab";
import type {Invoice} from "./zzp";

const csv=`KNAB EXPORT;;;;;;;;;;;;;;;
Rekeningnummer;Transactiedatum;Valutacode;CreditDebet;Bedrag;Tegenrekeningnummer;Tegenrekeninghouder;Valutadatum;Betaalwijze;Omschrijving;Type betaling;Machtigingsnummer;Incassant ID;Adres;Referentie;Boekdatum
"NL00KNAB0000000001";"10-12-2026";"EUR";"C";"1210,00";"NL11RABO0123456789";"Evologix B.V.";"10-12-2026";"Overboeking";"Factuur NOD-EVO-2026-001";"";"";"";"";"";"10-12-2026"
"NL00KNAB0000000001";"12-12-2026";"EUR";"D";"18,15";"";"Figma Inc";"12-12-2026";"Betaalpas";"Figma plan";"";"";"";"";"";"12-12-2026"
"NL00KNAB0000000001";"15-12-2026";"EUR";"D";"500,00";"NL22INGB0001234567";"R J Llontop Mendoza";"15-12-2026";"Overboeking";"Prive";"";"";"";"";"";"15-12-2026"
"NL00KNAB0000000001";"15-12-2026";"EUR";"D";"500,00";"NL22INGB0001234567";"R J Llontop Mendoza";"15-12-2026";"Overboeking";"Prive";"";"";"";"";"";"15-12-2026"`;

const inv=(o:Partial<Invoice>={}):Invoice=>({number:"NOD-EVO-2026-001",client:{name:"Evologix B.V."},issue_date:"2026-11-27",due_date:"2026-12-11",lines:[{description:"x",quantity:40,unit:"h",price:25}],vat_rate:21,status:"sent",...o});

describe("Knab CSV",()=>{
 it("lee importes y fechas en los formatos habituales",()=>{
  expect(amountOf("1.234,56")).toBe(1234.56);expect(amountOf("-18,15")).toBe(-18.15);expect(amountOf("1,234.56")).toBe(1234.56);expect(amountOf("x")).toBeNull();
  expect(dateOf("10-12-2026")).toBe("2026-12-10");expect(dateOf("2026-12-10")).toBe("2026-12-10");expect(dateOf("1/2/2026")).toBe("2026-02-01");expect(dateOf("31-02-2026")).toBeNull();
 });
 it("salta la línea KNAB EXPORT, aplica el signo C/D y numera repetidos",()=>{
  const r=parseKnabCsv(csv);
  expect(r.rows).toHaveLength(4);expect(r.from).toBe("2026-12-10");expect(r.to).toBe("2026-12-15");
  expect(r.rows[0]).toMatchObject({date:"2026-12-10",amount:1210,counterparty:"Evologix B.V.",iban:"NL11RABO0123456789"});
  expect(r.rows[1]!.amount).toBe(-18.15);
  expect(r.rows[2]!.key).not.toBe(r.rows[3]!.key);
 });
 it("explica qué columnas encontró si no lo reconoce",()=>{
  expect(()=>parseKnabCsv("a;b;c\n1;2;3")).toThrow(KnabError);
  expect(()=>parseKnabCsv("a;b;c\n1;2;3")).toThrow(/a;b;c/);
 });
 it("empareja cobro con factura, retirada propia y gasto registrado",()=>{
  const r=parseKnabCsv(csv).rows;
  expect(labelTx(r[0]!,[inv()],[],[],"")).toEqual({kind:"invoice",number:"NOD-EVO-2026-001",state:"suggest"});
  expect(labelTx(r[0]!,[inv({status:"paid",paid_date:"2026-12-10"})],[],[],"")).toMatchObject({state:"paid"});
  expect(labelTx(r[2]!,[],[],["NL22 INGB 0001 2345 67"],"")).toEqual({kind:"own"});
  expect(labelTx(r[2]!,[],[],[],"Renzo Llontop Mendoza")).toEqual({kind:"own"});
  expect(labelTx(r[1]!,[],[{date:"2026-12-12",supplier:"Figma",description:"",amount_incl:18.15,vat_rate:21,vat_amount:3.15,category:"software"}],[],"")).toEqual({kind:"expense",state:"registered"});
  expect(labelTx(r[1]!,[],[],[],"")).toEqual({kind:"none"});
 });
 it("no empareja un cobro con importe distinto",()=>{
  const tx={...parseKnabCsv(csv).rows[0]!,amount:1000,description:"pago"};
  expect(labelTx(tx,[inv()],[],[],"").kind).toBe("none");
 });
 it("saldo: el último disponible",()=>{
  expect(lastBalance([{date:"2026-12-01",balance:10},{date:"2026-12-05",balance:30},{date:"2026-12-06",balance:null}])).toEqual({amount:30,date:"2026-12-05"});
  expect(lastBalance([{date:"2026-12-01",balance:null}])).toBeNull();
 });
});
