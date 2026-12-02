import {StrictMode,Suspense,lazy,useCallback,useEffect,useState,type FormEvent,type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter,Route,Routes,Navigate} from "react-router-dom";
import {QueryClient} from "@tanstack/react-query";
import {PersistQueryClientProvider} from "@tanstack/react-query-persist-client";
import {CACHE_MAX_AGE,ReadOnlyOffline,hasOfflineCopy,offlineUid,persister,shouldPersist,useOnline} from "~/lib/offline";
import {AuthProvider,useAuth,loginErrorMessage} from "@/lib/auth/AuthProvider";
import {backendEnvironmentForHost} from "@/lib/nocturne-environment.mjs";
import {Shell,Wordmark} from "~/components/Shell";
import {Loading} from "~/components/ui";
const Inicio=lazy(()=>import("~/pages/Inicio").then(m=>({default:m.Inicio})));
const Movimientos=lazy(()=>import("~/pages/Movimientos").then(m=>({default:m.Movimientos})));
const Ingresos=lazy(()=>import("~/pages/Ingresos").then(m=>({default:m.Ingresos})));
const Zzp=lazy(()=>import("~/pages/Zzp").then(m=>({default:m.Zzp})));
const Patrimonio=lazy(()=>import("~/pages/Patrimonio").then(m=>({default:m.Patrimonio})));
const Ajustes=lazy(()=>import("~/pages/Ajustes").then(m=>({default:m.Ajustes})));
import "./styles.css";
import {registerWorker} from "~/lib/push";

void registerWorker();

// gcTime alto para que la copia guardada sobreviva entre aperturas. Las escrituras fallan al momento sin red
// (networkMode "always") en lugar de quedarse en cola y aplicarse más tarde sin que lo veas.
const queryClient=new QueryClient({defaultOptions:{queries:{retry:1,refetchOnWindowFocus:true,gcTime:CACHE_MAX_AGE},mutations:{networkMode:"always"}}});
const RELEASE="1.2.0"; // cambia al publicar: invalida copias guardadas de versiones anteriores

function environment():"production"|"staging"{
  const t=import.meta.env.VITE_NOCTURNE_RELEASE_TARGET;
  if(t==="production")return "production";
  return backendEnvironmentForHost(window.location.hostname)==="production"?"production":"staging";
}

function Gate({children}:{children:ReactNode}){
  const auth=useAuth();
  const [email,setEmail]=useState("");const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError("");
    try{await auth.signIn(email,password);}catch(err){setError(loginErrorMessage(err,environment()));}finally{setBusy(false);setPassword("");}};
  const online=useOnline();
  useEffect(()=>{if(auth.status==="signed-in"&&auth.user?.id)offlineUid.set(auth.user.id);},[auth.status,auth.user?.id]);
  // Al volver la conexión, reintenta preparar la sesión si falló por falta de red.
  useEffect(()=>{if(online&&auth.status==="error")auth.retry();},[online]);// eslint-disable-line react-hooks/exhaustive-deps
  if(auth.status==="error"&&!online&&hasOfflineCopy())return <ReadOnlyOffline.Provider value={true}>{children}</ReadOnlyOffline.Provider>;
  if(auth.status==="loading")return <div role="status" className="grid min-h-dvh place-items-center text-muted-foreground">Preparando acceso seguro…</div>;
  if(auth.status==="error")return <main className="grid min-h-dvh place-items-center p-6"><div className="surface max-w-md space-y-4 p-8">
    <h1 className="font-display text-3xl">{online?"No se pudo preparar el acceso":"Sin conexión"}</h1><p role="alert" className="text-sm">{online?auth.error:"Abre My Finance una vez con internet en este dispositivo y después podrás consultarla sin conexión."}</p>
    <button className="btn-gold" onClick={auth.retry}>Reintentar</button></div></main>;
  if(auth.status==="signed-in")return <>{children}</>;
  return <main className="grid min-h-dvh place-items-center p-5">
    <form onSubmit={submit} className="surface rim w-full max-w-md space-y-5 p-7 sm:p-9">
      <div className="text-center"><Wordmark className="justify-center [&_.rise-wordmark]:text-4xl"/><p className="eyebrow mt-3">Tu dinero, claro</p></div>
      <p className="text-center text-sm text-muted-foreground">Entra con tu cuenta de Rise. {environment()==="staging"?"Entorno de pruebas: no usa los datos de producción.":""}</p>
      <label className="block"><span className="label">Correo electrónico</span>
        <input className="field" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label className="block"><span className="label">Contraseña</span>
        <input className="field" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {error&&<p role="alert" className="text-sm text-[color:var(--status-critical)]">{error}</p>}
      <button disabled={busy} type="submit" className="btn-gold w-full">{busy?"Comprobando…":"Entrar"}</button>
    </form>
  </main>;
}

function App(){
  // Cambio de cuenta o cierre de sesión: se borra la caché en memoria y la copia del dispositivo.
  const onAccountChange=useCallback((id:string|null)=>{
    if(id&&id===offlineUid.get())return;
    queryClient.clear();offlineUid.clear();if(id)offlineUid.set(id);
  },[]);
  return <PersistQueryClientProvider client={queryClient} persistOptions={{persister,maxAge:CACHE_MAX_AGE,buster:RELEASE,
    dehydrateOptions:{shouldDehydrateQuery:shouldPersist}}}>
    <AuthProvider onAccountChange={onAccountChange}>
      <Gate>
        <BrowserRouter>
          <Suspense fallback={<div className="p-6"><Loading/></div>}>
          <Routes>
            <Route element={<Shell/>}>
              <Route index element={<Inicio/>}/>
              <Route path="movimientos" element={<Movimientos/>}/>
              <Route path="ingresos" element={<Ingresos/>}/>
              <Route path="zzp" element={<Zzp/>}/>
              <Route path="patrimonio" element={<Patrimonio/>}/>
              <Route path="ajustes" element={<Ajustes/>}/>
              <Route path="*" element={<Navigate to="/" replace/>}/>
            </Route>
          </Routes>
          </Suspense>
        </BrowserRouter>
      </Gate>
    </AuthProvider>
  </PersistQueryClientProvider>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App/></StrictMode>);
