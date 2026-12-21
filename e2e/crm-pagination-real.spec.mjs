import {test,expect} from '@playwright/test'
import {openDisclosure} from './helpers/portal-ui.mjs'
import {operationalFixture,checked} from './helpers/operational-fixture.mjs'
import {sql} from './helpers/local-db.mjs'
test.use({actionTimeout:15000})
test('CRM: busca/contagem/exportação completa acima de 1000, ordem estável, filtros e retorno à página',async({page})=>{
 test.skip(process.env.HUB_REAL_E2E!=='1','Somente Supabase local.');test.setTimeout(120000)
 const f=await operationalFixture()
 try{
  await checked(f.admin.from('hub_leads').insert(Array.from({length:1005},(_,i)=>({workspace_id:f.workspace,name:'Volume fictício '+String(i).padStart(4,'0'),segment:'Alimentação',city:'Fortaleza',created_at:'2026-11-01T12:00:00Z',profile:{owner_id:i%2?f.second.id:f.owner.id}}))))
  const params={w:f.workspace,q:'Volume',sort_by:'Nome',page_size:25,page_offset:0}
  const first=await checked(f.owner.client.rpc('hub_crm_page',params)),next=await checked(f.owner.client.rpc('hub_crm_page',{...params,page_offset:25}))
  expect(first.total).toBe(1005);expect(first.rows).toHaveLength(25);expect(next.rows[0].name).toBe('Volume fictício 0025');expect(new Set([...first.rows,...next.rows].map(l=>l.id)).size).toBe(50)
  expect((await checked(f.owner.client.rpc('hub_crm_page',{...params,q:'cafe'}))).rows[0].id).toBe(f.lead)
  const csv=await checked(f.restricted.client.rpc('hub_crm_export',{w:f.workspace,q:'Volume',s:'',o:'Marina · fictícia',p:'',sort_by:'Nome'}))
  expect(csv.split('\r\n')).toHaveLength(504);expect(csv).not.toContain('Caio · fictício');expect(csv).not.toContain('2400')
  expect((await f.owner.client.rpc('hub_crm_page',{...params,w:f.other})).error?.code).toBe('42501')
  await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('/')
  await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByLabel('Buscar leads').fill('Volume')
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('1–25 de 1005')
  let applySort;const sortHeld=new Promise(resolve=>{applySort=resolve})
  await page.route('**/rest/v1/rpc/hub_crm_page',async route=>{
   const params=route.request().postDataJSON()
   if(params.sort_by==='Nome'&&params.page_offset===0)await sortHeld
   await route.continue()
  })
  const sorting=page.waitForRequest(r=>r.url().includes('/rpc/hub_crm_page')&&r.postDataJSON().sort_by==='Nome')
  await page.getByRole('combobox',{name:'Ordenar',exact:true}).selectOption('Nome')
  await sorting
  try{await expect(page.getByRole('button',{name:'Próxima página',exact:true})).toBeDisabled()}finally{applySort()}
  await expect(page.getByRole('button',{name:'Volume fictício 0000',exact:true})).toBeVisible()
  // A refresh of the same slice must not drop a pagination click.
  let releaseCurrent;const heldCurrent=new Promise(resolve=>{releaseCurrent=resolve})
  await page.route('**/rest/v1/rpc/hub_crm_page',async route=>{await heldCurrent;await route.continue()},{times:1})
  const refreshingCurrent=page.waitForRequest(r=>r.url().includes('/rpc/hub_crm_page')&&r.postDataJSON().page_offset===0)
  await page.evaluate(w=>{const channel=new BroadcastChannel('decifaz-work-'+w);channel.postMessage('changed');channel.close()},f.workspace)
  await refreshingCurrent
  try{
   const nextPage=page.getByRole('button',{name:'Próxima página',exact:true})
   await expect(nextPage).toBeEnabled();await nextPage.click()
   await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1005')
  }finally{releaseCurrent()}
  await page.getByRole('button',{name:'Volume fictício 0025',exact:true}).click()
  await page.getByRole('button',{name:'← Voltar à lista',exact:true}).click()
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1005')
  await expect(page.getByLabel('Buscar leads')).toHaveValue('Volume')
  await expect(page.getByRole('button',{name:'Volume fictício 0025',exact:true})).toBeFocused()
  // A refresh after returning must not unmount the focused row while its RPC is pending.
  let release;const held=new Promise(resolve=>{release=resolve})
  await page.route('**/rest/v1/rpc/hub_crm_page',async route=>{await held;await route.continue()},{times:1})
  const refreshing=page.waitForRequest(r=>r.url().includes('/rpc/hub_crm_page'))
  await page.evaluate(w=>{const channel=new BroadcastChannel('decifaz-work-'+w);channel.postMessage('changed');channel.close()},f.workspace)
  await refreshing
  try{await expect(page.getByRole('button',{name:'Volume fictício 0025',exact:true})).toBeFocused();await page.getByLabel('Buscar leads').focus()}finally{release()}
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1005')
  await expect(page.getByLabel('Buscar leads')).toBeFocused()
  await page.getByRole('button',{name:'Volume fictício 0025',exact:true}).focus()
  await checked(f.admin.from('hub_leads').update({name:'Saiu do filtro fictício'}).eq('id',next.rows[0].id))
  await page.evaluate(w=>{const channel=new BroadcastChannel('decifaz-work-'+w);channel.postMessage('changed');channel.close()},f.workspace)
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1004')
  await expect(page.getByLabel('Buscar leads')).toBeFocused()
  await checked(f.admin.from('hub_leads').update({name:'Volume fictício 0025'}).eq('id',next.rows[0].id))
  await page.evaluate(w=>{const channel=new BroadcastChannel('decifaz-work-'+w);channel.postMessage('changed');channel.close()},f.workspace)
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1005')
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar CRM CSV'}).click();let exported='';for await(const c of await(await download).createReadStream())exported+=c.toString()
  expect(exported.replace(/^\uFEFF/,'').split('\r\n')).toHaveLength(1006)
  await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('button',{name:'Dashboard',exact:true}).click()
  await openDisclosure(page,'Indicadores e funil')
  await expect(page.getByRole('button',{name:/Estabelecimentos/})).toContainText('1008')
  await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click()
  await page.getByLabel('Buscar leads').fill('Volume fictício 100')
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('1–5 de 5')
  await page.getByLabel('Buscar leads').fill('não existe fictício')
  await page.getByLabel('Buscar leads').fill('Volume fictício 000')
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('1–10 de 10')
  await expect(page.getByRole('button',{name:'Volume fictício 0000',exact:true})).toBeVisible()
  await page.getByLabel('Buscar leads').fill('Volume')
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('1–25 de 1005')
  await page.getByRole('button',{name:'Próxima página',exact:true}).click()
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('26–50 de 1005')
  // Another session changes the entire matching set; no page remains available.
  await checked(f.admin.from('hub_leads').update({name:'Removido do recorte fictício'}).eq('workspace_id',f.workspace).like('name','Volume%'))
  await page.getByRole('button',{name:'Atualizar',exact:true}).click()
  await expect(page.getByRole('navigation',{name:'Páginas do CRM'})).toContainText('0–0 de 0')
  await expect(page.getByRole('button',{name:'Página anterior',exact:true})).toBeDisabled()
 }finally{sql(`delete from public.hub_lead_audit where workspace_id='${f.workspace}';`);await f.cleanup()}
})
