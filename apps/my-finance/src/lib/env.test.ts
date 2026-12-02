import {describe,expect,it} from "vitest";
import {backendEnvironmentForHost,verifyNocturneBackendIsolation,SUPABASE_PRODUCTION_URL,SUPABASE_STAGING_URL} from "@/lib/nocturne-environment.mjs";
const key="sb_publishable_xxxxxxxxxxxxxxxxxxxx";
describe("aislamiento de entornos de My Finance",()=>{
 it("producción solo en sus dominios",()=>{
  expect(backendEnvironmentForHost("rise-my-finance.vercel.app")).toBe("production");
  expect(backendEnvironmentForHost("rise-my-finance-renzojesus99-1996.vercel.app")).toBe("production");
 });
 it("cualquier preview es staging",()=>{
  expect(backendEnvironmentForHost("rise-my-finance-git-feature-my-finance-app-renzojesus99-1996.vercel.app")).toBe("staging");
  expect(backendEnvironmentForHost("rise-my-finance-abc123xyz-renzojesus99-1996.vercel.app")).toBe("staging");
 });
 it("una preview no puede conectarse a producción",()=>{
  expect(()=>verifyNocturneBackendIsolation({supabaseUrl:SUPABASE_PRODUCTION_URL,publishableKey:key},{hostname:"rise-my-finance-git-x-renzojesus99-1996.vercel.app"})).toThrow();
  expect(verifyNocturneBackendIsolation({supabaseUrl:SUPABASE_STAGING_URL,publishableKey:key},{hostname:"rise-my-finance-git-x-renzojesus99-1996.vercel.app"}).supabaseUrl).toBe(SUPABASE_STAGING_URL);
  expect(()=>verifyNocturneBackendIsolation({supabaseUrl:SUPABASE_STAGING_URL,publishableKey:key},{hostname:"rise-my-finance.vercel.app"})).toThrow();
 });
});
