// Onde está a pilha local de testes. Uma única fonte: nada em testes ou scripts fixa porta.
// Segunda pilha na mesma máquina: copie supabase/config.toml trocando project_id e portas
// (api = base+1, db = base+2, local_smtp = base+4, site_url com HUB_E2E_APP_PORT) e defina
// HUB_E2E_PROJECT_ID junto com HUB_E2E_PORT_BASE. Um sem o outro é recusado.
const {HUB_E2E_PROJECT_ID:id,HUB_E2E_PORT_BASE:portBase,HUB_E2E_APP_PORT:app}=process.env
if(Boolean(id)!==Boolean(portBase))throw Error('Defina HUB_E2E_PROJECT_ID e HUB_E2E_PORT_BASE juntos.')
const base=Number(portBase||54320),local=port=>'http://127.0.0.1:'+port
export const projectId=id||'decifaz-hub-e2e'
export const apiPort=base+1,mailPort=base+4,authPort=base+9,appPort=Number(app||4181)
export const apiUrl=local(apiPort),mailUrl=local(mailPort),authUrl=local(authPort),appUrl=local(appPort)
export const containerName=service=>'supabase_'+service+'_'+projectId
