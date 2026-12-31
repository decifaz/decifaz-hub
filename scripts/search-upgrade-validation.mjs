import {apiUrl} from '../e2e/helpers/stack.mjs'
import {copySupabaseConfig,upgradeCommandError} from './upgrade-config.mjs'
import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync,readdirSync,copyFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {createServer} from 'vite'
import {chromium,expect} from '@playwright/test'
import {operationalFixture,checked} from '../e2e/helpers/operational-fixture.mjs'
import {registryFixture} from './registry-preview-fixture.mjs'
import {sql} from '../e2e/helpers/local-db.mjs'
if(!process.argv.includes('--reset-local-fixtures'))throw Error('Exige --reset-local-fixtures; não executar com prévia em revisão.')
const run=(bin,args,extra={})=>{const r=spawnSync(bin,args,{encoding:'utf8',shell:bin==='npx'&&process.platform==='win32',...extra});if(r.status!==0)throw upgradeCommandError(bin,args,r);return r.stdout}
const cli=args=>run('npx',['--yes','supabase@3.0.0',...args])
const values=Object.fromEntries(cli(['status','-o','env']).split(/\r?\n/).flatMap(l=>{const m=l.match(/^([A-Z_]+)="(.*)"$/);return m?[[m[1],m[2]]]:[]}))
if(values.API_URL!==apiUrl)throw Error('Recusa ambiente remoto')
const env={VITE_SUPABASE_URL:values.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:values.PUBLISHABLE_KEY,HUB_TEST_ADMIN_KEY:values.SECRET_KEY||values.SERVICE_ROLE_KEY}
Object.assign(process.env,{VITE_HUB_MODE:'shared',VITE_SUPABASE_URL:env.VITE_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY:env.VITE_SUPABASE_PUBLISHABLE_KEY})
const candidate=run('git',['rev-parse','HEAD']).trim(),version='20261120000000'
// Depois do merge, merge-base HEAD origin/main é o próprio candidato. O ensaio
// anterior à expansão precisa continuar usando o frontend sem a RPC de busca.
const introduction=run('git',['log','-1','--format=%H','--diff-filter=A','HEAD','--','supabase/migrations/20261120000000_busca_global.sql']).trim()
if(!introduction)throw Error('Histórico da migração de busca indisponível; faça checkout com histórico completo')
const baseline=run('git',['rev-parse',introduction+'^1']).trim(),root=resolve('.validation/search-upgrade-'+randomUUID())
mkdirSync(root,{recursive:true});const browser=await chromium.launch();let f
async function frontend(ref,label){
 const source=join(root,label);mkdirSync(source,{recursive:true});const archive=spawnSync('git',['archive',ref,'src','public','index.html','package.json','tsconfig.json'],{maxBuffer:30*1024*1024});if(archive.status!==0)throw Error('Snapshot indisponível')
 run('tar',['-xf','-','-C',source],{input:archive.stdout,encoding:undefined});const server=await createServer({root:source,configFile:false,server:{host:'127.0.0.1',port:4186,strictPort:true}});await server.listen()
 const context=await browser.newContext(),page=await context.newPage()
 try{await page.addInitScript(s=>localStorage.setItem('sb-127-auth-token',JSON.stringify(s)),f.owner.session);await page.goto('http://127.0.0.1:4186');await page.getByRole('navigation').getByRole('button',{name:'Captação e CRM',exact:true}).click();await expect(page.getByRole('button',{name:'Café Horizonte · fictício',exact:true})).toBeVisible();if(ref===candidate){await page.getByRole('button',{name:'Buscar registros',exact:true}).click();await page.getByLabel('Nome ou cidade').fill('horizonte');await expect(page.getByRole('dialog')).toContainText('Contrato fictício · Café Horizonte')}console.log('Frontend '+label+': aprovado.')}finally{await context.close();await server.close()}
}
try{
 cli(['db','reset','--local','--version','20261118030000','--no-seed','--yes']);f=await operationalFixture(env);await registryFixture(f)
 const digest=()=>sql(`select md5(jsonb_build_object('members',(select jsonb_agg(to_jsonb(x) order by user_id) from public.hub_members x where workspace_id='${f.workspace}'),'leads',(select jsonb_agg(to_jsonb(x) order by id) from public.hub_leads x where workspace_id='${f.workspace}'),'projects',(select jsonb_agg(to_jsonb(x) order by proposal_id) from public.hub_projects x where workspace_id='${f.workspace}'),'contracts',(select jsonb_agg(to_jsonb(x) order by id) from public.hub_contracts x where workspace_id='${f.workspace}'),'values',(select jsonb_agg(to_jsonb(x) order by id) from hub_private.contract_values x where workspace_id='${f.workspace}'),'activities',(select jsonb_agg(to_jsonb(x) order by id) from public.hub_activities x where workspace_id='${f.workspace}'))::text);`)
 const before=digest();await frontend(baseline,'anterior')
 const phase=join(root,'phase'),dir=join(phase,'supabase');mkdirSync(join(dir,'migrations'),{recursive:true});copySupabaseConfig(dir);for(const file of readdirSync('supabase/migrations').filter(f=>f.slice(0,14)<=version))copyFileSync(join('supabase/migrations',file),join(dir,'migrations',file))
 const output=cli(['db','push','--local','--skip-vault','--dry-run','--yes','--workdir',phase,'--output-format','stream-json'])
 const report=output.split(/\r?\n/).flatMap(l=>{try{const o=JSON.parse(l);return[o.type==='result'?o.data:o]}catch{return[]}}).find(o=>o.migrations)
 if(report?.migrations?.length!==1||!report.migrations[0].startsWith(version))throw Error('Dry-run não exclusivo')
 cli(['db','push','--local','--skip-vault','--yes','--workdir',phase]);if(digest()!==before)throw Error('Registros anteriores alterados')
 const rows=await checked(f.restricted.client.rpc('hub_search_records',{w:f.workspace,q:'horizonte',result_limit:20}));if(rows.length!==3||rows.some(r=>Object.keys(r).some(k=>!['kind','id','title','detail','lead_id'].includes(k))))throw Error('Projeção de busca inesperada')
 if((await f.restricted.client.from('hub_proposals').select('record')).error?.code!=='42501')throw Error('JSON financeiro liberado')
 if(sql("select public::text from storage.buckets where id='hub-private-documents'")!=='false')throw Error('Bucket não privado')
 await frontend(baseline,'recuperacao');await frontend(candidate,'candidato')
 writeFileSync('.validation/search-upgrade-result.json',JSON.stringify({candidate,baseline,version,exclusiveDryRun:true,preserved:true,previousFrontend:true,financialDenied:true,result:'passed'},null,2));console.log('Expansão da busca e recuperação aprovadas; dados e restrições preservados.')
}finally{await browser.close();cli(['db','reset','--local','--no-seed','--yes'])}
