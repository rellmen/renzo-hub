// Rise Academy (apps/academy) · QA visual con sesión y datos SINTÉTICOS interceptados (nunca toca Supabase real).
// Uso: ACADEMY_QA_BASE_URL=http://127.0.0.1:4180 SHOTS=/tmp/academy-app node tests/e2e/academy-app-visual-mock.mjs
// No verifica RLS ni persistencia real: eso queda para la QA en staging con la cuenta de Renzo.
import {chromium,devices} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const origin=process.env.ACADEMY_QA_BASE_URL||'http://127.0.0.1:4180';
const shots=process.env.SHOTS||'/tmp/academy-app-shots';mkdirSync(shots,{recursive:true});
const SB='https://ci-placeholder.supabase.co';
const uid='22222222-2222-4222-8222-222222222222';const email='qa-academy@example.invalid';
const user={id:uid,aud:'authenticated',role:'authenticated',email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-10-22T00:00:00.000Z'};
const exp=Math.floor(Date.now()/1000)+3600;
const jwt=[{alg:'HS256',typ:'JWT'},{aud:'authenticated',exp,iat:exp-10,sub:uid,role:'authenticated'}].map(o=>Buffer.from(JSON.stringify(o)).toString('base64url')).join('.')+'.mock';
const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'mock',user};
const now=new Date();const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const daysAgo=n=>{const d=new Date(now);d.setDate(d.getDate()-n);d.setHours(18,0,0,0);return d;};
const DATA={
  academy_lesson_progress:[
    {lesson_id:'matematicas-m00-l01',status:'completed',last_section:'9',draft:{},revision:4,best_exit_pct:80,last_result:null,completed_at:daysAgo(1).toISOString(),opened_at:daysAgo(2).toISOString(),updated_at:daysAgo(1).toISOString()},
    {lesson_id:'castellano-c01-l01',status:'in_progress',last_section:'4',draft:{},revision:1,best_exit_pct:null,last_result:null,completed_at:null,opened_at:daysAgo(0).toISOString(),updated_at:daysAgo(0).toISOString()}],
  academy_reviews:[{lesson_id:'matematicas-m00-l01',step:0,due_on:iso(now),last_pct:80}],
  academy_attempts:[...Array(14)].map((_,i)=>({question_id:'mat-00'+(i%4+1),lesson_id:'matematicas-m00-l01',course:i%3?'matematicas':'economia',context:'diagnostic',is_correct:i%4!==0,
    skill_ids:[i%3?['operation_order','signed_powers','fraction_add'][i%3]:'percentages'],created_at:new Date(Date.now()-i*3600e3).toISOString(),session_id:null})),
  academy_preferences:[{weekly_minutes:600,session_minutes:25,elective:'economia',show_drafts:true,revision:2}],
  academy_exam_sessions:[],academy_editorial_reviews:[],
  hub_records:[
    ...[0,1,3,8,15,22,30].map((n,i)=>({id:'s'+i,record_type:'study_session',status:'done',occurred_at:daysAgo(n).toISOString(),updated_at:daysAgo(n).toISOString(),
      payload:{lesson_id:'matematicas-m00-l01',course:'matematicas',started_at:daysAgo(n).toISOString(),ended_at:daysAgo(n).toISOString(),minutes:20+i*5}})),
    {id:'v1',record_type:'renzo_vocabulary',status:null,occurred_at:daysAgo(3).toISOString(),updated_at:daysAgo(3).toISOString(),payload:{course:'nl',front:'de fiets',back:'la bici',nextReview:iso(daysAgo(1))}},
    {id:'e1',record_type:'renzo_event',status:null,occurred_at:daysAgo(2).toISOString(),updated_at:daysAgo(2).toISOString(),payload:{kind:'learning',course:'nl',date:iso(daysAgo(2)),minutes:15}},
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
    await ctx.route(origin+'/api/selflearn-tutor',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({enabled:false})}));
    await ctx.route(SB+'/**',async route=>{
      const req=route.request();const url=new URL(req.url());
      if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:{...cors,'access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'*'}});return;}
      const json=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b),headers:{...cors,'content-range':'0-0/0'}});
      if(url.pathname.startsWith('/auth/v1/token'))return json(session);
      if(url.pathname==='/auth/v1/user')return json(user);
      if(url.pathname.startsWith('/auth/v1/'))return json({});
      if(url.pathname.startsWith('/rest/v1/rpc/'))return json(null);
      if(url.pathname.startsWith('/rest/v1/')){
        const t=url.pathname.split('/').pop();const single=(req.headers().accept||'').includes('vnd.pgrst.object');
        if(req.method()!=='GET'){writes.push(t+' '+req.method()+' '+(req.postData()||'').slice(0,160));return json(single?null:[]);}
        let rows=DATA[t]||[];
        const rt=url.searchParams.get('record_type');
        if(rt?.startsWith('eq.'))rows=rows.filter(r=>r.record_type===rt.slice(3));
        if(rt?.startsWith('in.(')){const set=rt.slice(4,-1).split(',').map(s=>s.replace(/"/g,''));rows=rows.filter(r=>set.includes(r.record_type));}
        const idf=url.searchParams.get('id');
        if(idf)rows=rows.filter(r=>'eq.'+r.id===idf);
        const lesson=url.searchParams.get('lesson_id');
        if(lesson)rows=rows.filter(r=>'eq.'+r.lesson_id===lesson);
        return json(single?(rows[0]||null):rows);
      }
      return json({});
    });
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.getByLabel('Correo electrónico').fill(email);await page.getByLabel('Contraseña').fill('mock');
    await page.getByRole('button',{name:'Entrar'}).click();
    await page.getByText('Lo que toca hoy').waitFor({timeout:20000});
    const snap=async(path,name,wait,full=true)=>{
      await page.goto(origin+path,{waitUntil:'domcontentloaded'});
      await page.getByText(wait).first().waitFor({timeout:20000});
      await page.waitForTimeout(700);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${label} ${path}: scroll horizontal`);
      // Ningún elemento se sale por la derecha (salvo dentro de carruseles de pestañas con scroll propio).
      const over=await page.evaluate(()=>[...document.querySelectorAll('main *')].filter(e=>!e.closest('.overflow-x-auto,.overflow-y-auto,[role=tablist],.katex-display'))
        .filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+'.'+String(e.className).slice(0,40)).slice(0,3));
      assert.deepEqual(over,[],`${label} ${path}: elementos fuera de pantalla`);
      await page.screenshot({path:`${shots}/${label}-${name}.png`,fullPage:full});
    };
    await snap('/','hoy','Siguiente paso');
    // El siguiente paso es el repaso vencido de UOC → modo foco.
    await page.getByRole('link',{name:/Empezar/}).click();
    await page.waitForURL(/\/leccion\/matematicas-m00-l01/);
    await page.getByText('modo foco').first().waitFor();
    assert.equal(await page.locator('nav[aria-label="Secciones"]').count(),0,`${label}: el modo foco no debe mostrar la navegación`);
    await page.waitForTimeout(1500);
    await page.screenshot({path:`${shots}/${label}-foco.png`});
    // Pizarra adaptada a la materia, dentro de la lección (sin salir de la app).
    const board=page.getByRole('complementary',{name:/Pizarra de/});
    if(label==='iphone'){await page.getByRole('button',{name:'Abrir pizarra'}).click();}
    await board.waitFor();
    assert.deepEqual((await board.getByRole('tab').allInnerTexts()).map(t=>t.trim()),['A mano','Fórmulas'],`${label}: Matemáticas = a mano + fórmulas`);
    const cv=board.locator('canvas');await cv.waitFor();
    const box=await cv.boundingBox();assert.ok(box&&box.width>200,`${label}: hoja visible`);
    await page.mouse.move(box.x+box.width*0.2,box.y+box.height*0.2);await page.mouse.down();
    for(let i=1;i<=12;i++)await page.mouse.move(box.x+box.width*(0.2+i*0.04),box.y+box.height*(0.2+Math.sin(i/2)*0.05));
    await page.mouse.up();
    await board.getByRole('button',{name:'Deshacer'}).waitFor();
    assert.equal(await board.getByRole('button',{name:'Deshacer'}).isDisabled(),false,`${label}: el trazo se registra`);
    await page.waitForTimeout(1700); // autoguardado (1,2 s)
    await page.screenshot({path:`${shots}/${label}-pizarra-mano.png`});
    await board.getByRole('tab',{name:'Fórmulas'}).click();
    await board.getByRole('textbox',{name:'Línea 1'}).fill('(x+1)^2/(2x) = sqrt(b^2-4*a*c)');
    await board.locator('.katex').first().waitFor();
    await board.getByRole('button',{name:'Fracción'}).waitFor();
    await page.waitForTimeout(1700);
    await page.screenshot({path:`${shots}/${label}-pizarra-formulas.png`});
    // Economía: a mano + calculadora
    await page.goto(origin+'/leccion/economia-b01-l01',{waitUntil:'domcontentloaded'});
    if(label==='iphone'){await page.getByRole('button',{name:'Abrir pizarra'}).click();}
    await board.waitFor();
    assert.deepEqual((await board.getByRole('tab').allInnerTexts()).map(t=>t.trim()),['A mano','Calculadora']);
    await board.getByRole('tab',{name:'Calculadora'}).click();
    await board.getByRole('textbox',{name:'Operación'}).fill('1000*(1+5%)^2');
    await board.getByRole('textbox',{name:'Operación'}).press('Enter');
    await board.getByText('= 1102,5').waitFor();
    await page.screenshot({path:`${shots}/${label}-pizarra-calc.png`});
    // Lengua: texto con contador
    await page.goto(origin+'/leccion/castellano-c01-l01',{waitUntil:'domcontentloaded'});
    if(label==='iphone'){await page.getByRole('button',{name:'Abrir pizarra'}).click();}
    await board.waitFor();
    assert.equal((await board.getByRole('tab').first().innerText()).trim(),'Texto');
    await board.getByRole('textbox',{name:'Texto de la pizarra'}).fill('El texto trata sobre la importancia de leer cada día.');
    await board.getByText('10 palabras').waitFor();
    await page.waitForTimeout(1500);
    await page.screenshot({path:`${shots}/${label}-pizarra-texto.png`});
    await snap('/estudiar','estudiar','lecciones completadas');
    await snap('/estudiar?materia=economia','estudiar-economia','Economía');
    await snap('/estudiar?materia=nl','estudiar-nl','Practicar');
    await snap('/repasar','repasar','Para hoy');
    await snap('/repasar?t=practica','practica','Diagnóstico');
    await snap('/examenes','examenes','¿Estoy listo?');
    await snap('/progreso','progreso','Minutos de estudio medidos');
    await snap('/ajustes','ajustes','Ritmo y sesiones');
    await ctx.close();
  }
}finally{await browser.close();}
const relevant=errors.filter(e=>!/ResizeObserver/.test(e));
if(relevant.length){console.error(relevant.join('\n'));process.exit(1);}
console.log('OK Rise Academy visual mock →',shots);
console.log('Escrituras simuladas:',writes.length?writes.join('\n'):'ninguna');
assert.ok(writes.filter(w=>w.startsWith('hub_records POST')&&w.includes('"record_type":"scratchpad"')).length>=6,'la pizarra se guarda (mano, fórmulas, calculadora y texto en los dos tamaños)');
