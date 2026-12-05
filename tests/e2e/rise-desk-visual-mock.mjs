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
    {id:'f4',kind:'report',title:'Informe semanal de empleo · Eindhoven',summary:'12 vacantes revisadas, 3 encajan.',url:null,source_name:null,topic:'empleo',tags:['empleo','Eindhoven'],relevance:88,feed_date:day(0),created_by:'chatgpt',read_at:null,saved_at:null,archived_at:null,created_at:ago(2),version:1,run_key:'employment-'+day(0),
      body_md:'## Resumen\n\nTres vacantes encajan con tu perfil de **inventory control**.\n\n| Empresa | Puesto | Distancia | Salario |\n|---|---|---|---|\n| Ejemplo BV | Inventory Analyst | 12 km | 3.200 a 3.700 € |\n| Demo Logistics | Stock Controller | 25 km | sin dato |\n\n### Próximos pasos\n\n1. Revisar requisitos de idioma.\n2. Preparar carta.\n\nFuentes: [Vacante 1](https://example.org/v1) y https://example.org/v2'},
    {id:'f5',kind:'report',title:'Radar de negocios e IA',summary:'Agentes en logística.',url:'https://example.org/ia',source_name:'Ejemplo IA',topic:'Negocio',tags:['ia'],relevance:60,feed_date:day(-2),created_by:'chatgpt',read_at:ago(30),saved_at:null,archived_at:ago(10),created_at:ago(50),version:1,body_md:null},
    {id:'f3',kind:'zzp',title:'Opdracht: voorraadtelling weekend, regio Weert',summary:null,url:null,source_name:null,topic:'ZZP',tags:[],relevance:70,feed_date:day(-1),created_by:'chatgpt',read_at:ago(20),saved_at:null,archived_at:null,created_at:ago(26),version:1},
  ],
  hub_agent_runs:[
    {id:'r1',actor:'chatgpt',operation:'feed_publish',run_key:'employment-'+day(0),result:{new:2,status:'published'},created_at:ago(3)},
    {id:'r2',actor:'chatgpt',operation:'feed_publish',run_key:'news-'+day(0),result:{new:1,status:'published'},created_at:ago(4)},
    {id:'r3',actor:'chatgpt',operation:'feed_publish',run_key:'business-2026-w45',result:{new:0,status:'published'},created_at:ago(24*30)},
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
        let rows=DATA[t]||[];const idf=url.searchParams.get('id');
        if(idf)rows=rows.filter(r=>'eq.'+r.id===idf);
        const single=(req.headers().accept||'').includes('vnd.pgrst.object');
        return json(single?(rows[0]||null):rows);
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
      const over=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('.overflow-x-auto,.md-table,[role=tablist]'))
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
    await snap('/actividad?t=automatizaciones','automatizaciones','Radar de empleo');
    assert.ok(await page.getByText('Con retraso').first().isVisible(),`${label}: marca la automatización con retraso`);
    await snap('/feed?t=radar','feed-radar','Informe semanal de empleo');
    await snap('/feed?t=informes','feed-informes','Leer informe completo');
    await snap('/feed/f4','informe','Próximos pasos');
    assert.equal(await page.locator('.md table').count(),1,`${label}: tabla Markdown`);
    assert.ok(await page.getByText('example.org').first().isVisible(),`${label}: fuentes`);
    await page.getByRole('button',{name:'Convertir en tarea'}).click();
    await page.getByText('Tarea creada').waitFor();
    await snap('/archivo','archivo','resultado');
    await page.getByRole('radio',{name:'Archivados'}).click();
    await page.getByText('Radar de negocios e IA').waitFor();
    await page.screenshot({path:`${shots}/${label}-archivo-archivados.png`,fullPage:true});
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
assert.ok(writes.some(w=>w.t==='hub_tasks'&&w.method==='POST'&&w.body.includes('feed:f4')),'convertir en tarea escribe una tarea');
for(const w of writes){
  assert.notEqual(w.method,'DELETE','la app nunca borra');
  if(w.t==='hub_tasks'&&w.method==='POST'){const b=JSON.parse(w.body);assert.equal(b.owner_id,uid);assert.ok(['chatgpt','renzo'].includes(b.assignee));assert.ok(!('created_by' in b),'no envía autor');
    if(b.dedupe_key)assert.equal(b.dedupe_key,'feed:f4','tarea desde el feed sin duplicar');}
  if(w.t==='hub_tasks'&&w.method==='PATCH'){assert.match(w.query,/version=eq\.1/,'edición con control de versión');assert.ok(!/created_by|owner_id/.test(w.body));}
  if(w.t==='hub_feed_items'){assert.equal(w.method,'PATCH');assert.deepEqual(Object.keys(JSON.parse(w.body)).filter(k=>!['read_at','saved_at','archived_at'].includes(k)),[]);}
}
const relevant=errors.filter(e=>!/ResizeObserver/.test(e));
if(relevant.length){console.error(relevant.join('\n'));process.exit(1);}
console.log(`Rise Desk QA visual OK · ${writes.length} escrituras verificadas · capturas en ${shots}`);
