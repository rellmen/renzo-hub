import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";

// Rise Desk reutiliza el acceso y el sistema de diseño de Rise (apps/rise-react/src) sin copiarlos:
//   "@"  -> apps/rise-react/src (AuthProvider, cliente Supabase, estilos Nocturne)
//   "~"  -> apps/rise-desk/src   (esta app)
// dedupe obliga a que React, React Query y Supabase sean una sola instancia aunque el
// código importado viva fuera de esta carpeta.
const here=fileURLToPath(new URL(".",import.meta.url));
const rise=resolve(here,"../rise-react/src");
const shared=["react","react-dom","@tanstack/react-query","@supabase/supabase-js","lucide-react","clsx","tailwind-merge"];

export default defineConfig({
  plugins:[react(),tailwindcss()],
  resolve:{
    alias:[
      {find:/^~\//,replacement:resolve(here,"src")+"/"},
      {find:/^@\//,replacement:rise+"/"},
    ],
    dedupe:shared,
  },
  server:{fs:{allow:[resolve(here,"../..")]}},
  build:{target:"es2022",sourcemap:false,chunkSizeWarningLimit:900},
});
