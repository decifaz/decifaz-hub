import test from 'node:test'
import assert from 'node:assert/strict'
import {clientTerms,validCnpj,validCuit,visibleFields} from '../src/client-profile.ts'

test('CNPJ numérico e alfanumérico de 2026, com e sem máscara',()=>{
 for(const v of ['11.222.333/0001-81','11222333000181','12.ABC.345/01DE-35','12abc34501de35'])assert.equal(validCnpj(v),true,v)
 for(const v of ['11.222.333/0001-82','00000000000000','12ABC34501DEAB','1122233300018','12.ABC.345/01DE-36'])assert.equal(validCnpj(v),false,v)
})

test('Terminologia segue o perfil; registro sem perfil mantém os rótulos atuais',()=>{
 assert.equal(clientTerms('').name,'Nome da empresa')
 assert.equal(clientTerms(undefined).contact,'Responsável pelo estabelecimento')
 assert.equal(clientTerms('professional').site,'Local próprio de atendimento')
 assert.equal(clientTerms('robot').name,'Nome da empresa')
})

test('Campos condicionais aparecem só quando se aplicam',()=>{
 const empty=visibleFields({})
 assert.deepEqual([empty.cnpj,empty.registry,empty.criteria,empty.evidence,empty.nextDetails,empty.freeNext],[false,false,false,'',false,false])
 assert.equal(visibleFields({legal_form:'pj'}).cnpj,true)
 assert.equal(visibleFields({client_kind:'professional'}).registry,true)
 assert.equal(visibleFields({contact_same:'true'}).contactInfo,false)
 assert.equal(visibleFields({site_type:'none'}).serviceArea,true)
 assert.deepEqual([visibleFields({verification_code:'pending'}).criteria,visibleFields({verification_code:'pending'}).evidence],[false,'Motivo da pendência'])
 assert.equal(visibleFields({verification_code:'checked'}).evidence,'Evidências da conferência')
 const action=visibleFields({next_action_id:'other',next:'Outros — especificar'})
 assert.deepEqual([action.nextDetails,action.otherAction,action.noDueReason,action.freeNext],[true,true,true,false])
 assert.equal(visibleFields({next:'Ligar na segunda',due:'2026-12-10'}).freeNext,true)
 assert.equal(visibleFields({next_action_id:'meeting',due:'2026-12-10'}).noDueReason,false)
})

test('CUIT aceita o formato argentino sem inferir formalização',()=>{
 assert.equal(validCuit('99-00000000-1'),true)
 assert.equal(validCuit('99000000001'),true)
 assert.equal(validCuit('99-A0000000-1'),false)
 assert.equal(validCuit('9900000001'),false)
 assert.equal(visibleFields({country:'AR',legal_form:'pf'}).cuit,true)
 assert.equal(visibleFields({country:'AR',legal_form:'pj'}).cnpj,false)
 assert.equal(visibleFields({country:'AR',legal_form:'pj'}).legalName,true)
 assert.equal(visibleFields({country:'BR'}).cuit,false)
})