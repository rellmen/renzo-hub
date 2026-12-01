import {describe,expect,it} from "vitest";
import {clock,entryFromTimer,fromLocal,hoursBetween,localDate,localTime,clientCode,invoiceDisplayStatus,invoiceTotals,nextInvoiceNumber,quarterDeadline,quarterOf,quarterRange,validateInvoice,vatFromGross,vatQuarter,vatQuarters,yearSummary,hoursByWeek,type Invoice,type Expense} from "./zzp";

const inv=(o:Partial<Invoice>={}):Invoice=>({number:"NOD-EVO-2026-001",client:{name:"Evologix B.V."},issue_date:"2026-11-27",due_date:"2026-12-11",
 lines:[{description:"Koeriersdiensten",quantity:40,unit:"h",price:25}],vat_rate:21,status:"sent",...o});
const exp=(o:Partial<Expense>={}):Expense=>({date:"2026-11-10",supplier:"KPN",description:"Móvil",amount_incl:30.25,vat_rate:21,vat_amount:5.25,category:"telefono",...o});

describe("facturas",()=>{
 it("calcula base, BTW y total",()=>{expect(invoiceTotals(inv())).toEqual({net:1000,vat:210,total:1210});});
 it("redondea cada línea a céntimos",()=>{expect(invoiceTotals(inv({lines:[{description:"x",quantity:1.333,unit:"h",price:25}]})).net).toBe(33.33);});
 it("marca vencida una enviada pasado el vencimiento",()=>{
  expect(invoiceDisplayStatus(inv(),"2026-12-12")).toBe("overdue");
  expect(invoiceDisplayStatus(inv(),"2026-12-11")).toBe("sent");
  expect(invoiceDisplayStatus(inv({status:"paid",paid_date:"2026-12-01"}),"2027-01-01")).toBe("paid");
 });
 it("genera el código de cliente y el siguiente número",()=>{
  expect(clientCode("Evologix B.V.")).toBe("EVO");
  expect(clientCode("ÁB")).toBe("ABX");
  expect(nextInvoiceNumber(["NOD-EVO-2026-001","NOD-EVO-2026-007","NOD-ABC-2026-020"],"NOD","Evologix B.V.","2026")).toBe("NOD-EVO-2026-008");
  expect(nextInvoiceNumber([],"nod","Evologix","2027")).toBe("NOD-EVO-2027-001");
 });
 it("valida datos obligatorios y número duplicado",()=>{
  expect(validateInvoice(inv())).toBeNull();
  expect(validateInvoice(inv(),["NOD-EVO-2026-001"])).toMatch(/ya existe/);
  expect(validateInvoice(inv({due_date:"2026-11-01"}))).toMatch(/vencimiento/);
  expect(validateInvoice(inv({status:"paid",paid_date:null}))).toMatch(/cobro/);
 });
});

describe("BTW trimestral",()=>{
 it("trimestres, rangos y plazos",()=>{
  expect(quarterOf("2026-11-27")).toEqual({year:2026,q:4});
  expect(quarterRange({year:2026,q:4})).toEqual({start:"2026-10-01",end:"2026-12-31"});
  expect(quarterDeadline({year:2026,q:4})).toBe("2027-01-31");
  expect(quarterDeadline({year:2026,q:1})).toBe("2026-04-30");
  expect(quarterDeadline({year:2026,q:2})).toBe("2026-07-31");
 });
 it("BTW incluido en un importe",()=>{expect(vatFromGross(121,21)).toBe(21);expect(vatFromGross(109,9)).toBe(9);});
 it("a pagar = repercutido − soportado; borradores no cuentan",()=>{
  const q=vatQuarter({year:2026,q:4},[inv(),inv({number:"B",status:"draft"})],[exp()],[],"2026-12-01");
  expect(q.output).toBe(210);expect(q.input).toBe(5.25);expect(q.payable).toBe(204.75);expect(q.status).toBe("open");
 });
 it("estados: pendiente tras cerrar, tarde tras el plazo, declarado",()=>{
  expect(vatQuarter({year:2026,q:4},[inv()],[],[],"2027-01-15").status).toBe("due");
  expect(vatQuarter({year:2026,q:4},[inv()],[],[],"2027-02-01").status).toBe("late");
  expect(vatQuarter({year:2026,q:4},[inv()],[],["2026-Q4"],"2027-02-01").status).toBe("filed");
 });
 it("lista desde el inicio de actividad hasta hoy",()=>{
  const qs=vatQuarters([inv()],[],[],"2027-02-10","2026-09-01");
  expect(qs.map(q=>q.key)).toEqual(["2027-Q1","2026-Q4","2026-Q3"]);
 });
});

describe("resumen del año",()=>{
 it("beneficio, reserva y BTW pendiente",()=>{
  const y=yearSummary("2026",[inv(),inv({number:"2",status:"paid",paid_date:"2026-10-20",issue_date:"2026-10-05",due_date:"2026-10-19"})],[exp()],[{date:"2026-11-02",hours:10,kind:"facturable"}],[],{ib_reserve_pct:30},"2026-12-01");
  expect(y.invoiced).toBe(2000);expect(y.collected).toBe(1000);
  expect(y.outstanding).toBe(1210);expect(y.costs).toBe(25);expect(y.profit).toBe(1975);
  expect(y.ibReserve).toBe(592.5);expect(y.vatOwed).toBe(414.75);expect(y.reserveTotal).toBe(1007.25);
  expect(y.hours).toBe(10);expect(y.byMonth[10]!.invoiced).toBe(1000);
 });
 it("sin beneficio no reserva nada",()=>{
  expect(yearSummary("2026",[],[exp()],[],[],{ib_reserve_pct:30},"2026-12-01").ibReserve).toBe(0);
 });
 it("horas por semana",()=>{
  const w=hoursByWeek([{date:"2026-11-30",hours:3,kind:"facturable"},{date:"2026-12-01",hours:2,kind:"administracion"}],"2026-12-01",2);
  expect(w).toEqual([{week:"2026-11-23",hours:0},{week:"2026-11-30",hours:5}]);
 });
});

describe("ritmo de horas",()=>{
 it("se calcula desde el inicio de actividad si empezó ese año",()=>{
  const y=yearSummary("2026",[],[],[{date:"2026-09-10",hours:61,kind:"facturable"}],[],{ib_reserve_pct:30,started:"2026-09-01"},"2026-09-30");
  expect(y.hoursPace).toBe(248.07); // 61 h en 30 días × 122 días de actividad del año
 });
});

describe("temporizador",()=>{
 it("convierte hora local de Ámsterdam con horario de invierno y verano",()=>{
  expect(fromLocal("2026-12-01","09:30")).toBe("2026-12-01T08:30:00.000Z");
  expect(fromLocal("2026-07-01","09:30")).toBe("2026-07-01T07:30:00.000Z");
  expect(localTime("2026-12-01T08:30:00.000Z")).toBe("09:30");
  expect(localDate("2026-12-01T23:30:00.000Z")).toBe("2026-12-02");
 });
 it("calcula horas a minutos y el reloj",()=>{
  expect(hoursBetween("2026-12-01T08:00:00Z","2026-12-01T12:45:00Z")).toBe(4.75);
  expect(hoursBetween("2026-12-01T08:00:00Z","2026-12-01T08:20:00Z")).toBe(0.33);
  expect(clock(3723000)).toBe("01:02:03");
 });
 it("crea el registro con inicio y fin; la fecha es la del inicio",()=>{
  const r=entryFromTimer({started_at:"2026-11-30T21:00:00Z",kind:"facturable",note:"Isero"},"2026-11-30T21:00:00Z","2026-11-30T23:30:00Z");
  expect(r.error).toBeNull();expect(r.entry).toMatchObject({date:"2026-11-30",hours:2.5,kind:"facturable",start:"2026-11-30T21:00:00Z"});
 });
 it("rechaza fin anterior, más de 16 h y futuro",()=>{
  const t={started_at:"2026-11-30T08:00:00Z",kind:"facturable" as const};
  expect(entryFromTimer(t,"2026-11-30T08:00:00Z","2026-11-30T07:00:00Z").error).toMatch(/posterior/);
  expect(entryFromTimer(t,"2026-11-30T08:00:00Z","2026-12-01T08:00:00Z").error).toMatch(/16 h/);
  expect(entryFromTimer(t,"2099-01-01T08:00:00Z","2099-01-01T09:00:00Z").error).toMatch(/futuro/);
 });
});
