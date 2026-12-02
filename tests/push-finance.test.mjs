import test from "node:test";
import assert from "node:assert/strict";
import {financeNotices,isFinanceSub,quarterDeadline} from "../supabase/functions/push-notify/finance.mjs";

const settings={business_name:"Nodalys"};
const inv={number:"NOD-EVO-2026-001",client:{name:"Evologix"},issue_date:"2026-11-27",due_date:"2026-12-11",lines:[{quantity:38,price:25}],vat_rate:21,status:"sent"};
const at=(today,weekday,mode="digest",extra={})=>financeNotices({settings,invoices:[inv],expenses:[],filings:[],timer:null,...extra},{today,weekday,nowMs:Date.parse(today+"T09:00:00Z"),mode});

test("solo los dispositivos de My Finance",()=>{
 assert.equal(isFinanceSub({label:"My Finance · iPhone"}),true);
 assert.equal(isFinanceSub({label:"iPhone"}),false);
});
test("BTW: aviso a 14, 7, 3, 1 y 0 días del plazo del trimestre cerrado",()=>{
 assert.equal(quarterDeadline({year:2026,q:4}),"2027-01-31");
 const n=at("2027-01-17",0).find(x=>x.tag==="fin-btw");
 assert.ok(n);assert.match(n.title,/quedan 14 días/);assert.match(n.body,/A pagar 199,50 €/);assert.equal(n.url,"/zzp?t=btw");
 assert.equal(at("2027-01-16",6).find(x=>x.tag==="fin-btw"),undefined);
 assert.match(at("2027-01-31",0).find(x=>x.tag==="fin-btw").title,/Hoy termina/);
 assert.equal(at("2027-01-17",0,"digest",{filings:["2026-Q4"]}).find(x=>x.tag==="fin-btw"),undefined);
});
test("nómina los miércoles; factura vencida una vez; temporizador > 10 h",()=>{
 assert.ok(at("2026-12-16",3).some(x=>x.tag==="fin-payday"));
 assert.ok(!at("2026-12-17",4).some(x=>x.tag==="fin-payday"));
 assert.ok(!at("2026-12-16",3,"new").some(x=>x.tag==="fin-payday"));
 const o=at("2026-12-12",6,"new").find(x=>x.tag==="fin-overdue");
 assert.match(o.body,/1149,50 €/);
 assert.equal(financeNotices({settings,invoices:[inv]},{today:"2026-12-12",weekday:6,nowMs:0,mode:"new"},new Set(["fin-overdue:NOD-EVO-2026-001"])).length,0);
 const t=financeNotices({settings,timer:{started_at:"2026-12-01T06:00:00Z"}},{today:"2026-12-01",weekday:2,nowMs:Date.parse("2026-12-01T17:30:00Z"),mode:"new"});
 assert.match(t[0].body,/11 h/);
 assert.equal(financeNotices({settings,timer:{started_at:"2026-12-01T09:00:00Z"}},{today:"2026-12-01",weekday:2,nowMs:Date.parse("2026-12-01T17:30:00Z"),mode:"new"}).length,0);
});
test("cada aviso se puede apagar en Ajustes",()=>{
 const s={...settings,notify:{payday:false,invoices:false}};
 assert.equal(financeNotices({settings:s,invoices:[inv]},{today:"2026-12-16",weekday:3,nowMs:0,mode:"digest"}).length,0);
});
