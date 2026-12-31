import {apiUrl} from '../e2e/helpers/stack.mjs'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import {resolve,join} from 'node:path'
import {sql} from '../e2e/helpers/local-db.mjs'
import {operationalFixture,checked} from '../e2e/helpers/operational-fixture.mjs'
if(!process.argv.includes('--reset-local-fixtures'))throw Error('Exige banco descartável exclusivo e --reset-local-fixtures; nunca executar na prévia.')
const run=(bin,args,extra={})=>{const r=spawnSync(bin,args,{encoding:'utf8',shell:bin==='npx'&&process.platform==='win32',...extra});if(r.status)throw Error('Ensaio local falhou: '+bin);return r.stdout}
const cli=a=>run('npx',['--yes','supabase@3.0.0',...a]),v=Object.fromEntries(cli(['status','-o','env']).split(/\r?\n/).flatMap(l=>{const m=l.match(/^([A-Z_]+)="(.*)"$/);return m?[[m[1],m[2]]]:[]}));if(v.API_URL!==apiUrl)throw Error('Somente local')
const baseline='de3fe2e44356b96766cc04e54df89a58a0b8ac72',phase=resolve('.validation/opportunity-upgrade-'+crypto.randomUUID())
fs.mkdirSync(phase,{recursive:true});const archive=spawnSync('git',['archive',baseline,'supabase/config.toml','supabase/migrations'],{maxBuffer:10e6});if(archive.status)throw Error('Base #52 ausente');run('tar',['-xf','-','-C',phase],{input:archive.stdout,encoding:undefined})
let f
try{
 cli(['db','reset','--local','--no-seed','--yes','--workdir',phase]);f=await operationalFixture({VITE_SUPABASE_URL:v.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:v.PUBLISHABLE_KEY,HUB_TEST_ADMIN_KEY:v.SECRET_KEY||v.SERVICE_ROLE_KEY})
 const tables=['hub_members','hub_leads','hub_triages','hub_meetings','hub_proposals','hub_projects','hub_contracts','hub_activities','hub_interactions','hub_receivables','hub_receipts'],digest=()=>tables.map(t=>sql(`select md5(coalesce(jsonb_agg(to_jsonb(x)-'opportunity_id'-'starts_at'${t==='hub_receivables'?"-'contract_id'":''} order by to_jsonb(x)::text)::text,'')) from ${t} x where workspace_id='${f.workspace}'`)).join('|'),results=[]
 for(const filename of fs.readdirSync('supabase/migrations').filter(f=>/^202611290[123]0000_/.test(f)).sort()){
  const before=digest();fs.copyFileSync('supabase/migrations/'+filename,join(phase,'supabase/migrations',filename));const dry=cli(['db','push','--local','--skip-vault','--dry-run','--yes','--workdir',phase,'--output-format','stream-json']),pending=[...new Set(dry.match(/2026\d{10}(?=_)/g)??[])];if(pending.length!==1||pending[0]!==filename.slice(0,14))throw Error('Migração não exclusiva');cli(['db','push','--local','--skip-vault','--yes','--workdir',phase]);if(digest()!==before)throw Error('Registros, papéis, revisão ou pagamentos anteriores alterados');sql("notify pgrst,'reload schema'")
  const lead=await checked(f.owner.client.from('hub_leads').select('*').eq('id',f.prospect).single());if((await checked(f.owner.client.rpc('hub_save_lead',{w:f.workspace,l:f.prospect,expected_revision:lead.revision,body:{name:lead.name,notes:'Recuperação com frontend anterior fictício'}}))).status!=='saved')throw Error('Frontend anterior incompatível')
  if((await f.restricted.client.from('hub_proposals').select('record').eq('workspace_id',f.workspace)).error?.code!=='42501')throw Error('Revogação financeira perdida')
  if(filename.slice(0,14)>='20261129020000'){
   const gate=await f.owner.client.rpc('hub_journey_enabled',{w:f.workspace})
   // false is the required successful result here, not a refused write.
   if(gate.error||gate.data!==false)throw Error('Falha na leitura da ativação ou nova mesa ativada antes da homologação')
  }
  results.push({migration:filename,preserved:true,previousFrontend:true})
 }
 fs.writeFileSync('.validation/opportunity-upgrade-result.json',JSON.stringify({baseline,candidate:run('git',['rev-parse','HEAD']).trim(),results,passed:true}));console.log('Expansão da jornada preservou dados, revisões e permissões; recuperação anterior compatível com mesa desligada.')
}finally{if(f)await f.cleanup();cli(['db','reset','--local','--no-seed','--yes'])}
