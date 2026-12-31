import {apiUrl} from '../e2e/helpers/stack.mjs'
import {spawn,spawnSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import fs from 'node:fs'
import {createGateway} from './hml-gateway.mjs'
import {commercialFixture} from './commercial-preview-fixture.mjs'
import {registryFixture} from './registry-preview-fixture.mjs'
import {checked} from '../e2e/helpers/operational-fixture.mjs'
import {sql} from '../e2e/helpers/local-db.mjs'
const binary=process.argv[process.argv.indexOf('--tunnel')+1];if(!process.argv.includes('--tunnel')||!fs.existsSync(binary))throw Error('Informe --tunnel com cloudflared local.')
const run=(bin,args,extra={})=>{const r=spawnSync(bin,args,{encoding:'utf8',shell:bin==='npx'&&process.platform==='win32',...extra});if(r.status)throw Error('Etapa da prévia recusada; saída privada omitida');return r.stdout}
if(spawnSync('git',['check-ignore','-q','--','.validation/opportunity-preview-access.json']).status!==0)throw Error('Arquivo privado deve estar ignorado antes da gravação')
const values=Object.fromEntries(run('npx',['--yes','supabase@3.0.0','status','-o','env']).split(/\r?\n/).flatMap(l=>{const m=l.match(/^([A-Z_]+)="(.*)"$/);return m?[[m[1],m[2]]]:[]}));if(values.API_URL!==apiUrl)throw Error('Somente Supabase local')
fs.mkdirSync('.validation',{recursive:true});const tunnel=spawn(binary,['tunnel','--url','http://127.0.0.1:4205','--no-autoupdate'],{windowsHide:true,stdio:['ignore','pipe','pipe']})
const origin=await new Promise((resolve,reject)=>{let data='';const timer=setTimeout(()=>reject(Error('Túnel indisponível')),45000);const read=x=>{data+=x;const m=data.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(m){clearTimeout(timer);resolve(m[0])}};tunnel.stdout.on('data',read);tunnel.stderr.on('data',read)})
const sha=run('git',['rev-parse','HEAD']).trim(),password=randomBytes(24).toString('base64url'),expires=Date.now()+86400000,root=process.cwd()+'/.validation/opportunity-dist'
run('npx',['vite','build','--outDir',root],{env:{...process.env,VITE_HUB_MODE:'shared',VITE_SUPABASE_URL:origin+'/__supabase',VITE_SUPABASE_PUBLISHABLE_KEY:values.PUBLISHABLE_KEY}})
const fixture=await commercialFixture({VITE_SUPABASE_URL:values.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:values.PUBLISHABLE_KEY,HUB_TEST_ADMIN_KEY:values.SECRET_KEY||values.SERVICE_ROLE_KEY});await registryFixture(fixture)
for(const [u,name] of [[fixture.owner,'Marina Fictícia'],[fixture.second,'Caio Fictício'],[fixture.restricted,'Comercial Fictício']])await checked(fixture.admin.auth.admin.updateUserById(u.id,{user_metadata:{name}}))
sql(`insert into hub_private.journey_settings values('${fixture.workspace}',true)`)
for(const [title,company,stage,status] of [['Automação do atendimento · fictício',fixture.prospect,'qualification','active'],['Site institucional · fictício',fixture.lead,'prospecting','waiting'],['Nova campanha · fictícia',fixture.prospect,'contact','paused']])await checked(fixture.owner.client.rpc('hub_save_opportunity',{w:fixture.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:company,title,stage,status,owner_id:fixture.owner.id,action:{title:'Revisar necessidade fictícia',owner_id:fixture.owner.id,due:fixture.today}}}))
let op=(await checked(fixture.owner.client.rpc('hub_save_opportunity',{w:fixture.workspace,o:null,expected_revision:null,operation_id:randomUUID(),body:{company_id:fixture.prospect,title:'Proposta aprovada para formalizar · fictícia',owner_id:fixture.owner.id}}))).current.opportunity
const id=randomUUID(),base={id,series_id:id,version:1,record:{title:'Organização do atendimento · fictícia',scope:'Mapeamento, configuração e treinamento fictícios',setup:1500,monthly:120,terms:'Condição reservada inteiramente fictícia',services:['Automações'],validity:fixture.today}}
for(const body of [base,{...base,record:null,decision:'Enviada',occurred:fixture.today,evidence:'Envio fictício registrado',channel:'Reunião'},{...base,record:null,decision:'Aceita',occurred:fixture.today,evidence:'Aceite administrativo fictício'}])op=(await checked(fixture.owner.client.rpc('hub_opportunity_command',{w:fixture.workspace,o:op.id,expected_revision:op.revision,operation_id:randomUUID(),command:'proposal',body}))).current.opportunity
const server=createGateway({origin,password,sha,expires,root,fixture,publicKey:values.PUBLISHABLE_KEY});await new Promise(r=>server.listen(4205,'127.0.0.1',r))
run('powershell.exe',['-NoProfile','-File','scripts/protect-opportunity-preview.ps1'])
fs.writeFileSync('.validation/opportunity-preview-access.json',JSON.stringify({origin,password,sha,expires:new Date(expires).toISOString(),instructions:'Senha de revisão → Administração ou Comercial fictício → Triagem comercial. Não usar dados reais.'},null,2))
run('gh',['variable','set','HUB_OPPORTUNITY_PREVIEW_URL','--body',origin]);run('gh',['secret','set','HUB_OPPORTUNITY_REVIEW_PASSWORD'],{input:password})
fs.writeFileSync('.validation/opportunity-preview-public.json',JSON.stringify({origin,sha,expires:new Date(expires).toISOString(),isolated:true}));console.log(JSON.stringify({origin,sha,expires:new Date(expires).toISOString(),isolated:true,accessFile:'.validation/opportunity-preview-access.json'}))
setTimeout(()=>{tunnel.kill();server.close()},86400000).unref()
