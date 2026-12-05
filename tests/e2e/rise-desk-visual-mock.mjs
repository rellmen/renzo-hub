// Rise Desk (apps/rise-desk) · QA visual con sesión y datos SINTÉTICOS interceptados (nunca toca Supabase real).
// Uso: (cd apps/rise-desk && npx vite preview --port 4190) &  DESK_QA_BASE_URL=http://127.0.0.1:4190 node tests/e2e/rise-desk-visual-mock.mjs
// Comprueba pantallas en iPhone y ordenador, sin scroll horizontal, y que las escrituras de la app
// solo tocan columnas permitidas y con control de versión. RLS y permisos reales: tests/db/rise-desk.
import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const origin=process.env.DESK_QA_BASE_URL||'http://127.0.0.1:4190';
const shots=process.env.SHOTS||'/tmp/rise-desk-shots';mkdirSync(shots,{recursive:true});
const SB='https://ci-placeholder.supabase.co';
const uid='22222222-2222-4222-8222-222222222222';const email='qa-desk@example.invalid';
const user={id:uid,aud:'authenticated',role:'authenticated',email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-10-22T00:00:00.000Z'};
const exp=Math.floor(Date.now()/1000)+3600;
const jwt=[{alg:'HS256',typ:'JWT'},{aud:'authenticated',exp,iat:exp-10,sub:uid,role:'authenticated'}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.mock';
const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'mock',user};
const ams=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Amsterdam'}).format(d);
const ago=h=>new Date(Date.now()-h*3600e3).toISOString();
const day=n=>ams(new Date(Date.now()+n*864e5));
const task=(o)=>({owner_id:uid,details:null,status:'todo',priority:3,due_date:null,project:null,source:'manual',source_ref:null,dedupe_key:null,
  created_by:'renzo',updated_by:'renzo',owner_edited:true,version:1,completed_at:null,archived_at:null,created_at:ago(30),updated_at:ago(2),...o});
const DATA={
  hub_tasks:[
    task({id:'t1',title:'Llamar a SD Worx por la nómina de noviembre',assignee:'renzo',priority:1,due_date:day(-1),created_by:'chatgpt',source:'chatgpt',owner_edited:false,source_ref:'chat 04-12'}),
    task({id:'t2',title:'Revisar la oferta de inventory analyst en Eindhoven',assignee:'renzo',priority:2,due_date:day(1),project:'Empleo'}),
    task({id:'t3',title:'Actualizar CV con el certificado PL-300',assignee:'renzo',due_date:day(5),project:'CV'}),
    task({id:'t4',title:'Portar Rise Brief al esquema brief',assignee:'claude',status:'doing',created_by:'claude',source:'claude',project:'Rise Brief'}),
    task({id:'t5',title:'Publicar el feed de noticias de las 08:00',assignee:'chatgpt',created_by:'chatgpt',source:'chatgpt'}),
    task({id:'t6',title:'Enviar factura de prueba',assignee:'renzo',status:'done',completed_at:ago(1)}),
    task({id:'t7',title:'Tarea antigua archivada',assignee:'renzo',archived_at:ago(48)}),
  ],
  hub_feed_items:[
    {id:'f1',kind:'news',title:'ASML presenta resultados y amplía el campus de Veldhoven',summary:'Más contratación en logística y almacén durante 2027.',url:'https://example.org/asml',source_name:'Ejemplo News',topic:'Semiconductores',tags:['asml','eindhoven'],relevance:92,feed_date:day(0),created_by:'chatgpt',read_at:null,saved_at:null,archived_at:null,created_at:ago(3),version:1},
    {id:'f2',kind:'job',title:'Inventory Control Analyst · Eindhoven (32 a 40 h)',summary:'SAP, Excel y Power BI. Inglés.',url:'https://example.org/job',source_name:'Ejemplo Jobs',topic:'Empleo',tags:['sap','powerbi'],relevance:85,feed_date:day(0),created_by:'chatgpt',read_at:null,saved_at:ago(1),archived_at:null,created_at:ago(3),version:1},
    {id:'f3',kind:'zzp',title:'Opdracht: voorraadtelling weekend, regio Weert',summary:null,url:null,source_name:null,topic:'ZZP',tags:[],relevance:70,feed_date:day(-1),created_by:'chatgpt',read_at:ago(20),saved_at:null,archived_at:null,created_at:ago(26),version:1},
  ],
  hub_activity_log:[
    {id:5,actor:'chatgpt',operation:'publish_run',table_name:'hub_agent_runs',record_id:'r1',changes:{new:2},request_ref:'news-'+day(0),occurred_at:ago(3)},
    {id:4,actor:'claude',operation:'status',table_name:'hub_tasks',record_id:'t4',changes:{status:['todo','doing']},request_ref:null,occurred_at:ago(4)},
    {id:3,actor:'renzo',operation:'status',table_name:'hub_tasks',record_id:'t6',changes:{status:['todo','done']},request_ref:null,occurred_at:ago(5)},
    {id:2,actor:'chatgpt',operation:'insert',table_name:'hub_tasks',record_id:'t1',changes:{title:'Llamar a SD Worx por la nómina de noviembre'},request_ref:'chat 04-12',occurred_at:ago(26)},
  ],
};
const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','vary':'Origin'};
const browser=await chromium.launch();
const errors=[],writes=[];
try{
  for(const [label,opts] of [['iphone',{...devices['iPhone 13']}],['desktop',{viewport:{width:1440,height:1000}}]]){
    const ctx=await browser.newContext(opts);const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(label+': '+e.message));
    await ctx.route(origin+'/api/supabase-config',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({supabaseUrl:SB,publishableKey:'sb_publishable_ci_placeholder_000000000000'})}));
    await ctx.route(SB+'/**',async route=>{
      const req=route.request();const url=new URL(req.url());
      if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:{...cors,'access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}});return;}
      const json=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b),headers:{...cors,'content-range':'0-0/0'}});
      if(url.pathname.startsWith('/auth/v1/token'))return json(session);
      if(url.pathname==='/auth/v1/user')return json(user);
      if(url.pathname.startsWith('/auth/v1/'))return json({});
      if(url.pathname.startsWith('/rest/v1/')){
        const t=url.pathname.split('/').pop();
        if(req.method()!=='GET'){writes.push({t,method:req.method(),query:url.search,body:req.postData()||''});
          return json(req.method()==='PATCH'&&url.searchParams.get('version')?[{id:'x'}]:[],req.method()==='POST'?201:200);}
        return json(DATA[t]||[]);
      }
      return json({});
    });
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.getByLabel('Correo electrónico').fill(email);await page.getByLabel('Contraseña').fill('mock');
    await page.getByRole('button',{name:'Entrar'}).click();
    await page.getByText('Lo siguiente para ti').waitFor({timeout:20000});
    const snap=async(path,name,wait)=>{
      await page.goto(origin+path,{waitUntil:'domcontentloaded'});
      await page.getByText(wait).first().waitFor({timeout:20000});
      await page.waitForTimeout(600);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${label} ${path}: scroll horizontal`);
      const over=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('.overflow-x-auto,[role=tablist]'))
        .filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+'.'+String(e.className).slice(0,40)).slice(0,3));
      assert.deepEqual(over,[],`${label} ${path}: elementos fuera de pantalla`);
      await page.screenshot({path:`${shots}/${label}-${name}.png`,fullPage:true});
    };
    await snap('/','hoy','Lo que llevan las IA');
    // Botón Actualizar (cabecera en móvil, barra lateral en ordenador) y estado del refresco automático.
    const before=writes.length;
    await page.getByRole('button',{name:'Actualizar ahora'}).filter({visible:true}).first().click();
    await page.getByText(/En vivo|Auto 15 s|Conectando/).filter({visible:true}).first().waitFor();
    assert.equal(writes.length,before,`${label}: actualizar no escribe nada`);
    assert.ok(await page.getByText('Vencida').first().isVisible(),`${label}: marca la vencida`);
    await snap('/tareas','tareas','Llamar a SD Worx');
    await snap('/tareas?t=claude','tareas-claude','Portar Rise Brief');
    await snap('/tareas?t=archivadas','tareas-archivadas','Tarea antigua archivada');
    await snap('/feed','feed','ASML presenta');
    await snap('/actividad','actividad','publicó en el feed');
    await snap('/ajustes','ajustes','Cómo escriben Claude y ChatGPT');
    // Crear y editar
    await page.goto(origin+'/tareas',{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Nueva'}).click();
    await page.getByLabel('Qué hay que hacer').fill('Preparar entrevista HAVI');
    await page.getByRole('radio',{name:'ChatGPT'}).click();
    await page.screenshot({path:`${shots}/${label}-nueva.png`});
    await page.getByRole('button',{name:'Guardar'}).click();
    await page.getByRole('dialog').waitFor({state:'detached'});
    await page.getByText('Llamar a SD Worx').first().click();
    await page.getByRole('radio',{name:'En curso'}).click();
    await page.screenshot({path:`${shots}/${label}-editar.png`});
    await page.getByRole('button',{name:'Guardar'}).click();
    await page.getByRole('dialog').waitFor({state:'detached'});
    await page.goto(origin+'/feed',{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/Archivar «ASML/}).click();
    await page.waitForTimeout(400);
    await ctx.close();
  }
}finally{await browser.close();}
// Escrituras: altas con dueño, ediciones con versión, feed solo columnas de estado. Nunca DELETE.
assert.ok(writes.length>=6,'se registran escrituras');
for(const w of writes){
  assert.notEqual(w.method,'DELETE','la app nunca borra');
  if(w.t==='hub_tasks'&&w.method==='POST'){const b=JSON.parse(w.body);assert.equal(b.owner_id,uid);assert.equal(b.assignee,'chatgpt');assert.ok(!('created_by' in b),'no envía autor');}
  if(w.t==='hub_tasks'&&w.method==='PATCH'){assert.match(w.query,/version=eq\.1/,'edición con control de versión');assert.ok(!/created_by|owner_id/.test(w.body));}
  if(w.t==='hub_feed_items'){assert.equal(w.method,'PATCH');assert.deepEqual(Object.keys(JSON.parse(w.body)).filter(k=>!['read_at','saved_at','archived_at'].includes(k)),[]);}
}
const relevant=errors.filter(e=>!/ResizeObserver/.test(e));
if(relevant.length){console.error(relevant.join('\n'));process.exit(1);}
console.log(`Rise Desk QA visual OK · ${writes.length} escrituras verificadas · capturas en ${shots}`);
