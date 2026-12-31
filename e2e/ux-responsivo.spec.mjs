import {test,expect} from '@playwright/test'

test.beforeEach(async({page})=>{
 test.skip(process.env.VITE_SUPABASE_URL!=='https://mock-hub.supabase.co','Requer API simulada.')
 await page.addInitScript(()=>localStorage.setItem('sb-mock-hub-auth-token',JSON.stringify({user:{id:'fake',email:'fake@example.invalid'},access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600})))
})

async function api(page){
 const lead={id:'l',name:'Padaria e Confeitaria Horizonte Azul do Bairro Alto',segment:'Alimentação',city:'Fortaleza',stage:'Identificado',notes:'',created_at:'2026-11-01',profile:{owner:'Ana Exemplo',next:'Agendar visita de diagnóstico',due:'2026-11-10'}}
 await page.route('https://mock-hub.supabase.co/**',route=>{
  const rows={
   '/functions/v1/hub-workspaces':{workspaces:[{id:'w',name:'Espaço fictício',role:'admin'}]},
   '/rest/v1/rpc/hub_crm_page':{rows:[lead],total:1,owners:['Ana Exemplo']},
  }
  return route.fulfill({json:rows[new URL(route.request().url()).pathname]??[]})
 })
 await page.goto('/')
 await expect(page.getByRole('heading',{name:'Dashboard',level:1})).toBeVisible()
}
async function open(page,name){
 const menu=page.getByRole('button',{name:'Abrir navegação'})
 if(await menu.isVisible())await menu.click()
 await page.getByRole('navigation').getByRole('button',{name,exact:true}).click()
}

for(const width of [768,1280])test('Triagem em '+width+' px: "Triar" em uma linha e busca legível',async({page})=>{
 await page.setViewportSize({width,height:900});await api(page);await open(page,'Triagem comercial')
 const triar=page.getByRole('button',{name:/^Triar /})
 expect((await triar.boundingBox()).height).toBeLessThan(60)
 expect((await page.getByLabel('Buscar leads').boundingBox()).width).toBeGreaterThan(200)
})

for(const width of [360,390,768,1024])test('CRM em '+width+' px: ação de abrir dentro da tela',async({page})=>{
 await page.setViewportSize({width,height:800});await api(page);await open(page,'Captação e CRM')
 const abrir=page.getByRole('button',{name:/^Abrir Padaria/}),box=await abrir.boundingBox()
 expect(box.x+box.width).toBeLessThanOrEqual(width)
 expect(box.height).toBeGreaterThanOrEqual(44)
})

test('Triagem em 900 px: menu lateral aberto, lista em cartões sem rolagem lateral',async({page})=>{
 await page.setViewportSize({width:900,height:800});await api(page);await open(page,'Triagem comercial')
 await expect(page.getByRole('button',{name:/^Triar /})).toBeVisible()
 expect(await page.locator('.table-wrap').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(0)
})

test('diálogo de atividade: campos não encostam nas bordas',async({page})=>{
 await api(page);await open(page,'Agenda operacional')
 await page.getByRole('button',{name:/Nova atividade/}).first().click()
 await expect(page.locator('dialog fieldset.dialog-body')).toHaveCSS('padding-left','18px')
})

test('CRM em 360 px: nome do estabelecimento não passa por baixo da ação',async({page})=>{
 await page.setViewportSize({width:360,height:800});await api(page);await open(page,'Captação e CRM')
 const nome=await page.locator('.crm-table .lead-name').boundingBox(),abrir=await page.getByRole('button',{name:/^Abrir Padaria/}).boundingBox()
 expect(nome.x+nome.width).toBeLessThanOrEqual(abrir.x)
})

for(const width of [720,900])test('texto a 200% em '+width+' px: topo e cabeçalho sem rolagem lateral',async({page})=>{
 await page.setViewportSize({width,height:900});await api(page);await open(page,'Captação e CRM')
 await page.evaluate(()=>document.documentElement.style.fontSize='200%')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
})
