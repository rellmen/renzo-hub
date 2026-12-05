// Tema claro / oscuro de Rise Desk. Preferencia por dispositivo (localStorage); por defecto, la del sistema.
export type ThemePref="auto"|"light"|"dark";
const KEY="rise-desk-theme";
export function readThemePref():ThemePref{
  try{const v=localStorage.getItem(KEY);return v==="light"||v==="dark"?v:"auto";}catch{return "auto";}
}
export function applyTheme(pref:ThemePref=readThemePref()){
  const dark=pref==="dark"||(pref==="auto"&&!window.matchMedia?.("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme=dark?"dark":"light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",dark?"#0c0a10":"#f8f6f1");
}
export function setThemePref(pref:ThemePref){
  try{if(pref==="auto")localStorage.removeItem(KEY);else localStorage.setItem(KEY,pref);}catch{/* sin almacenamiento: solo esta sesión */}
  applyTheme(pref);
}
/** Sigue los cambios del sistema mientras la preferencia sea «auto». */
export function watchSystemTheme(){
  const mq=window.matchMedia?.("(prefers-color-scheme: light)");
  mq?.addEventListener?.("change",()=>{if(readThemePref()==="auto")applyTheme("auto");});
}
