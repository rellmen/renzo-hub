// Rise Academy es una app propia desde el 02-12-2026 (decisión de Renzo): Rise solo deja un acceso.
// Mismo entorno que la Rise abierta: producción abre producción y staging/previews abren staging.
import {backendEnvironmentForHost} from "./nocturne-environment.mjs";

export const ACADEMY_PRODUCTION_URL="https://rise-academy-five.vercel.app";
export const ACADEMY_STAGING_URL="https://rise-academy-git-staging-renzojesus99-1996.vercel.app";

/** Traduce una ruta antigua de Rise (/academy, /academia, /aprender) a la pantalla equivalente de Rise Academy. */
export function academyPathFor(route,search={}){
  const s=search&&typeof search==="object"?search:{};
  const slug=(v)=>typeof v==="string"&&/^[a-z0-9-]{2,64}$/.test(v)?v:null;
  if(route==="/academia"){
    if(slug(s.leccion))return `/leccion/${s.leccion}`;
    if(s.v==="examenes")return "/examenes";
    if(s.v==="practicar")return "/repasar?t=practica";
    if(s.v==="resultados")return "/progreso";
    if(s.v==="plan")return "/ajustes";
    if(s.v==="cursos")return slug(s.curso)?`/estudiar?materia=${s.curso}`:"/estudiar";
    return "/";
  }
  if(route==="/aprender"){
    if(s.idioma==="nl"||s.idioma==="en")return `/estudiar?materia=${s.idioma}`;
    if(s.idioma==="uoc")return "/estudiar?materia=ingles";
    return "/estudiar?materia=nl";
  }
  return "/";
}

export function academyAppUrl(hostname,path="/"){
  const base=backendEnvironmentForHost(hostname)==="production"?ACADEMY_PRODUCTION_URL:ACADEMY_STAGING_URL;
  const p=typeof path==="string"&&path.startsWith("/")&&!path.startsWith("//")?path:"/";
  return base+p;
}
