// Rise Desk (apps/rise-desk) · QA visual con sesión y datos SINTÉTICOS interceptados (nunca toca Supabase real).
// Uso: (cd apps/rise-desk && npx vite preview --port 4190) &  DESK_QA_BASE_URL=http://127.0.0.1:4190 node tests/e2e/rise-desk-visual-mock.mjs
// Cubre el periódico «Hoy» (escenarios 1-12 de la entrega del 05-12-2026) en iPhone y ordenador, tema claro,
// tareas, archivo y ajustes; comprueba que no hay scroll horizontal y que las escrituras solo tocan columnas
// permitidas, con control de versión y sin duplicar. RLS y permisos reales: tests/db/rise-desk.
import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const origin=process.env.DESK_QA_BASE_URL||'http://127.0.0.1:4190';
const shots=process.env.SHOTS||'/tmp/rise-desk-shots';mkdirSync(shots,{recursive:true});
const SB='https://ci-placeholder.supabase.co';
const uid='22222222-2222-4222-8222-222222222222';const email='qa-desk@example.invalid';
// Reloj fijo: sábado 5-12-2026, 11:30 en Amsterdam.
const NOW=new Date('2026-12-05T10:30:00Z');
const TODAY='2026-12-05',YESTERDAY='2026-12-04',TOMORROW='2026-12-06';
const user={id:uid,aud:'authenticated',role:'authenticated',email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-10-22T00:00:00.000Z'};
const exp=Math.floor(NOW.getTime()/1000)+7*86400;
const jwt=[{alg:'HS256',typ:'JWT'},{aud:'authenticated',exp,iat:exp-10,sub:uid,role:'authenticated'}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.mock';
const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'mock',user};
const ago=h=>new Date(NOW.getTime()-h*3600e3).toISOString();
const task=(o)=>({owner_id:uid,details:null,status:'todo',priority:3,due_date:null,project:null,source:'manual',source_ref:null,dedupe_key:null,
  created_by:'renzo',updated_by:'renzo',owner_edited:true,version:1,completed_at:null,archived_at:null,created_at:ago(30),updated_at:ago(2),...o});
const item=(o)=>({kind:'news',summary:null,body_md:null,url:null,source_name:null,topic:null,tags:[],relevance:null,published_at:null,
  feed_date:TODAY,run_key:null,dedupe_key:null,created_by:'chatgpt',read_at:null,saved_at:null,archived_at:null,created_at:ago(3),version:1,...o});
const para='La demanda de perfiles de control de inventario sigue alta en la región de Eindhoven, sobre todo en empresas con SAP y necesidad de reporting. ';
const LONG=`## Resumen\n\n${para.repeat(6)}\n\n## Indicadores\n\n\`\`\`indicadores\nVacantes revisadas | 12 | +4 | frente a ayer\nEncajan | 3 | -1 |\nSalario medio | 3.450 € | +2% |\n\`\`\`\n\n## Vacantes\n\n| Empresa | Puesto | Distancia | Salario | Requisitos |\n|---|---|---|---|---|\n| Thermo Fisher | Supply Chain Inventory & Analytics Specialist | 12 km | 3.400 a 4.100 € | SAP, Power BI, inglés C1 |\n| JBT Marel | Order Fulfillment Specialist | 25 km | sin dato | MRP, neerlandés deseable |\n\n> Ninguna exige título universitario.\n\n---\n\n## Acciones recomendadas\n\n- Aplicar a Thermo Fisher antes del martes\n- Actualizar el CV con el certificado PL-300\n- Pedir referencia a Taha\n- Revisar el neerlandés técnico\n\n## Borrador de mensaje\n\n\`\`\`borrador\nHola, me interesa la vacante de Inventory Analyst. Tengo tres años de experiencia en control de stock con SAP.\n\`\`\`\n\n${para.repeat(10)}\n\nFuentes: [LinkedIn](https://example.org/v1), https://example.org/v2 y copia en [Notion](https://app.notion.com/p/abc123).\n\nFIN-DEL-INFORME`;
const DATA={
  hub_tasks:[
    task({id:'t1',title:'Llamar a SD Worx por la nómina de noviembre',assignee:'renzo',priority:1,due_date:YESTERDAY,created_by:'chatgpt',source:'chatgpt',owner_edited:false,source_ref:'chat 04-12'}),
    task({id:'t4',title:'Portar Rise Brief al esquema brief',assignee:'claude',status:'doing',created_by:'claude',source:'claude',project:'Rise Brief',updated_at:ago(30)}),
    task({id:'t5',title:'Publicar el radar de empleo',assignee:'chatgpt',created_by:'chatgpt',source:'chatgpt'}),
    task({id:'t7',title:'Tarea antigua archivada',assignee:'renzo',archived_at:ago(48)}),
  ],
  hub_feed_items:[
    item({id:'f4',kind:'report',title:'Radar de empleo · 5 de diciembre',summary:'Doce vacantes revisadas; tres encajan con tu perfil de inventory control.',topic:'empleo',tags:['empleo','Eindhoven'],relevance:88,run_key:'employment-'+TODAY,source_name:'ChatGPT · LinkedIn',body_md:LONG,url:'https://app.notion.com/p/abc123'}),
    item({id:'f2',kind:'job',title:'Thermo Fisher · Inventory & Analytics Specialist',summary:'SAP, Power BI. 3.400 a 4.100 €.',url:'https://example.org/job',source_name:'LinkedIn',topic:'empleo',run_key:'employment-'+TODAY,relevance:85,body_md:'**Condiciones:** 40 h, híbrido, contrato indefinido.'}),
    item({id:'f6',kind:'report',title:'Radar ZZP · 5 de diciembre',summary:'Dos opdrachten de inventario en Noord-Brabant.',topic:'zzp',run_key:'zzp-'+TODAY,relevance:70,body_md:para.repeat(8)+'\n\n## Próximos pasos\n\n1. Llamar a Independent Recruiters\n2. Aplicar a Thermo Fisher antes del martes'}),
    item({id:'f7',kind:'zzp',title:'Opdracht suelta: voorraadtelling weekend, Weert',topic:'zzp',run_key:'manual-'+TODAY,url:'https://example.org/zzp'}),
    item({id:'f1',kind:'news',title:'ASML amplía el campus de Veldhoven',summary:'Más contratación en logística durante 2027.',url:'https://example.org/asml',source_name:'Ejemplo News',topic:'actualidad',relevance:60}),
    item({id:'f8',kind:'note',title:'Prueba técnica de sincronización',topic:'integracion',tags:['prueba-tecnica'],run_key:'connector-test-1'}),
    item({id:'f3',kind:'report',title:'Radar de empleo · 4 de diciembre',summary:'Edición de ayer.',feed_date:YESTERDAY,topic:'empleo',run_key:'employment-'+YESTERDAY,body_md:para.repeat(5),read_at:ago(20),saved_at:ago(19),created_at:ago(27)}),
    item({id:'f5',kind:'report',title:'Radar de negocios e IA (archivado)',feed_date:'2026-11-28',topic:'negocios-ia',archived_at:ago(10),read_at:ago(30),created_at:ago(150),body_md:para.repeat(5)}),
  ],
  hub_agent_runs:[
    {id:'r1',actor:'chatgpt',operation:'feed_publish',run_key:'employment-'+TODAY,result:{new:2,status:'published'},created_at:ago(3)},
    {id:'r2',actor:'chatgpt',operation:'feed_publish',run_key:'zzp-'+TODAY,result:{new:2,status:'published'},created_at:ago(2)},
  ],
  hub_activity_log:[
    {id:5,actor:'chatgpt',operation:'publish_run',table_name:'hub_agent_runs',record_id:'r1',changes:{new:2},request_ref:'employment-'+TODAY,occurred_at:ago(3)},
    {id:4,actor:'claude',operation:'status',table_name:'hub_tasks',record_id:'t4',changes:{status:['todo','doing']},request_ref:null,occurred_at:ago(4)},
  ],
};
// Filtros PostgREST mínimos: eq., is.null, not.is.null.
function filterRows(rows,params){
  return rows.filter(r=>[...params.entries()].every(([k,v])=>{
    if(['select','order','limit','offset','or','on_conflict','columns'].includes(k))return true;
    if(v.startsWith('eq.'))return String(r[k])===v.slice(3);
    if(v==='is.null')return r[k]==null;
    if(v==='not.is.null')return r[k]!=null;
    if(v.startsWith('gte.'))return String(r[k])>=v.slice(4);
    if(v.startsWith('lte.'))return String(r[k])<=v.slice(4);
    return true;}));
}
const cors={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','vary':'Origin'};
const browser=await chromium.launch();
const errors=[],writes=[];const taskKeys=new Set();
async function open(opts,label,{clock='fixed',theme}={}){
  const ctx=await browser.newContext(opts);const page=await ctx.newPage();
  if(clock==='fixed')await page.clock.setFixedTime(NOW);else await page.clock.install({time:clock});
  if(theme)await ctx.addInitScript(t=>localStorage.setItem('rise-desk-theme',t),theme);
  page.on('pageerror',e=>errors.push(label+': '+e.message));
  await ctx.route(origin+'/api/supabase-config',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({supabaseUrl:SB,publishableKey:'sb_publishable_ci_placeholder_000000000000'})}));
  await ctx.route('https://fonts.**',r=>r.fulfill({status:200,body:''}));
  await ctx.route(SB+'/**',async route=>{
    const req=route.request();const url=new URL(req.url());
    if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:{...cors,'access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}});return;}
    const json=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b),headers:{...cors,'content-range':'0-0/0'}});
    if(url.pathname.startsWith('/auth/v1/token'))return json(session);
    if(url.pathname==='/auth/v1/user')return json(user);
    if(url.pathname.startsWith('/auth/v1/'))return json({});
    if(url.pathname.startsWith('/rest/v1/')){
      const t=url.pathname.split('/').pop();
      if(req.method()!=='GET'){
        const body=req.postData()||'';writes.push({t,method:req.method(),query:url.search,body});
        if(t==='hub_tasks'&&req.method()==='POST'){const k=JSON.parse(body).dedupe_key;
          if(k&&taskKeys.has(k))return json({code:'23505',message:'duplicate key value violates unique constraint'},409);if(k)taskKeys.add(k);}
        return json(req.method()==='PATCH'&&url.searchParams.get('version')?[{id:'x'}]:[],req.method()==='POST'?201:200);}
      const rows=filterRows(DATA[t]||[],url.searchParams);
      const single=(req.headers().accept||'').includes('vnd.pgrst.object');
      return json(single?(rows[0]||null):rows);
    }
    return json({});
  });
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.getByLabel('Correo electrónico').fill(email);await page.getByLabel('Contraseña').fill('mock');
  await page.getByRole('button',{name:'Entrar'}).click();
  await page.getByRole('heading',{name:'HOY',exact:true}).waitFor({timeout:20000});
  return {ctx,page};
}
const noOverflow=async(page,label,path)=>{
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${label} ${path}: scroll horizontal`);
  const over=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('.overflow-x-auto,.md-table,[role=tablist],[role=radiogroup]'))
    .filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+'.'+String(e.className).slice(0,40)).slice(0,3));
  assert.deepEqual(over,[],`${label} ${path}: elementos fuera de pantalla`);
};
try{
  for(const [label,opts] of [['iphone',{...devices['iPhone 13']}],['desktop',{viewport:{width:1440,height:1000}}]]){
    const {ctx,page}=await open(opts,label);
    const snap=async(path,name,wait)=>{
      await page.goto(origin+path,{waitUntil:'domcontentloaded'});
      await page.getByText(wait).first().waitFor({timeout:20000});
      await page.waitForTimeout(500);await noOverflow(page,label,path);
      await page.screenshot({path:`${shots}/${label}-${name}.png`,fullPage:true});
    };
    // 1, 2: portada de hoy; nada de ayer, ni archivado, ni pruebas técnicas; destacado sin repetir.
    await snap('/','hoy','En portada');
    const main=page.locator('main');
    assert.ok(await main.getByText('sábado, 5 de diciembre de 2026').isVisible(),`${label}: fecha completa`);
    for(const t of ['Radar de empleo · 5 de diciembre','Radar ZZP · 5 de diciembre','ASML amplía','Opdracht suelta'])
      assert.equal(await main.locator('h2,h3,li > a.story-link').filter({hasText:t}).count(),1,`${label}: «${t}» aparece una sola vez como titular en portada`);
    for(const t of ['4 de diciembre','archivado','Prueba técnica','Thermo Fisher · Inventory'])
      assert.equal(await main.getByRole('link',{name:new RegExp(t)}).count(),0,`${label}: «${t}» no está en la portada`);
    assert.ok(await main.getByText(/\d+ min de lectura/).first().isVisible(),`${label}: tiempo de lectura`);
    assert.ok(await main.getByRole('link',{name:/1 oportunidad en este informe.*1 sin leer/}).isVisible(),`${label}: las oportunidades sin leer se ven en su informe`);
    assert.ok(await main.getByText('Prioridades del día').isVisible(),`${label}: prioridades`);
    assert.equal(await main.locator('section[aria-labelledby=prio] ol > li').count(),3,`${label}: máximo 3 prioridades sin duplicar`);
    assert.ok(await main.getByText('Previsto hoy').isVisible(),`${label}: calendario editorial`);
    assert.ok(await main.getByText('Negocios e IA').filter({visible:true}).first().isVisible(),`${label}: el sábado toca Negocios e IA`);
    // 10: prioridad → tarea; la segunda vez no duplica.
    await main.locator('section[aria-labelledby=prio] ol > li').first().getByRole('button').click();
    await main.getByText(/Añadida a tus tareas|Ya estaba en tus tareas/).waitFor();
    // Actualizar no escribe.
    const before=writes.length;
    await page.getByRole('button',{name:'Actualizar ahora'}).filter({visible:true}).first().click();
    await page.waitForTimeout(300);assert.equal(writes.length,before,`${label}: actualizar no escribe`);
    // 7, 8, 11, 12: artículo nativo completo, tablas en el móvil, sin Notion, con fuentes.
    await snap('/a/f4','articulo','FIN-DEL-INFORME');
    assert.equal(await page.locator('.md table').count(),1,`${label}: tabla Markdown`);
    const ws=await page.locator('.md-table td').first().evaluate(e=>getComputedStyle(e).whiteSpace);
    assert.equal(ws,'normal',`${label}: las celdas parten el texto`);
    assert.equal(await page.locator('a[href*="notion"]').count(),0,`${label}: ningún enlace a Notion`);
    assert.ok(await page.getByRole('link',{name:'example.org'}).first().isVisible(),`${label}: fuentes originales`);
    assert.ok(await page.locator('.md-kpi').first().isVisible(),`${label}: indicadores`);
    assert.ok(await page.getByRole('button',{name:'Copiar'}).isVisible(),`${label}: borrador copiable`);
    assert.ok(await page.getByText('Oportunidades de este informe · 1').isVisible(),`${label}: oportunidades dentro del informe`);
    await page.locator('.md-table').first().screenshot({path:`${shots}/${label}-tabla.png`});
    // 10 bis: la misma acción desde el artículo ya existe → no se duplica.
    const accion=page.locator('#acc').locator('..').locator('li').filter({hasText:'Aplicar a Thermo Fisher'});
    await accion.getByRole('button',{name:'Tarea'}).click();
    await accion.getByText(/Ya estaba|Añadida/).waitFor();
    // Oportunidad: condiciones, fuente, guardar, tarea, descartar.
    await snap('/a/f2','oportunidad','Condiciones');
    assert.ok(await page.getByRole('link',{name:'Ver la oferta original'}).isVisible(),`${label}: fuente de la oportunidad`);
    // 9: guardados de días anteriores siguen disponibles.
    await snap('/guardados','guardados','Radar de empleo · 4 de diciembre');
    // Archivo: ediciones anteriores, nunca la de hoy.
    await snap('/archivo','archivo','Ediciones de');
    assert.equal(await page.getByRole('link',{name:/sábado, 5 de diciembre/}).count(),0,`${label}: hoy no está en el archivo`);
    await page.getByRole('link',{name:/viernes, 4 de diciembre/}).last().click();
    await page.getByText('Hemeroteca · edición archivada').waitFor();
    await page.getByRole('heading',{name:'Radar de empleo · 4 de diciembre'}).waitFor({timeout:10000});
    await noOverflow(page,label,'/edicion/ayer');
    await page.screenshot({path:`${shots}/${label}-edicion-ayer.png`,fullPage:true});
    await snap('/archivo?t=buscar','archivo-buscar','resultado');
    await page.getByRole('radio',{name:'Archivados'}).click();
    await page.getByText('Radar de negocios e IA (archivado)').waitFor();
    await snap('/tareas','tareas','Llamar a SD Worx');
    assert.ok(await page.getByText(/sin cambios en más de 24 h/).first().isVisible(),`${label}: aviso de tareas de IA quietas`);
    await snap('/actividad?t=automatizaciones','automatizaciones','employment');
    await snap('/ajustes','ajustes','Apariencia');
    await page.getByRole('radio',{name:'Claro'}).click();
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light',`${label}: tema claro`);
    await snap('/','hoy-claro','En portada');
    await snap('/a/f4','articulo-claro','FIN-DEL-INFORME');
    await page.goto(origin+'/ajustes');await page.getByRole('radio',{name:'Oscuro'}).click();
    await snap('/','hoy-oscuro','En portada');await snap('/a/f4','articulo-oscuro','FIN-DEL-INFORME');
    await ctx.close();
  }
  // 3, 4, 5: medianoche en Amsterdam y publicación nueva sin recargar (reloj simulado).
  {
    const {ctx,page}=await open({viewport:{width:1280,height:900}},'medianoche',{clock:new Date('2026-12-05T22:58:00Z')});
    await page.getByText('Radar de empleo · 5 de diciembre').first().waitFor();
    DATA.hub_feed_items.push(item({id:'f9',kind:'report',title:'Investigación especial: salarios de inventario en NL',topic:'investigacion',summary:'Llega sin recargar.',body_md:para.repeat(6),created_at:ago(-12)}));
    await page.clock.fastForward(16_000);
    await page.getByText('Investigación especial: salarios').first().waitFor({timeout:10000});
    assert.ok(await page.getByText('Investigaciones especiales').first().isVisible(),'5: la publicación nueva aparece sin recargar en su sección');
    await page.clock.fastForward('02:30');
    await page.getByText('La edición de hoy aún se está escribiendo').waitFor({timeout:10000});
    assert.ok(await page.getByText('domingo, 6 de diciembre de 2026').isVisible(),'3: a medianoche empieza la edición del domingo');
    assert.equal(await page.getByText('Radar de empleo · 5 de diciembre').count(),0,'4: la edición vacía no se rellena con la de ayer');
    await page.screenshot({path:`${shots}/medianoche-vacia.png`,fullPage:true});
    await ctx.close();
  }
}finally{await browser.close();}
// Escrituras: altas con dueño, ediciones con versión, feed solo columnas de estado. Nunca DELETE.
assert.ok(writes.some(w=>w.t==='hub_tasks'&&w.method==='POST'&&/"dedupe_key":"accion:f4:/.test(w.body)),'prioridad → tarea con clave anti-duplicado');
assert.ok(writes.some(w=>w.t==='hub_feed_items'&&w.method==='PATCH'&&w.body.includes('read_at')),'abrir un artículo lo marca como leído');
for(const w of writes){
  assert.notEqual(w.method,'DELETE','la app nunca borra');
  if(w.t==='hub_tasks'&&w.method==='POST'){const b=JSON.parse(w.body);assert.equal(b.owner_id,uid);assert.equal(b.assignee,'renzo');assert.ok(!('created_by' in b),'no envía autor');assert.ok(b.dedupe_key,'con clave');}
  if(w.t==='hub_tasks'&&w.method==='PATCH'){assert.match(w.query,/version=eq\.\d/,'edición con control de versión');}
  if(w.t==='hub_feed_items'){assert.equal(w.method,'PATCH');assert.deepEqual(Object.keys(JSON.parse(w.body)).filter(k=>!['read_at','saved_at','archived_at'].includes(k)),[]);}
}
const relevant=errors.filter(e=>!/ResizeObserver/.test(e));
if(relevant.length){console.error(relevant.join('\n'));process.exit(1);}
console.log(`Rise Desk QA visual OK · ${writes.length} escrituras verificadas · capturas en ${shots}`);
