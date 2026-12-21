import test from 'node:test'
import assert from 'node:assert/strict'
import {ownershipTotals} from '../src/receipt-ownership-data.ts'

test('titularidade distingue terceiro e saldo em aberto em cada moeda e ignora estornos',()=>{
 const base={proposal_id:'br',kind:'Implantação',period:'0001-01-01',amount:100,received_on:'2026-12-12',reversed_at:null}
 const rows=[
  {...base,id:'third'},
  {...base,id:'unchecked'},
  {...base,id:'mixed',proposal_id:'ar'},
  {...base,id:'reversed',reversed_at:'2026-12-12T12:00:00Z'},
 ]
 const owned=[
  {...base,receipt_id:'third',company_amount:0,third_party_amount:100},
  {...base,receipt_id:'mixed',proposal_id:'ar',company_amount:30,third_party_amount:20},
  {...base,receipt_id:'reversed',company_amount:100,third_party_amount:0},
 ]
 assert.deepEqual(ownershipTotals(rows,owned,id=>id==='ar'?'ARS':'BRL'),{
  company:{BRL:0,ARS:3000},thirdParty:{BRL:10000,ARS:2000},unassigned:{BRL:10000,ARS:5000},
 })
})