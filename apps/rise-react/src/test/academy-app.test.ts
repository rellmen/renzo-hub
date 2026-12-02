import {describe,expect,it} from "vitest";
import {academyAppUrl,academyPathFor,ACADEMY_PRODUCTION_URL,ACADEMY_STAGING_URL} from "@/lib/academy-app.mjs";

describe("acceso a Rise Academy desde Rise",()=>{
  it("producción abre producción; staging y previews abren staging",()=>{
    expect(academyAppUrl("renzo-hub.vercel.app","/")).toBe(ACADEMY_PRODUCTION_URL+"/");
    expect(academyAppUrl("renzo-hub-2-1-staging.vercel.app","/progreso")).toBe(ACADEMY_STAGING_URL+"/progreso");
    expect(academyAppUrl("localhost")).toBe(ACADEMY_STAGING_URL+"/");
    expect(academyAppUrl("renzo-hub.vercel.app","//evil.example")).toBe(ACADEMY_PRODUCTION_URL+"/");
  });
  it("las rutas antiguas abren la pantalla equivalente",()=>{
    expect(academyPathFor("/academy")).toBe("/");
    expect(academyPathFor("/academia",{leccion:"m01-l01"})).toBe("/leccion/m01-l01");
    expect(academyPathFor("/academia",{v:"examenes"})).toBe("/examenes");
    expect(academyPathFor("/academia",{v:"cursos",curso:"economia"})).toBe("/estudiar?materia=economia");
    expect(academyPathFor("/academia",{v:"resultados"})).toBe("/progreso");
    expect(academyPathFor("/aprender",{idioma:"en"})).toBe("/estudiar?materia=en");
    expect(academyPathFor("/aprender",{idioma:"uoc"})).toBe("/estudiar?materia=ingles");
    expect(academyPathFor("/academia",{leccion:"../../x"})).toBe("/");
  });
});
