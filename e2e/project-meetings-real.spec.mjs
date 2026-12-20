import {recordTab} from './helpers/portal-ui.mjs'
import {test,expect} from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
test.use({actionTimeout:15000})
test('Reunião vinculada: ata, revisão e atividade atômica sem transmitir conteúdo interno',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente pilha local.');test.setTimeout(120000)
 const f=await operationalFixture(),m=randomUUID()
 try{
  const body={date:f.today,state:'Realizada',contract_id:null,participants:'Dois participantes fictícios',agenda:'Pauta interna fictícia',summary:'ATA INTERNA NÃO APRESENTAR',decisions:'Decisão interna de teste',owner:'Sócio fictício',next:'Executar decisão da ata',due:f.today,callUrl:'https://example.invalid/chamada-ficticia'}
  const args={w:f.workspace,p:f.proposal,m,expected_revision:null,operation_id:randomUUID(),body,follow:true}
  const saved=await checked(f.owner.client.rpc('hub_save_project_meeting',args));expect(saved.current.project_id).toBe(f.proposal);expect(await checked(f.owner.client.rpc('hub_save_project_meeting',args))).toEqual(saved)
  expect(await checked(f.owner.client.from('hub_activities').select('id,project_proposal_id').eq('meeting_id',m))).toHaveLength(1)
  expect((await f.restricted.client.rpc('hub_save_project_meeting',{...args,m:randomUUID(),operation_id:randomUUID()})).error?.code).toBe('42501')
  expect((await f.owner.client.rpc('hub_save_project_meeting',{...args,w:f.other,operation_id:randomUUID()})).error?.code).toBe('42501')
  const edits=await Promise.all([f.owner,f.second].map(u=>checked(u.client.rpc('hub_save_project_meeting',{...args,expected_revision:0,operation_id:randomUUID(),body:{...body,decisions:'Decisão revisada'}}))));expect(edits.map(x=>x.status).sort()).toEqual(['conflict','saved'])
  expect((await f.owner.client.from('hub_meetings').update({record:{...body,summary:'Gravação legada desatualizada'}}).eq('workspace_id',f.workspace).eq('id',m)).error?.code).toBe('42501')
  const rejected=randomUUID();sql(`create function public.test_meeting_event_failure() returns trigger language plpgsql as $$begin if new.record_id='${rejected}'::uuid then raise exception 'Falha fictícia de auditoria';end if;return new;end$$;create trigger test_meeting_event_failure before insert on public.hub_registry_events for each row execute function public.test_meeting_event_failure();`)
  try{expect((await f.owner.client.rpc('hub_save_project_meeting',{...args,m:rejected,operation_id:randomUUID()})).error).toBeTruthy();expect(await checked(f.owner.client.from('hub_meetings').select('id').eq('id',rejected))).toHaveLength(0);expect(await checked(f.owner.client.from('hub_activities').select('id').eq('meeting_id',rejected))).toHaveLength(0)}finally{sql('drop trigger test_meeting_event_failure on public.hub_registry_events;drop function public.test_meeting_event_failure();')}
  expect((await checked(f.owner.client.rpc('hub_registry_timeline',{w:f.workspace,r:f.proposal}))).some(e=>e.kind==='meeting'&&e.record_id===m)).toBe(true)
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/');await page.getByRole('navigation').getByRole('button',{name:'Projetos e entregas',exact:true}).click();await page.getByRole('button',{name:'Pedidos digitais · Horizonte',exact:true}).click();await recordTab(page,'Reuniões');await expect(page.getByRole('heading',{name:'Reuniões do projeto',exact:true})).toBeVisible();await expect(page.getByRole('dialog')).toContainText('ATA INTERNA NÃO APRESENTAR');await page.getByRole('button',{name:'Preparar / registrar ata',exact:true}).click();await expect(page.getByLabel(/^Ata interna/)).toHaveValue('ATA INTERNA NÃO APRESENTAR');await expect(page.locator('summary').filter({hasText:'Apresentação e prévia local'})).toBeVisible();await page.locator('summary').filter({hasText:'Como usar a chamada'}).click();await expect(page.getByText('o Hub não fornece videoconferência nativa.',{exact:false})).toBeVisible()
  await page.getByRole('dialog').getByRole('button',{name:'Fechar',exact:true}).click();await page.getByRole('navigation').getByRole('button',{name:'Agenda operacional',exact:true}).click();await page.getByRole('combobox',{name:'Registros',exact:true}).selectOption('all');await page.getByLabel('Buscar na agenda',{exact:true}).fill('Dois participantes fictícios');await page.getByRole('button',{name:'Reunião · Dois participantes fictícios',exact:true}).click();await expect(page.getByRole('dialog').getByRole('heading',{name:'Reuniões do projeto',exact:true})).toBeVisible()
  await checked(f.owner.client.rpc('hub_update_member_active',{w:f.workspace,u:f.second.id,enabled:false,expected_revision:0}));expect((await f.second.client.rpc('hub_save_project_meeting',{...args,expected_revision:1,operation_id:randomUUID()})).error?.code).toBe('42501')
 }finally{sql(`delete from public.hub_registry_events where workspace_id='${f.workspace}';delete from public.hub_lead_audit where workspace_id='${f.workspace}';delete from public.hub_activity_events where workspace_id='${f.workspace}';`);await f.cleanup();sql(`delete from public.hub_registry_events where workspace_id='${f.workspace}';`)}
})

test('Regime do projeto: revisão, aprovação administrativa e leitura financeira sem lançamentos',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente pilha local.')
 test.setTimeout(120000)
 const f=await operationalFixture()
 try{
  const scope='Cardápio digital'
  const body={regime:'incentive',terms:'Condições fictícias sem divisão automática',reference:'Ata fictícia de aprovação',participants:[f.second.id]}
  const args={w:f.workspace,p:f.proposal,scope_name:scope,expected_revision:0,operation_id:randomUUID(),command:'draft',body}
  const ledger=async()=>Promise.all(['hub_receivables','hub_receipts'].map(table=>
   checked(f.admin.from(table).select('*').eq('workspace_id',f.workspace).order('proposal_id'))))
  const before=await ledger()
  expect((await f.restricted.client.rpc('hub_save_project_regime',args)).error?.code).toBe('42501')
  expect((await f.owner.client.rpc('hub_save_project_regime',{...args,w:f.other})).error?.code).toBe('42501')
  expect((await f.owner.client.rpc('hub_save_project_regime',{...args,scope_name:'Serviço fora do escopo'})).error?.code).toBe('22023')
  const otherArgs={...args,operation_id:randomUUID()}
  const simultaneous=await Promise.all([
   checked(f.owner.client.rpc('hub_save_project_regime',args)),
   checked(f.second.client.rpc('hub_save_project_regime',otherArgs)),
  ])
  expect(simultaneous.map(result=>result.status).sort()).toEqual(['conflict','saved'])
  const writer=simultaneous[0].status==='saved'?f.owner:f.second
  const saved=simultaneous.find(result=>result.status==='saved')
  expect(saved.current).toMatchObject({revision:1,state:'draft',actor_id:writer.id})
  expect(await checked(writer.client.rpc('hub_save_project_regime',writer===f.owner?args:otherArgs))).toEqual(saved)

  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Projetos e entregas',exact:true}).click()
  await page.getByRole('button',{name:'Pedidos digitais · Horizonte',exact:true}).click()
  await recordTab(page,'Regime financeiro')
  const panel=page.getByRole('region',{name:'Regime do projeto',exact:true})
  await expect(panel.getByText('Política de distribuição a definir.',{exact:true})).toBeVisible()
  await panel.getByRole('combobox',{name:'Escopo do regime',exact:true}).selectOption(scope)
  await expect(panel.getByText('Rascunho aguardando aprovação',{exact:true})).toBeVisible()
  await panel.getByRole('checkbox',{name:/Confirmo que as condições/}).check()
  await panel.getByRole('button',{name:'Registrar aprovação',exact:true}).click()
  await expect(panel.getByText('Aprovação registrada.',{exact:true})).toBeVisible()
  await checked(f.admin.from('hub_members').update({role:'finance'}).eq('workspace_id',f.workspace).eq('user_id',f.second.id))
  const read=user=>checked(user.client.from('hub_project_regime_versions').select('state,revision,actor_id')
   .eq('workspace_id',f.workspace).eq('project_id',f.proposal).order('revision'))
  expect(await read(f.second)).toEqual([
   {state:'draft',revision:1,actor_id:writer.id},{state:'approved',revision:2,actor_id:f.owner.id},
  ])
  expect(await read(f.restricted)).toEqual([])
  expect((await f.second.client.rpc('hub_save_project_regime',{...args,expected_revision:2,operation_id:randomUUID()})).error?.code).toBe('42501')
  expect((await f.owner.client.from('hub_project_regime_versions').update({terms:'Não sobrescrever'})
   .eq('workspace_id',f.workspace).eq('project_id',f.proposal)).error?.code).toBe('42501')
  expect(await ledger()).toEqual(before)
 }finally{
  sql(`delete from public.hub_role_audit where workspace_id='${f.workspace}';`)
  await f.cleanup()
 }
})
test('Titularidade: parte de terceiros fica separada e estorno preserva a conferência',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente pilha local.')
 test.setTimeout(120000)
 const f=await operationalFixture()
 try{
  const read=()=>checked(f.owner.client.from('hub_receipts').select('*').eq('workspace_id',f.workspace).eq('proposal_id',f.proposal).single())
  const receipt=await read()
  const origin={w:f.workspace,p:f.proposal,k:receipt.kind,m:receipt.period,i:receipt.id}
  const args={...origin,expected_revision:0,operation_id:randomUUID(),company:0,third_party:receipt.amount,reference:'Ata fictícia da destinação'}
  const rpc=(user,params)=>user.client.rpc('hub_save_receipt_ownership',params)
  expect((await rpc(f.restricted,args)).error?.code).toBe('42501')
  expect((await rpc(f.owner,{...args,w:f.other})).error?.code).toBe('42501')
  expect((await rpc(f.owner,{...args,company:0.01})).error?.code).toBe('22023')
  const results=await Promise.all([checked(rpc(f.owner,args)),checked(rpc(f.second,{...args,operation_id:randomUUID()}))])
  expect(results.map(item=>item.status).sort()).toEqual(['conflict','saved'])
  expect(await read()).toEqual(receipt)
  expect(await checked(f.restricted.client.from('hub_receipt_ownership_latest').select('*').eq('workspace_id',f.workspace))).toEqual([])

  await page.addInitScript(session=>localStorage.setItem('sb-127-auth-token',JSON.stringify(session)),f.owner.session)
  await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Financeiro',exact:true}).click()
  await page.getByRole('button',{name:'Titularidade dos recebimentos',exact:true}).click()
  await page.getByRole('combobox',{name:'Recebimento para conferir',exact:true}).selectOption({index:1})
  await expect(page.getByText('Revisão 1 · Ata fictícia da destinação',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Preparar conferência',exact:true}).click()
  await page.getByLabel('Valor de terceiros',{exact:true}).fill(String(receipt.amount-100))
  await page.getByLabel('Referência da conferência',{exact:true}).fill('Conferência fictícia parcial')
  await page.getByRole('button',{name:'Salvar conferência',exact:true}).click()
  await expect(page.getByText('Conferência registrada.',{exact:true})).toBeVisible()
  await expect(page.getByText('Revisão 2 · Conferência fictícia parcial',{exact:true})).toBeVisible()
  expect(await read()).toEqual(receipt)
  await checked(f.owner.client.rpc('hub_reverse_receipt',{...origin,reason:'Estorno fictício'}))
  expect((await rpc(f.owner,{...args,expected_revision:2,operation_id:randomUUID()})).error?.code).toBe('22023')
  const versions=await checked(f.owner.client.from('hub_receipt_ownership_versions').select('revision,third_party_amount')
   .eq('workspace_id',f.workspace).eq('receipt_id',receipt.id).order('revision'))
  expect(versions).toEqual([{revision:1,third_party_amount:receipt.amount},{revision:2,third_party_amount:receipt.amount-100}])
 }finally{await f.cleanup()}
})