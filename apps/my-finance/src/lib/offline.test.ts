import {describe,expect,it} from "vitest";
import {isPlainJson,shouldPersist} from "./offline";

const q=(key:unknown[],data:unknown,status="success")=>({queryKey:key,state:{status,data}} as any);
describe("copia sin conexión",()=>{
  it("acepta solo JSON simple",()=>{
    expect(isPlainJson({a:[1,"x",null,{b:true}],c:undefined})).toBe(true);
    expect(isPlainJson({f:()=>1})).toBe(false);
    expect(isPlainJson({d:new Date()})).toBe(false);
    expect(isPlainJson(new Map())).toBe(false);
    expect(isPlainJson({n:Number.NaN})).toBe(false);
  });
  it("guarda solo las consultas de lectura previstas",()=>{
    expect(shouldPersist(q(["zzp","u1"],{invoices:[]}))).toBe(true);
    expect(shouldPersist(q(["gastos-bank","u1"],{items:[],months:[]}))).toBe(true);
    expect(shouldPersist(q(["receipts","u1"],[]))).toBe(false);
    expect(shouldPersist(q(["payroll-upload-status"],{configured:true}))).toBe(false);
    expect(shouldPersist(q(["zzp","u1"],undefined,"error"))).toBe(false);
    expect(shouldPersist(q(["money-real","u1"],{summary:()=>0}))).toBe(false);
  });
});
