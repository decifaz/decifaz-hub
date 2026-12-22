import {test,expect} from '@playwright/test'
import {chooseOption} from './helpers/choose-option.mjs'
import {randomUUID as uuid} from 'node:crypto'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
import {openDisclosure} from './helpers/portal-ui.mjs'
test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local')
async function accepted(f,services=[]){let op=(await checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:uuid(),body:{company_id:f.prospect,title:'Contrato fictício'}}))).current.opportunity;const id=uuid();const command=async body=>{op=(await checked(f.owner.client.rpc('hub_opportunity_command',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),command:'proposal',body}))).current.opportunity};const p={id,series_id:id,version:1,record:{title:'Serviço fictício',scope:'Escopo aprovado fictício',setup:2500,monthly:180,terms:'Condição fictícia restrita',services,validity:f.today}};await command(p);await command({...p,record:null,decision:'Enviada',occurred:f.today,evidence:'Envio manual fictício',channel:'Reunião'});await command({...p,record:null,decision:'Aceita',occurred:f.today,evidence:'Aceite fictício administrativo'});return{op,id}}
test('Formalização: documento privado, contrato sem projeto, previsão sem baixa, repetição, concorrência e isolamento',async()=>{
 const f=await operationalFixture();try{
  const {op,id}=await accepted(f),document=uuid(),contract=uuid(),operation=uuid(),path=f.workspace+'/opportunity/'+op.id+'/'+document+'.pdf',pdf=Buffer.from('%PDF-1.4\nDocumento inteiramente fictício\n%%EOF')
  await checked(f.owner.client.storage.from('hub-private-documents').upload(path,pdf,{contentType:'application/pdf'}))
  expect((await f.restricted.client.storage.from('hub-private-documents').download(path)).error).toBeTruthy()
  const body={proposal_id:id,contract_id:contract,document_id:document,document_label:'assinado-ficticio.pdf',owner_id:f.owner.id,starts_on:f.today,ends_on:null,renews_on:null,notice_days:30,project_mode:'none',forecasts_confirmed:true,confirmation:'Documento conferido, contratação e previsões confirmadas com dados fictícios'}
  const args={w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:operation,body}
  expect((await f.restricted.client.rpc('hub_formalize_opportunity',args)).error?.code).toBe('42501')
  const results=await Promise.all([checked(f.owner.client.rpc('hub_formalize_opportunity',args)),checked(f.owner.client.rpc('hub_formalize_opportunity',args))]);expect(results[0]).toEqual(results[1]);expect(results[0].current.opportunity.status).toBe('won')
  expect((await checked(f.owner.client.from('hub_projects_visible').select('*').eq('proposal_id',id)))).toHaveLength(0)
  const c=await checked(f.owner.client.rpc('hub_contract_detail',{w:f.workspace,c:contract}));expect(c.proposal_version).toBe(1);expect(c.financial.amount).toBe(2500);expect(c.project_ids).toEqual([])
  const forecasts=await checked(f.owner.client.from('hub_receivables').select('*').eq('proposal_id',id));expect(forecasts.length).toBeGreaterThan(12);expect(forecasts.every(x=>x.contract_id===contract)).toBe(true);expect((await checked(f.owner.client.from('hub_receipts').select('id').eq('proposal_id',id)))).toHaveLength(0)
  const before=forecasts.length;sql(`select hub_private.contract_forecasts('${f.workspace}','${contract}',current_date+365)`);expect((await checked(f.owner.client.from('hub_receivables').select('*').eq('proposal_id',id))).length).toBe(before)
  await checked(f.owner.client.storage.from('hub-private-documents').download(path));expect((await f.restricted.client.from('hub_private_documents').select('*').eq('record_id',contract)).data).toEqual([])
  const week=sql(`select date_trunc('week',current_date)::date`);const report=await checked(f.owner.client.rpc('hub_financial_week',{w:f.workspace,start_on:week}));const origin=report.items.find(x=>x.origin===id);expect(origin).toBeTruthy();expect(origin.contract_id).toBe(contract);expect(origin.project_id).toBeNull();expect(origin.owner_id).toBe(f.owner.id)
  expect((await f.owner.client.rpc('hub_formalize_opportunity',{...args,w:f.other,operation_id:uuid()})).error?.code).toBe('42501')
  expect((await checked(f.owner.client.rpc('hub_opportunity_history',{w:f.workspace,o:op.id}))).filter(x=>x.kind==='formalization')).toHaveLength(1)
 }finally{await f.cleanup()}
})
test('Falha na auditoria reverte contrato, projeto, previsão e fechamento; PDF continua privado para retomar',async()=>{
 const f=await operationalFixture();try{
  const{op,id}=await accepted(f),document=uuid(),contract=uuid();await checked(f.owner.client.storage.from('hub-private-documents').upload(f.workspace+'/opportunity/'+op.id+'/'+document+'.pdf',Buffer.from('%PDF-1.4\n%%EOF'),{contentType:'application/pdf'}))
  sql(`create function hub_private.fail_formal_test() returns trigger language plpgsql as $$begin raise exception 'Falha fictícia de auditoria';end$$;create trigger fail_formal_test before insert on hub_opportunity_events for each row when(new.workspace_id='${f.workspace}'::uuid and new.kind='formalization') execute function hub_private.fail_formal_test()`)
  try{expect((await f.owner.client.rpc('hub_formalize_opportunity',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),body:{proposal_id:id,contract_id:contract,document_id:document,document_label:'ficticio.pdf',owner_id:f.owner.id,starts_on:f.today,project_mode:'create',forecasts_confirmed:true,confirmation:'Confirmação fictícia'}})).error?.message).toBe('Falha fictícia de auditoria')}finally{sql('drop trigger fail_formal_test on hub_opportunity_events;drop function hub_private.fail_formal_test()')}
  expect((await checked(f.owner.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}))).opportunity.status).toBe('active');expect((await checked(f.owner.client.from('hub_contracts').select('id').eq('id',contract)))).toEqual([]);expect((await checked(f.owner.client.from('hub_projects_visible').select('proposal_id').eq('proposal_id',id)))).toEqual([]);expect((await checked(f.owner.client.from('hub_receivables').select('proposal_id').eq('proposal_id',id)))).toEqual([])
 }finally{await f.cleanup()}
})

test('Navegador: duas sessões revisam conflito e formalizam com PDF sem recadastrar contrato',async({browser})=>{
 test.setTimeout(60_000)
 const f=await operationalFixture(),contexts=[]
 try{
  const {op}=await accepted(f)
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  const enter=async user=>{
   const context=await browser.newContext({viewport:{width:1440,height:1000}})
   contexts.push(context)
   const page=await context.newPage()
   await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),user.session)
   await page.goto('/')
   await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
   await page.getByRole('button',{name:'Contrato fictício',exact:true}).click()
   await expect(page.getByRole('heading',{name:'Contrato fictício',exact:true})).toBeVisible()
   return page
  }
  const [a,b]=await test.step('Abrir a negociação nas duas sessões',async()=>[await enter(f.owner),await enter(f.second)])
  await test.step('Receber conflito de revisão na segunda sessão',async()=>{
   await a.getByLabel('Nome da negociação').fill('Contrato fictício revisado')
   await b.getByLabel('Observação relevante').fill('Anotação concorrente preservada')
   await a.getByRole('button',{name:'Salvar negociação',exact:true}).click()
   await expect(a.getByRole('heading',{name:'Contrato fictício revisado',exact:true})).toBeVisible()
   await b.getByRole('button',{name:'Salvar negociação',exact:true}).click()
   await expect(b.getByText(/Outra sessão alterou a negociação/)).toBeVisible()
   await expect(b.getByRole('button',{name:'Recuperar meu rascunho para revisar',exact:true})).toBeVisible()
  })
  const dialog=a.getByRole('dialog')
  const submit=dialog.getByRole('button',{name:'Confirmar contratação',exact:true})
  const ends=dialog.getByLabel('Término da contratação',{exact:true})
  await test.step('Apontar o término inválido em uma seção recolhida',async()=>{
   await a.getByRole('tab',{name:'Propostas e contratos',exact:true}).click()
   await a.getByRole('button',{name:'Formalizar contratação',exact:true}).click()
   await dialog.getByLabel('Contrato assinado (PDF até 10 MB)').setInputFiles({name:'contrato-ficticio.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nAssinatura fictícia para teste\n%%EOF')})
   await chooseOption(dialog.getByLabel('Responsável do contrato'),f.owner.id)
   await dialog.getByLabel('Confirmação administrativa').fill('Confirmo contratação e documento fictícios')
   const dates=dialog.getByText('Vigência e renovação (opcional)',{exact:true})
   await dates.click()
   await ends.fill('2000-01-01')
   await expect(ends).toHaveValue('2000-01-01')
   await dates.click()
   await expect(ends).toBeHidden()
   const owner=dialog.getByRole('combobox',{name:'Responsável do contrato',exact:true})
   const ownerName=await owner.inputValue()
   expect(ownerName).not.toBe('')
   let releaseDirectory
   const gate=new Promise(resolve=>{releaseDirectory=resolve})
   const directory='**/rest/v1/rpc/hub_registry_people'
   await a.route(directory,async route=>{await gate;await route.continue()},{times:1})
   try{
    const requested=a.waitForRequest(request=>request.url().includes('/rpc/hub_registry_people'))
    await a.evaluate(workspace=>{const channel=new BroadcastChannel('decifaz-work-'+workspace);channel.postMessage('changed');channel.close()},f.workspace)
    await requested
    await expect(owner).toHaveValue(ownerName)
    await submit.click()
    await expect(dialog.getByRole('alert')).toContainText('Informe um término igual ou posterior ao início da contratação.')
   }finally{releaseDirectory()}
   await expect(ends).toBeFocused()
   await expect(ends).toHaveAccessibleDescription('Informe um término igual ou posterior ao início da contratação.')
   await expect(dialog.getByLabel('Confirmação administrativa')).toHaveValue('Confirmo contratação e documento fictícios')
  })
  await test.step('Corrigir a vigência e conferir a formalização persistida',async()=>{
   await ends.fill(f.today)
   await expect(ends).toHaveValue(f.today)
   const [saved]=await Promise.all([
    a.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes('/rpc/hub_formalize_opportunity'),{timeout:10_000}),
    submit.click(),
   ])
   expect(saved.request().postDataJSON().body.ends_on).toBe(f.today)
   expect(saved.status()).toBe(200)
   expect((await saved.json()).status).toBe('saved')
   await expect(dialog).toHaveCount(0)
   await expect(a.getByText('Contrato vinculado',{exact:true})).toBeVisible()
   expect((await checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}))).opportunity.status).toBe('won')
  })
  await test.step('Capturar a formalização em desktop e celular',async()=>{
   await a.screenshot({path:'test-results/formalizacao-desktop-claro.png',fullPage:true})
   await a.setViewportSize({width:390,height:844})
   await a.evaluate(()=>document.documentElement.dataset.theme='dark')
   await a.screenshot({path:'test-results/formalizacao-mobile-escuro.png',fullPage:true})
   expect(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  })
 }finally{
  try{await Promise.all(contexts.map(context=>context.close()))}finally{await f.cleanup()}
 }
})

test('Pipeline e CSV: recorte completo, valores negados e conversão sem inventar histórico legado',async()=>{
 const f=await operationalFixture();try{
  const gate=await f.owner.client.rpc('hub_journey_enabled',{w:f.workspace});expect(gate.error).toBeNull();expect(gate.data).toBe(false)
  sql(`insert into hub_opportunities(workspace_id,lead_id,title) select '${f.workspace}','${f.prospect}','Oportunidade fictícia '||n from generate_series(1,61)n`)
  const page=await checked(f.restricted.client.rpc('hub_opportunities_page',{w:f.workspace,q:'Oportunidade fictícia'}));expect(page.total).toBe(61);expect(page.rows).toHaveLength(25)
  const csv=await checked(f.restricted.client.rpc('hub_opportunity_export',{w:f.workspace,q:'Oportunidade fictícia'}));expect(csv).toHaveLength(61);expect(csv.every(x=>x.potential_setup===null&&x.potential_monthly===null)).toBe(true)
  const report=await checked(f.restricted.client.rpc('hub_opportunity_metrics',{w:f.workspace,start_on:f.today,end_on:f.today}));expect(report.created).toBe(61);expect(report.formalized).toBe(0);expect(report.legacy_excluded).toBe(3);expect(report.customer_response_available).toBe(false)
  await checked(f.admin.from('hub_members').update({active:false}).eq('workspace_id',f.workspace).eq('user_id',f.restricted.id));expect((await f.restricted.client.rpc('hub_opportunity_export',{w:f.workspace})).error?.code).toBe('42501')
 }finally{await f.cleanup()}
})

test('Previsões contratuais: dia 31, ano bissexto, projeto opcional, geração repetida e cancelamento',async()=>{
 const f=await operationalFixture();try{
  const{op,id}=await accepted(f),c=uuid(),d=uuid();await checked(f.owner.client.storage.from('hub-private-documents').upload(f.workspace+'/opportunity/'+op.id+'/'+d+'.pdf',Buffer.from('%PDF-1.4\nFictício\n%%EOF'),{contentType:'application/pdf'}))
  const result=await checked(f.owner.client.rpc('hub_formalize_opportunity',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),body:{proposal_id:id,contract_id:c,document_id:d,document_label:'futuro-ficticio.pdf',owner_id:f.owner.id,starts_on:'2028-01-31',ends_on:'2028-05-31',project_mode:'create',forecasts_confirmed:true,confirmation:'Vigência futura e geração fictícias confirmadas'}}));expect(result.status).toBe('saved')
  const rows=await checked(f.owner.client.from('hub_receivables').select('kind,due_on,period').eq('proposal_id',id).order('due_on'));expect(rows.filter(r=>r.kind==='Mensalidade').map(r=>r.due_on)).toEqual(['2028-01-31','2028-02-29','2028-03-31','2028-04-30','2028-05-31']);expect((await checked(f.owner.client.from('hub_projects_visible').select('opportunity_id').eq('proposal_id',id).single())).opportunity_id).toBe(op.id)
  const revision=(await checked(f.owner.client.rpc('hub_contract_detail',{w:f.workspace,c}))).revision
  sql(`update hub_contracts set status='Cancelado' where workspace_id='${f.workspace}' and id='${c}';select hub_private.contract_forecasts('${f.workspace}','${c}','2030-12-31')`)
  expect((await checked(f.owner.client.from('hub_receivables').select('kind,due_on,period').eq('proposal_id',id).order('due_on')))).toEqual(rows)
  expect((await checked(f.owner.client.rpc('hub_contract_detail',{w:f.workspace,c}))).revision).toBeGreaterThanOrEqual(revision)
 }finally{await f.cleanup()}
})

test('Documento da proposta é privado e imutável; nova versão impede formalizar a aprovação anterior',async()=>{
 const f=await operationalFixture();try{
  const{op,id}=await accepted(f),d=uuid(),path=f.workspace+'/proposal/'+id+'/'+d+'.pdf';await checked(f.owner.client.storage.from('hub-private-documents').upload(path,Buffer.from('%PDF-1.4\nProposta fictícia\n%%EOF'),{contentType:'application/pdf'}))
  const args={w:f.workspace,d,k:'proposal',r:id,path,label:'proposta-v1-ficticia.pdf'};expect(await checked(f.owner.client.rpc('hub_attach_document',args))).toBe(d);expect(await checked(f.owner.client.rpc('hub_attach_document',args))).toBe(d);expect((await f.owner.client.rpc('hub_attach_document',{...args,label:'troca-indevida.pdf'})).error?.code).toBe('22023');expect((await f.restricted.client.storage.from('hub-private-documents').download(path)).error).toBeTruthy()
  const updated=await checked(f.owner.client.rpc('hub_opportunity_command',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),command:'proposal',body:{id:uuid(),series_id:id,version:2,record:{title:'Versão revisada fictícia',scope:'Novo escopo requer novo aceite',setup:2600,monthly:190,terms:'Condição nova fictícia',services:[],validity:f.today}}}));expect(updated.status).toBe('saved')
  expect((await f.owner.client.rpc('hub_formalize_opportunity',{w:f.workspace,o:op.id,expected_revision:updated.current.opportunity.revision,operation_id:uuid(),body:{proposal_id:id,contract_id:uuid(),document_id:uuid(),document_label:'ficticio.pdf',owner_id:f.owner.id,starts_on:f.today,project_mode:'none',forecasts_confirmed:false,confirmation:'Não pode usar versão antiga'}})).error?.message).toBe('Escolha a versão atual aprovada pela Administração')
  expect((await checked(f.owner.client.from('hub_private_documents').select('id').eq('record_id',id)))).toHaveLength(1)
 }finally{await f.cleanup()}
})

test('Formalização mantém a proposta escolhida quando outra sessão aprova uma alternativa',async({page})=>{
 const f=await operationalFixture()
 try{
  const {op,id}=await accepted(f)
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Contrato fictício',exact:true}).click()
  await page.getByRole('tab',{name:'Propostas e contratos',exact:true}).click()
  await page.getByRole('button',{name:'Formalizar contratação',exact:true}).click()
  const dialog=page.getByRole('dialog')
  const proposal=dialog.getByLabel('Proposta aprovada')
  const document=dialog.getByLabel('Contrato assinado (PDF até 10 MB)')
  const confirmation=dialog.getByLabel('Confirmação administrativa')
  const forecasts=dialog.getByLabel('Confirmo gerar previsões da implantação e mensalidades contratadas')
  const submit=dialog.getByRole('button',{name:'Confirmar contratação',exact:true})
  const pdf=name=>({name,mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nContrato fictício\n%%EOF')})
  await expect(proposal).toHaveValue(id)
  await document.setInputFiles(pdf('contrato-original-ficticio.pdf'))
  await chooseOption(dialog.getByLabel('Responsável do contrato'),f.owner.id)
  await forecasts.check()
  await confirmation.fill('Confirmação da proposta original fictícia')

  const alternate='00000000-0000-4000-8000-000000000001'
  const body={id:alternate,series_id:alternate,version:1,record:{title:'Alternativa fictícia',scope:'Escopo da alternativa fictícia',setup:3500,monthly:200,terms:'Condições alternativas fictícias',services:[],validity:f.today}}
  let revision=op.revision
  for(const proposalBody of [body,{...body,record:null,decision:'Enviada',occurred:f.today,evidence:'Envio fictício',channel:'Reunião'},{...body,record:null,decision:'Aceita',occurred:f.today,evidence:'Aceite administrativo fictício'}]){
   const result=await checked(f.second.client.rpc('hub_opportunity_command',{w:f.workspace,o:op.id,expected_revision:revision,operation_id:uuid(),command:'proposal',body:proposalBody}))
   expect(result.status).toBe('saved')
   revision=result.current.opportunity.revision
  }
  await submit.click()
  await expect(dialog.getByRole('alert')).toContainText('Outra sessão alterou a oportunidade.')
  await expect(proposal.getByRole('option',{name:'Alternativa fictícia · v1'})).toHaveCount(1)
  await expect(proposal).toHaveValue(id)
  await expect(confirmation).toHaveValue('Confirmação da proposta original fictícia')
  await expect(document).toHaveValue(/contrato-original-ficticio\.pdf/)
  await expect(forecasts).toBeChecked()
  expect(await checked(f.second.client.from('hub_contracts').select('id').eq('opportunity_id',op.id))).toEqual([])

  await proposal.selectOption(alternate)
  await expect(dialog).toContainText('Escopo da alternativa fictícia')
  await expect(document).toHaveValue('')
  await expect(confirmation).toHaveValue('')
  await expect(forecasts).not.toBeChecked()
  await document.setInputFiles(pdf('contrato-alternativo-ficticio.pdf'))
  await confirmation.fill('Confirmação da alternativa fictícia')
  await submit.click()
  await expect(dialog).toHaveCount(0)
  const contracts=await checked(f.second.client.from('hub_contracts').select('proposal_id').eq('opportunity_id',op.id))
  expect(contracts).toEqual([{proposal_id:alternate}])
 }finally{await f.cleanup()}
})

test('Editor de proposta: conflito visível preserva rascunho e exige revisão sem expor preço',async({page})=>{
 const f=await operationalFixture();try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  let op=(await checked(f.owner.client.rpc('hub_save_opportunity',{w:f.workspace,o:null,expected_revision:null,operation_id:uuid(),body:{company_id:f.prospect,title:'Conflito de proposta fictício'}}))).current.opportunity
  const id=uuid(),record={title:'Proposta concorrente fictícia',scope:'Escopo inicial fictício',setup:2500,monthly:180,terms:'Condição financeira reservada',services:[],validity:f.today},command=async rec=>{op=(await checked(f.owner.client.rpc('hub_opportunity_command',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),command:'proposal',body:{id,series_id:id,version:1,record:rec}}))).current.opportunity};await command(record)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.restricted.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click();await page.getByRole('button',{name:'Conflito de proposta fictício',exact:true}).click();await page.getByRole('tab',{name:'Propostas e contratos',exact:true}).click();await page.getByRole('button',{name:'Proposta concorrente fictícia · v1 · Rascunho',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Escopo e entregáveis').fill('Rascunho comercial a revisar')
  await command({...record,scope:'Escopo administrativo recente',setup:3900,monthly:290})
  await dialog.getByRole('button',{name:'Salvar rascunho',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Outra sessão alterou esta negociação',exact:true})).toBeVisible();await expect(dialog).toContainText('Escopo administrativo recente');await expect(dialog).not.toContainText('3900');await expect(dialog.getByLabel('Escopo e entregáveis')).toHaveValue('Rascunho comercial a revisar')
  await dialog.getByRole('button',{name:'Conferi os dados atuais; revisar meu rascunho',exact:true}).click();await dialog.getByRole('button',{name:'Salvar rascunho',exact:true}).click();await expect(dialog).toHaveCount(0)
  const current=await checked(f.owner.client.from('hub_proposals_visible').select('record').eq('id',id).single());expect(current.record.scope).toBe('Rascunho comercial a revisar');expect(current.record.setup).toBe(3900);expect(current.record.monthly).toBe(290)
  op=(await checked(f.owner.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}))).opportunity
  await checked(f.owner.client.rpc('hub_opportunity_command',{w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),command:'proposal',body:{id:uuid(),series_id:id,version:2,record:{...record,title:'Versão 2 fictícia',scope:'Escopo da versão nova fictícia'}}}))
  await page.getByRole('button',{name:'Voltar às oportunidades',exact:true}).click();await page.getByRole('button',{name:'Conflito de proposta fictício',exact:true}).click();await page.getByRole('tab',{name:'Propostas e contratos',exact:true}).click();await page.getByRole('button',{name:'Proposta concorrente fictícia · v1 · Substituída',exact:true}).click();await dialog.getByRole('button',{name:'v2 · Rascunho',exact:true}).click();await expect(dialog.getByRole('heading',{name:'Versão 2 fictícia',exact:true})).toBeVisible();await expect(dialog.getByLabel('Escopo e entregáveis')).toHaveValue('Escopo da versão nova fictícia')
 }finally{await f.cleanup()}
})

test('Jornada central no navegador: empresa nova, diagnóstico agendado e realizado, proposta, aceite e contrato com projeto',async({page})=>{
 const f=await operationalFixture();try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click();await page.getByRole('button',{name:'Nova oportunidade',exact:true}).click();const d=page.getByRole('dialog');await d.getByLabel('Cadastrar uma nova empresa').check();await d.getByLabel('Nome da empresa').fill('Empresa da jornada completa · fictícia');await d.getByLabel('Nome da negociação').fill('Jornada central completa · fictícia');await d.getByRole('button',{name:'Criar oportunidade',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByLabel('Etapa atual').selectOption('contact');await page.getByLabel('Observação relevante').fill('Primeiro contato relevante fictício');await page.getByRole('button',{name:'Salvar negociação',exact:true}).click();await expect(page.getByLabel('Observação relevante')).toHaveValue('')
  await page.getByRole('button',{name:'Agendar diagnóstico',exact:true}).click();await d.getByLabel('Horário do diagnóstico (Fortaleza)').fill('14:00');await chooseOption(d.getByLabel('Responsável pelo diagnóstico'),f.owner.id);await d.getByLabel('Participantes',{exact:true}).fill('Gestão fictícia');await d.getByLabel('Pauta',{exact:true}).fill('Conhecer necessidades fictícias');await d.getByRole('button',{name:'Agendar diagnóstico',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByRole('button',{name:'Conduzir diagnóstico',exact:true}).click();await d.getByLabel('Situação',{exact:true}).selectOption('Realizada');await d.getByLabel('Resumo do diagnóstico',{exact:true}).fill('Necessidade fictícia observada na reunião');await d.getByRole('button',{name:'Salvar reunião',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByRole('button',{name:'Preparar proposta',exact:true}).click();await d.getByLabel('Título',{exact:true}).fill('Implantação fictícia da jornada');await d.getByLabel('Escopo e entregáveis').fill('Configuração e treinamento fictícios');await d.getByRole('button',{name:'Valores e condições',exact:false}).click();await d.getByLabel('Implantação (R$)').fill('3500');await d.getByLabel('Mensalidade (R$)').fill('220');await d.getByLabel('Condições, limites e dependências').fill('Condição fictícia confirmada');await d.getByRole('button',{name:'Salvar rascunho',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByRole('tab',{name:'Propostas e contratos',exact:true}).click();await page.getByRole('button',{name:'Implantação fictícia da jornada · v1 · Rascunho',exact:true}).click();await d.getByLabel('Nova situação').selectOption('Enviada');await d.getByLabel('Canal de envio',{exact:true}).selectOption('Reunião');await d.getByLabel('Canal, evidência ou contexto').fill('Entrega manual fictícia registrada');await d.getByRole('button',{name:'Registrar envio',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByRole('button',{name:'Implantação fictícia da jornada · v1 · Enviada',exact:true}).click();await d.getByLabel('Nova situação').selectOption('Aceita');await d.getByLabel('Evidência do aceite explícito').fill('Aceite administrativo fictício');await d.getByRole('button',{name:'Registrar aceite',exact:true}).click();await expect(d).toHaveCount(0)
  await page.getByRole('button',{name:'Formalizar contratação',exact:true}).click();await d.getByLabel('Contrato assinado (PDF até 10 MB)').setInputFiles({name:'jornada-assinada-ficticia.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nContrato inteiramente fictício\n%%EOF')});await chooseOption(d.getByLabel('Responsável do contrato'),f.owner.id);await d.getByLabel('Criar projeto com o escopo aprovado').check();await d.getByLabel('Confirmo gerar previsões da implantação e mensalidades contratadas').check();await d.getByLabel('Confirmação administrativa').fill('Documento, projeto e previsões fictícios conferidos');await d.getByRole('button',{name:'Confirmar contratação',exact:true}).click();await expect(d).toHaveCount(0);await expect(page.getByText('Contrato vinculado',{exact:true})).toBeVisible()
  const company=await checked(f.second.client.from('hub_leads').select('id').eq('name','Empresa da jornada completa · fictícia').single());expect((await checked(f.second.client.from('hub_meetings').select('id').eq('lead_id',company.id)))).toHaveLength(1);expect((await checked(f.second.client.from('hub_contracts').select('id').eq('lead_id',company.id)))).toHaveLength(1);expect((await checked(f.second.client.from('hub_projects_visible').select('proposal_id').eq('lead_id',company.id)))).toHaveLength(1)
  await page.getByRole('navigation').getByRole('button',{name:'Dashboard',exact:true}).click();await openDisclosure(page,'Indicadores e funil');const funnel=page.getByRole('region',{name:'Funil por oportunidade',exact:true});await expect(funnel).toBeVisible();await funnel.getByRole('button',{name:/Contratação concluída/}).click();await expect(page.getByRole('heading',{name:'Jornada comercial',exact:true})).toBeVisible();await expect(page.getByLabel('Etapa da oportunidade')).toHaveValue('closed');await expect(page.getByRole('button',{name:'Jornada central completa · fictícia',exact:true})).toBeVisible()
 }finally{await f.cleanup()}
})

test('Indicadores: recorte por data da interação, primeiro contato comprovado e CSV seguro',async({page})=>{
 test.setTimeout(90000)
 const f=await operationalFixture()
 try{
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  const shift=offset=>{
   const date=new Date(f.today+'T12:00:00Z')
   date.setUTCDate(date.getUTCDate()+offset)
   return date.toISOString().slice(0,10)
  }
  const create=async(title,offset,owner)=>{
   const created=await checked(f.owner.client.rpc('hub_save_opportunity',{
    w:f.workspace,o:null,expected_revision:null,operation_id:uuid(),body:{company_id:f.prospect,title,owner_id:owner},
   }))
   const id=created.current.opportunity.id
   return checked(f.admin.from('hub_opportunities').update({created_at:shift(offset)+'T12:00:00Z'}).eq('id',id).select('id,revision').single())
  }
  const record=async(op,offset,outcome='contact')=>{
   const res=await checked(f.owner.client.rpc('hub_record_opportunity_interaction',{
    w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid(),
    body:{outcome,occurred_on:shift(offset),summary:'Resumo privado fictício, 12345'},
   }))
   return res.current.opportunity
  }
  const early=await create('Contato antes do período',-10,f.owner.id)
  await record(await record(early,-7),-1)
  const measured=await create('Contato com dois dias',-5,f.owner.id)
  await record(await record(measured,-3),-2,'agreement')
  await record(await create('Contato com três dias',-5,f.second.id),-2)
  const previous=await create('Contato anterior ao cadastro',-4,f.owner.id)
  await record(await record(previous,-8),-1)
  const params={w:f.workspace,start_on:shift(-5),end_on:f.today}
  const metric=()=>f.restricted.client.rpc('hub_opportunity_metrics',params)
  const report=await checked(metric())
  expect(report.interactions).toEqual({
   total:5,recorded_from:f.today,outcomes:{contact:4,agreement:1},
   first_contact_count:2,first_contact_median_days:2.5,
  })
  expect(report.customer_response_available).toBe(false)
  expect(JSON.stringify(report)).not.toContain('Resumo privado')
  expect((await checked(f.restricted.client.rpc('hub_opportunity_metrics',{...params,owner_filter:f.owner.id}))).interactions)
   .toMatchObject({total:4,first_contact_count:1,first_contact_median_days:2})
  expect((await checked(f.restricted.client.rpc('hub_opportunity_metrics',{...params,start_on:shift(1),end_on:shift(2)}))).interactions)
   .toMatchObject({total:0,first_contact_count:0,first_contact_median_days:null})
  expect((await f.owner.client.rpc('hub_opportunity_metrics',{...params,w:f.other})).error?.code).toBe('42501')

  // This scenario validates the metrics for Comercial in one workspace.
  await checked(f.admin.from('hub_members').delete().eq('workspace_id',f.other).eq('user_id',f.restricted.id))
  page.setDefaultTimeout(15000)
  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.restricted.session)
  await page.goto('/')
  await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Indicadores',exact:true}).click()
  const panel=page.getByRole('region',{name:'Indicadores das oportunidades',exact:true})
  await panel.getByLabel('Oportunidades criadas desde',{exact:true}).fill(params.start_on)
  await panel.getByLabel('Oportunidades criadas até',{exact:true}).fill(params.end_on)
  const interactions=panel.getByRole('region',{name:'Interações da negociação',exact:true})
  await expect(interactions).toContainText('5 interações')
  await expect(interactions).toContainText('2,5 dias de mediana')
  const file=page.waitForEvent('download',{timeout:15000})
  await interactions.getByRole('button',{name:'Exportar interações do recorte',exact:true}).click()
  let csv=''
  for await(const chunk of await(await file).createReadStream())csv+=chunk.toString()
  expect(csv).toContain('"Total";"5"')
  expect(csv).toContain('"Contato realizado";"4"')
  expect(csv).toContain('"Mediana de dias até o primeiro contato";"2,5"')
  expect(csv).not.toContain('Resumo privado')

  await checked(f.admin.from('hub_members').update({active:false}).eq('workspace_id',f.workspace).eq('user_id',f.restricted.id))
  expect((await metric()).error?.code).toBe('42501')
}finally{await f.cleanup()}
})

test('Evidências da solução: seleção, validação, proposta enviada e contratação confirmada',async({page})=>{
 test.setTimeout(90000)
 page.setDefaultTimeout(15000)
 const f=await operationalFixture()
 try{
  const {op,id:proposal}=await accepted(f,['Site institucional'])
  const catalog=await checked(f.owner.client.from('hub_solutions').select('id,name').eq('workspace_id',f.workspace))
  const site=catalog.find(item=>item.name==='Site institucional')
  const unselected=catalog.find(item=>item.name==='Agendamento')
  const args={w:f.workspace,o:op.id,expected_revision:op.revision,operation_id:uuid()}
  const chosen=await checked(f.owner.client.rpc('hub_save_opportunity',{...args,body:{solution_ids:[site.id]}}))
  expect(chosen.current.opportunity.validated_solution_ids).toEqual([])
  const rejected={...args,expected_revision:chosen.current.opportunity.revision,operation_id:uuid(),body:{validated_solution_ids:[unselected.id]}}
  expect((await f.owner.client.rpc('hub_save_opportunity',rejected)).error?.code).toBe('22023')
  expect((await f.owner.client.rpc('hub_save_opportunity',{...rejected,w:f.other})).error?.code).toBe('42501')
  sql(`insert into hub_private.journey_settings values('${f.workspace}',true)`)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Triagem comercial',exact:true}).click()
  await page.getByRole('button',{name:'Contrato fictício',exact:true}).click()
  await page.getByRole('tab',{name:'Diagnóstico e soluções',exact:true}).click()
  const row=page.getByRole('list',{name:'Evidências por solução'}).getByRole('listitem').filter({hasText:'Site institucional'})
  await expect(row.getByText('Identificada',{exact:true})).toBeVisible()
  await expect(row.getByText('Proposta enviada',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Validar solução: Site institucional',exact:true}).click()
  await expect(row.getByText('Validada',{exact:true})).toBeVisible()
  const saved=await checked(f.second.client.rpc('hub_opportunity_detail',{w:f.workspace,o:op.id}))
  expect(saved.opportunity.validated_solution_ids).toEqual([site.id])
  expect((await checked(f.second.client.rpc('hub_save_opportunity',rejected))).status).toBe('conflict')
  const audit=await checked(f.second.client.rpc('hub_opportunity_history',{w:f.workspace,o:op.id}))
  expect(audit.filter(event=>event.kind==='solution_validation')).toEqual([
   expect.objectContaining({actor_id:f.owner.id,payload:{before:[],after:[site.id]}}),
  ])

  const document=uuid()
  const pdf=Buffer.from('%PDF-1.4\nAssinatura fictícia\n%%EOF')
  await checked(f.second.client.storage.from('hub-private-documents').upload(
   f.workspace+'/opportunity/'+op.id+'/'+document+'.pdf',pdf,{contentType:'application/pdf'}))
  await checked(f.second.client.rpc('hub_formalize_opportunity',{
   w:f.workspace,o:op.id,expected_revision:saved.opportunity.revision,operation_id:uuid(),
   body:{proposal_id:proposal,contract_id:uuid(),document_id:document,document_label:'ficticio.pdf',
    owner_id:f.owner.id,starts_on:f.today,project_mode:'none',forecasts_confirmed:false,confirmation:'Confirmação fictícia'},
  }))
  await expect(row.getByText(/Contratação registrada · Vigente/)).toBeVisible({timeout:20000})
 }finally{await f.cleanup()}
})
