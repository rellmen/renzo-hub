import {StrictMode,Suspense,lazy,useCallback,useState,type FormEvent,type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {BrowserRouter,Route,Routes,Navigate} from "react-router-dom";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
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

const queryClient=new QueryClient({defaultOptions:{queries:{retry:1,refetchOnWindowFocus:true}}});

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
  if(auth.status==="loading")return <div role="status" className="grid min-h-dvh place-items-center text-muted-foreground">Preparando acceso seguro…</div>;
  if(auth.status==="error")return <main className="grid min-h-dvh place-items-center p-6"><div className="surface max-w-md space-y-4 p-8">
    <h1 className="font-display text-3xl">No se pudo preparar el acceso</h1><p role="alert" className="text-sm">{auth.error}</p>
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
  const onAccountChange=useCallback(()=>{queryClient.clear();},[]);
  return <QueryClientProvider client={queryClient}>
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
  </QueryClientProvider>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App/></StrictMode>);
