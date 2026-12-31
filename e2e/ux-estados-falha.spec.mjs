import {test,expect} from '@playwright/test'

test.beforeEach(async({page})=>{
 test.skip(process.env.VITE_SUPABASE_URL!=='https://mock-hub.supabase.co','Requer API simulada.')
 await page.addInitScript(()=>localStorage.setItem('sb-mock-hub-auth-token',JSON.stringify({user:{id:'fake',email:'fake@example.invalid'},access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600})))
})

async function api(page,failing){
 await page.route('https://mock-hub.supabase.co/**',route=>{
  const path=new URL(route.request().url()).pathname
  if(failing.has(path.split('/').pop()))return route.fulfill({status:500,json:{message:'falha simulada'}})
  const rows={
   '/functions/v1/hub-workspaces':{workspaces:[{id:'w',name:'Espaço fictício',role:'admin'}]},
   '/rest/v1/rpc/hub_crm_page':{rows:[],total:0,owners:[]},
  }
  return route.fulfill({json:rows[path]??[]})
 })
 await page.goto('/')
}
const open=(page,name)=>page.getByRole('navigation').getByRole('button',{name,exact:true}).click()

test('Falha no CRM não vira cadastro vazio e a nova tentativa recupera',async({page})=>{
 const failing=new Set(['hub_crm_page'])
 await api(page,failing);await open(page,'Captação e CRM')
 await expect(page.getByRole('alert')).toContainText('Os cadastros não foram alterados')
 await expect(page.getByText(/0 estabelecimentos/)).toHaveCount(0)
 await expect(page.getByText('Nenhum registro encontrado')).toHaveCount(0)
 failing.clear();await page.getByRole('button',{name:'Tentar novamente',exact:true}).click()
 await expect(page.getByText('Nenhum registro encontrado')).toBeVisible()
})

test('Agenda e propostas fora do ar não aparecem como "em dia" ou vazias',async({page})=>{
 const failing=new Set(['hub_activities','hub_proposals_visible'])
 await api(page,failing)
 await expect(page.getByText('Fila de ações indisponível')).toBeVisible()
 await expect(page.getByText('Tudo em dia neste espaço')).toHaveCount(0)
 await open(page,'Propostas comerciais')
 await expect(page.getByText(/Os registros salvos não foram alterados/)).toBeVisible()
 await expect(page.getByText('Nenhuma proposta encontrada')).toHaveCount(0)
 failing.clear();await page.getByRole('button',{name:'Tentar novamente',exact:true}).click()
 await expect(page.getByText('Nenhuma proposta encontrada')).toBeVisible()
})

test('Consulta em andamento não mostra contagem zero nem lista vazia',async({page})=>{
 let release;const pending=new Promise(resolve=>{release=resolve})
 await api(page,new Set())
 await page.route('**/rest/v1/hub_contracts*',async route=>{await pending;await route.fulfill({json:[]})})
 await open(page,'Contratos')
 await expect(page.getByText('Consultando contratos…')).toBeVisible()
 await expect(page.getByText('Nenhum contrato neste recorte')).toHaveCount(0)
 release()
 await expect(page.getByText('Nenhum contrato neste recorte')).toBeVisible()
})
