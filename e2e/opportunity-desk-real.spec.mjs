import {chooseOption} from './helpers/choose-option.mjs'
import {test,expect} from '@playwright/test'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local')
test('Mesa comercial: cadastro curto, contexto, rascunho, diagnóstico, celular e temas',async({page})=>{
 const f=await operationalFixture();try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click();await expect(page.getByRole('heading',{name:'Jornada comercial',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Nova oportunidade',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Cadastrar uma nova empresa').check();await dialog.getByLabel('Nome da empresa').fill('Jornada navegável · fictícia');await dialog.getByLabel('Nome da negociação').fill('Atendimento digital fictício')
  await expect(dialog.getByRole('combobox',{name:'País',exact:true})).toBeHidden()
  await dialog.getByText('Localização da sede (opcional)',{exact:true}).click()
  // Rosario also matches Rosário (MA) without accents. Load the IBGE list before changing countries.
  await dialog.getByLabel('Cidade',{exact:true}).fill('Rosário')
  await expect(dialog.getByRole('listbox',{name:'Opções disponíveis',exact:true}).getByRole('option',{name:"Rosário MA",exact:true})).toBeVisible()
  await chooseOption(dialog.getByRole('combobox',{name:'País',exact:true}),'AR')
  await dialog.getByRole('combobox',{name:'Sede física',exact:true}).selectOption('physical')
  await dialog.getByLabel('Localidade',{exact:true}).fill('Rosario')
  await dialog.getByLabel('Província ou Cidade Autônoma',{exact:true}).fill('Santa Fe')
  await dialog.getByLabel('Código postal argentino (CPA)').fill('S2000ABC')
  const creation=page.waitForResponse(response=>response.request().method()==='POST'&&new URL(response.url()).pathname.endsWith('/rpc/hub_save_opportunity'))
  await dialog.getByRole('button',{name:'Criar oportunidade',exact:true}).click()
  const response=await creation
  expect(response.ok(),response.ok()?'Oportunidade criada':JSON.stringify(await response.json())).toBe(true)
  await expect(dialog).toHaveCount(0)
  const company=await checked(f.owner.client.from('hub_leads').select('city,profile').eq('workspace_id',f.workspace).eq('name','Jornada navegável · fictícia').single())
  expect(company).toMatchObject({city:'Rosario',profile:{country:'AR',address_region:'Santa Fe',postal_code:'S2000ABC',site_type:'physical',uf:'',municipality_id:'',municipality_mode:'manual'}})
  await expect(page.getByRole('heading',{name:'Atendimento digital fictício',exact:true})).toBeVisible();await page.getByLabel('Observação relevante').fill('Rascunho mantido sem obrigação de registrar cada contato');await page.getByRole('tab',{name:'Diagnóstico e soluções',exact:true}).click();await page.getByRole('tab',{name:'Negociação',exact:true}).click();await expect(page.getByLabel('Observação relevante')).toHaveValue('Rascunho mantido sem obrigação de registrar cada contato')
  await page.getByRole('button',{name:'Salvar negociação',exact:true}).click();await expect(page.getByLabel('Observação relevante')).toHaveValue('')
  await page.getByRole('button',{name:'Outras ações da negociação',exact:true}).click();await page.getByRole('button',{name:'Salvar diagnóstico',exact:true}).click();await dialog.getByLabel('Resumo do diagnóstico').fill('Diagnóstico fictício sem score obrigatório');await dialog.getByRole('button',{name:'Salvar diagnóstico',exact:true}).click();await expect(dialog).toHaveCount(0)
  await page.getByRole('tab',{name:'Diagnóstico e soluções',exact:true}).click();await expect(page.getByText('Diagnóstico fictício sem score obrigatório',{exact:true})).toBeVisible()
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/jornada-mobile-claro.png',fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark';localStorage.setItem('decifaz-theme','dark')});await page.screenshot({path:'test-results/jornada-mobile-escuro.png',fullPage:true})
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'test-results/jornada-desktop-escuro.png',fullPage:true})
  await page.getByRole('button',{name:'Voltar às oportunidades',exact:true}).click();await expect(page.getByRole('heading',{name:'Jornada comercial',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Atendimento digital fictício',exact:true})).toBeFocused()
  await page.getByRole('button',{name:'Pipeline',exact:true}).click();await expect(page.getByText('Carregando oportunidades…',{exact:true})).toBeHidden();fs.mkdirSync('.impeccable/review',{recursive:true})
  for(const [width,theme,name] of [[1440,'light','desktop'],[390,'dark','mobile'],[1440,'dark','desktop-dark'],[390,'light','mobile-light']]){await page.setViewportSize({width,height:1000});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:'.impeccable/review/'+name+'.png',fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)}
 }finally{await f.cleanup()}
})

test('Retomar contato a partir do histórico abre negociação e posiciona o contexto obrigatório',async({page})=>{
 const f=await operationalFixture();try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:f.prospect,title:'Retomada contextual fictícia',status:'paused',reason:'Aguardar novo momento fictício'}}))
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click();await page.getByRole('button',{name:'Retomada contextual fictícia',exact:true}).click();await page.getByRole('tab',{name:'Histórico',exact:true}).click();await page.getByRole('button',{name:'Retomar contato',exact:true}).click();await expect(page.getByRole('tab',{name:'Negociação',exact:true})).toHaveAttribute('aria-selected','true');await expect(page.getByLabel('Contexto da retomada')).toBeFocused();await page.getByLabel('Contexto da retomada').fill('Cliente retomou interesse por outra necessidade fictícia');await page.getByRole('button',{name:'Salvar retomada',exact:true}).click();await expect(page.getByRole('button',{name:'Retomar contato',exact:true})).toHaveCount(0)
 }finally{await f.cleanup()}
})

test('Encerrar negociação omite plano recolhido, cancela só seus acompanhamentos e preserva outra oportunidade',async({page})=>{
 const f=await operationalFixture();try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  const r=await checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:f.prospect,title:'Encerramento fictício',action:{title:'Contato a cancelar',owner_id:f.owner.id,due:f.today}}})),op=r.current.opportunity
  await checked(f.admin.from('hub_activities').insert({workspace_id:f.workspace,opportunity_id:op.id,lead_id:f.prospect,title:'Outro acompanhamento desta negociação',owner:'Fictício',assigned_user_id:f.owner.id,due_on:f.today,status:'Pendente'}))
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click();await page.getByRole('button',{name:'Encerramento fictício',exact:true}).click();await page.getByLabel('Programar próxima ação').check();await page.getByLabel('Próxima ação',{exact:true}).fill('Rascunho que deixa de ser aplicável');await page.getByLabel('Situação atual').selectOption('no_fit');await expect(page.getByLabel('Prazo da ação')).toHaveCount(0);await page.getByLabel('Motivo ou contexto').fill('Sem aderência conforme revisão fictícia');await page.getByRole('button',{name:'Salvar negociação',exact:true}).click();await expect(page.getByText('Outra sessão alterou a negociação.',{exact:false})).toHaveCount(0)
  await expect.poll(async()=>{const d=await checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}));return d.opportunity.status}).toBe('no_fit');const d=await checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}));expect(d.activities).toHaveLength(2);expect(d.activities.every(a=>a.status==='Cancelada')).toBe(true)
  const other=await checked(f.second.client.from('hub_activities').select('status').eq('lead_id',f.prospect).eq('opportunity_id',f.prospect));expect(other.every(a=>a.status==='Pendente')).toBe(true)
 }finally{await f.cleanup()}
})

test('Ficha abre oportunidades da própria empresa e retorna ao recorte com foco',async({page})=>{
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  const create=async(company,title)=>checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:company,title}}))
  await create(f.prospect,'Negócio fictício da ficha')
  await create(f.lead,'Negócio fictício de outro cliente')
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByRole('button',{name:'Studio Aurora · fictício',exact:true}).click()
  const panel=page.getByRole('region',{name:'Negócios',exact:true})
  await panel.getByRole('button',{name:'Todas as situações'}).click()
  const deal=panel.getByRole('button',{name:'Negócio fictício da ficha'})
  await expect(deal).toBeVisible()
  await expect(panel.getByText('Negócio fictício de outro cliente')).toHaveCount(0)
  await deal.click()
  await expect(page.getByRole('heading',{name:'Negócio fictício da ficha',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Voltar à ficha',exact:true}).click()
  await expect(panel.getByRole('button',{name:'Todas as situações'})).toHaveAttribute('aria-pressed','true')
  await expect(deal).toBeFocused()
  await panel.getByRole('button',{name:'Nova oportunidade desta empresa'}).click()
  const dialog=page.getByRole('dialog',{name:'Nova oportunidade'})
  await expect(dialog.getByLabel('Cadastrar uma nova empresa')).toHaveCount(0)
  await dialog.getByLabel('Nome da negociação').fill('Segundo negócio fictício')
  await dialog.getByRole('button',{name:'Criar oportunidade',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Segundo negócio fictício',exact:true})).toBeVisible()
  const [row]=await checked(f.owner.client.from('hub_opportunities').select('lead_id').eq('workspace_id',f.workspace).eq('title','Segundo negócio fictício'))
  expect(row.lead_id).toBe(f.prospect)
 }finally{await f.cleanup()}
})

test('Diagnóstico assistido exige revisão e preserva texto existente por padrão',async({page})=>{
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  const created=await checked(f.owner.client.rpc('hub_save_opportunity',{
   w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),
   body:{company_id:f.prospect,title:'Diagnóstico assistido fictício'}
  }))
  const id=created.current.opportunity.id
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Diagnóstico assistido fictício',exact:true}).click()
  await page.getByRole('tab',{name:'Diagnóstico e soluções',exact:true}).click()
  await page.getByRole('button',{name:'Registrar diagnóstico',exact:true}).click()
  const modal=page.getByRole('dialog',{name:'Diagnóstico da negociação'})
  const summary=modal.getByRole('textbox',{name:'Resumo do diagnóstico',exact:true})
  await summary.fill('Texto já revisado pela equipe.')
  await modal.getByRole('button',{name:'Aproveitar anotações'}).click()
  await modal.getByRole('button',{name:'Inserir modelo fictício'}).click()
  await modal.getByRole('button',{name:'Conferir anotações',exact:true}).click()
  await expect(modal.getByRole('checkbox',{name:'Resumo do diagnóstico · substituir texto atual'})).not.toBeChecked()
  await expect(modal.getByRole('checkbox',{name:'Necessidades identificadas',exact:true})).toBeChecked()
  const read=()=>checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:id}))
  expect((await read()).diagnosis).toBeNull()
  await modal.getByRole('button',{name:'Aplicar à edição',exact:true}).click()
  await expect(summary).toHaveValue('Texto já revisado pela equipe.')
  await expect(modal.getByRole('textbox',{name:'Necessidades identificadas',exact:true})).toHaveValue('Confirmar o volume de remarcações.')
  expect((await read()).diagnosis).toBeNull()
  await modal.getByRole('button',{name:'Salvar diagnóstico',exact:true}).click()
  await expect(modal).toHaveCount(0)
  const persisted=await read()
  expect(persisted.diagnosis.record).toMatchObject({
   summary:'Texto já revisado pela equipe.',
   needs:'Confirmar o volume de remarcações.',
   diagnosis_sources:{needs:'Entrevista fictícia da equipe comercial'},
  })
  expect(persisted.diagnosis.completed).toBe(false)
  expect(persisted.diagnosis.scores).toEqual(Array(7).fill(null))
  expect(persisted.opportunity.stage).toBe('diagnosis_done')
  await page.getByRole('button',{name:'Fontes do diagnóstico',exact:true}).click()
  await expect(page.getByText('Necessidades identificadas · Entrevista fictícia da equipe comercial',{exact:true})).toBeVisible()
 }finally{await f.cleanup()}
})
test('Interação da oportunidade: revisões, transação, reenvio e isolamento por empresa e espaço',async()=>{
 const f=await operationalFixture()
 try{
  const create=async title=>(await checked(f.owner.client.rpc('hub_save_opportunity',{
   w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:f.prospect,title}
  }))).current.opportunity
  const first=await create('Negociação fictícia para acompanhamento'),other=await create('Outra negociação da mesma empresa')
  const args={w:f.workspace,o:first.id,expected_revision:first.revision,operation_id:randomUUID(),body:{
   outcome:'waiting',occurred_on:f.today,summary:'Aguardar retorno de teste.',
   action:{title:'Fazer acompanhamento',owner_id:f.second.id,due:f.today}
  }}
  const rpc=(client,params={})=>client.rpc('hub_record_opportunity_interaction',{...args,...params})
  const detail=async o=>checked(f.owner.client.rpc('hub_opportunity_detail',{w:f.workspace,o}))
  const events=async()=>checked(f.owner.client.from('hub_opportunity_events').select('description,payload').eq('workspace_id',f.workspace).eq('opportunity_id',first.id).eq('kind','interaction'))
  expect((await rpc(f.owner.client,{w:f.other})).error?.code).toBe('42501')
  expect((await rpc(f.owner.client,{body:{...args.body,action:{...args.body.action,owner_id:randomUUID()}}})).error?.code).toBe('22023')
  expect(await events()).toHaveLength(0)
  expect((await detail(first.id)).opportunity.revision).toBe(first.revision)
  expect((await detail(first.id)).activities).toHaveLength(0)
  const saved=await checked(rpc(f.restricted.client))
  expect(saved.status).toBe('saved')
  expect(saved.current.opportunity).toMatchObject({status:'waiting',stage:first.stage})
  expect(saved.current.activities[0]).toMatchObject({title:'Fazer acompanhamento',assigned_user_id:f.second.id,due_on:f.today})
  expect(await checked(rpc(f.restricted.client))).toEqual(saved)
  expect((await checked(rpc(f.second.client,{operation_id:randomUUID()}))).status).toBe('conflict')
  expect(await events()).toEqual([{description:'Aguardando resposta',payload:{result:'waiting',summary:'Aguardar retorno de teste.',occurred_on:f.today}}])
  expect((await detail(other.id)).activities).toHaveLength(0)
  const result=await checked(rpc(f.owner.client,{expected_revision:saved.current.opportunity.revision,operation_id:randomUUID(),
   body:{outcome:'agreement',occurred_on:f.today,summary:'Concordância comercial apenas informada.'}}))
  expect(result.current.opportunity).toMatchObject({status:'waiting',stage:first.stage})
  expect(result.current.activities).toHaveLength(1)
  expect((await checked(f.owner.client.from('hub_proposals_visible').select('id').eq('lead_id',f.prospect)))).toHaveLength(0)
  const meetingId=randomUUID()
  const meeting=await checked(f.owner.client.rpc('hub_opportunity_command',{
   w:f.workspace,o:first.id,expected_revision:result.current.opportunity.revision,operation_id:randomUUID(),
   command:'meeting',body:{id:meetingId,date:f.today,time:'09:00',state:'Realizada',record:{participants:'Equipe fictícia',summary:'Reunião fictícia realizada.'}}
  }))
  const withMeeting={outcome:'meeting',occurred_on:f.today,summary:'Encaminhamento fictício.',meeting_id:meetingId}
  const linked=await checked(rpc(f.owner.client,{expected_revision:meeting.current.opportunity.revision,operation_id:randomUUID(),body:withMeeting}))
  expect((await rpc(f.owner.client,{expected_revision:linked.current.opportunity.revision,operation_id:randomUUID(),body:withMeeting})).error?.code).toBe('22023')
  expect((await checked(f.owner.client.from('hub_meetings').select('id').eq('opportunity_id',first.id)))).toEqual([{id:meetingId}])
  const history=await checked(f.owner.client.rpc('hub_opportunity_history',{w:f.workspace,o:first.id}))
  expect(history.filter(event=>event.kind==='interaction'&&event.reference_id===meetingId)).toHaveLength(1)
 }finally{await f.cleanup()}
})

test('Registro breve pela mesa comercial aparece no histórico com acompanhamento e preserva observação não salva',async({page})=>{
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await checked(f.admin.from('hub_commercial_classifications').update({label:'Retorno da equipe fictícia'}).eq('workspace_id',f.workspace).eq('kind','action').eq('id','followup').select('id').single())
  await checked(f.admin.from('hub_commercial_classifications').update({active:false}).eq('workspace_id',f.workspace).eq('kind','action').eq('id','interest').select('id').single())
  const created=await checked(f.owner.client.rpc('hub_save_opportunity',{
   w:f.workspace,o:null,expected_revision:null,operation_id:randomUUID(),
   body:{company_id:f.prospect,title:'Interação breve fictícia'}
  }))
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Interação breve fictícia',exact:true}).click()
  await page.getByRole('textbox',{name:'Observação relevante',exact:true}).fill('Rascunho separado da negociação.')
  await page.getByRole('button',{name:'Registrar interação',exact:true}).click()
  const modal=page.getByRole('dialog',{name:'Registrar interação',exact:true})
  await expect(modal.getByLabel('Data da interação',{exact:true})).toHaveValue(f.today)
  await modal.getByRole('combobox',{name:'Resultado da interação',exact:true}).selectOption('waiting')
  await modal.getByRole('textbox',{name:'Resumo da interação',exact:true}).fill('Cliente fictício vai revisar com a equipe.')
  await modal.getByRole('checkbox',{name:'Programar acompanhamento',exact:true}).check()
  await modal.getByText('Ver sugestões de ação',{exact:true}).click()
  const suggestions=modal.getByRole('combobox',{name:'Usar título do catálogo',exact:true})
  await expect(suggestions.getByRole('option',{name:'Confirmar interesse',exact:true})).toHaveCount(0)
  await suggestions.selectOption('followup')
  const title=modal.getByRole('textbox',{name:'Próxima ação',exact:true})
  await expect(title).toHaveValue('Retorno da equipe fictícia')
  await title.fill('Retorno da equipe fictícia por telefone')
  await modal.getByRole('checkbox',{name:'Programar acompanhamento',exact:true}).uncheck()
  await expect(title).toHaveCount(0)
  await modal.getByRole('checkbox',{name:'Programar acompanhamento',exact:true}).check()
  await expect(title).toHaveValue('Retorno da equipe fictícia por telefone')
  await modal.getByLabel('Prazo do acompanhamento',{exact:true}).fill(f.today)
  await modal.getByRole('button',{name:'Registrar interação',exact:true}).click()
  await expect(modal).toHaveCount(0)
  await expect(page.getByRole('tab',{name:'Histórico',exact:true})).toHaveAttribute('aria-selected','true')
  await expect(page.getByText('Cliente fictício vai revisar com a equipe.',{exact:true})).toBeVisible()
  await page.getByRole('tab',{name:'Negociação',exact:true}).click()
  await expect(page.getByRole('textbox',{name:'Observação relevante',exact:true})).toHaveValue('Rascunho separado da negociação.')
  const current=await checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:created.current.opportunity.id}))
  expect(current.activities[0]).toMatchObject({title:'Retorno da equipe fictícia por telefone',assigned_user_id:f.owner.id,due_on:f.today})
  await page.getByRole('button',{name:'Registrar interação',exact:true}).click()
  await modal.getByRole('checkbox',{name:'Atualizar o acompanhamento atual',exact:true}).check()
  await expect(modal.getByRole('textbox',{name:'Próxima ação',exact:true})).toHaveValue('Retorno da equipe fictícia por telefone')
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click()
 }finally{await f.cleanup()}
})
test('Seletor da empresa usa a busca autorizada e descarta resposta atrasada',async({page})=>{
 test.setTimeout(90000)
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  page.setDefaultTimeout(15000)
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Nova oportunidade',exact:true}).click()
  const modal=page.getByRole('dialog',{name:'Nova oportunidade',exact:true})
  const company=modal.getByRole('combobox',{name:'Empresa existente',exact:true})
  await company.click()
  const list=modal.getByRole('listbox',{name:'Opções disponíveis'})
  await expect(list.getByRole('option',{name:/Café Horizonte/})).toBeVisible()
  await company.evaluate(input=>{
   // Reproduce input while the deferred outside-click close is still pending.
   document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))
   document.body.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'studio')
   input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await expect(list.getByRole('option',{name:/Studio Aurora/})).toBeVisible()
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const request=page.waitForRequest(req=>new URL(req.url()).pathname.endsWith('/rpc/hub_crm_page')&&req.postDataJSON()?.q==='mercado',{timeout:12000})
  await page.route('**/rest/v1/rpc/hub_crm_page',async route=>{
   if(route.request().postDataJSON().q==='mercado')await gate
   await route.continue()
  })
  try{
   await company.fill('Mercado')
   await request
   await company.fill('CAFE HORIZONTE')
   await expect(list.getByRole('option',{name:/Café Horizonte/})).toBeVisible()
   await expect(list.getByRole('option',{name:/Mercado Sol/})).toHaveCount(0)
  }finally{release()}
  await company.press('ArrowDown')
  await company.press('Enter')
  await expect(company).toHaveValue('Café Horizonte · fictício')
  await company.fill('Texto sem opção selecionada')
  await expect(modal.getByText('Nenhuma opção encontrada.',{exact:true})).toBeVisible()
  await modal.getByRole('button',{name:'Criar oportunidade',exact:true}).click()
  await expect(modal.getByRole('alert')).toContainText('Escolha uma opção')
  await company.fill('studio')
  await list.getByRole('option',{name:/Studio Aurora/}).click()
  await modal.getByRole('textbox',{name:'Nome da negociação',exact:true}).fill('Negócio fictício pelo seletor')
  await modal.getByRole('button',{name:'Criar oportunidade',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Negócio fictício pelo seletor',exact:true})).toBeVisible()
  const created=await checked(f.second.client.from('hub_opportunities').select('lead_id').eq('workspace_id',f.workspace).eq('title','Negócio fictício pelo seletor').single())
  expect(created.lead_id).toBe(f.prospect)
 }finally{await f.cleanup()}
})