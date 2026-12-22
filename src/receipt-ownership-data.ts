import {addTo,type Currency,type CurrencyTotals} from './domain.ts'
import {cents,type Receipt} from './shared-finance-metrics.ts'

type Origin = {proposal_id:string;kind:string;period:string}
export type ReceiptOwnership = Origin & {
 receipt_id:string;revision:number;company_amount:number;third_party_amount:number
 reference:string;actor_id:string;recorded_at:string
}

export const receiptIdentity = (row:Origin&({id:string}|{receipt_id:string})) =>
 JSON.stringify([row.proposal_id,row.kind,row.period,'receipt_id' in row?row.receipt_id:row.id])

export function ownershipTotals(receipts:readonly Receipt[],ownership:readonly ReceiptOwnership[],currency:(id:string)=>Currency){
 const byReceipt=new Map(ownership.map(row=>[receiptIdentity(row),row]))
 const totals:{company:CurrencyTotals;thirdParty:CurrencyTotals;unassigned:CurrencyTotals}={
  company:{},thirdParty:{},unassigned:{},
 }
 for(const receipt of receipts){
  if(receipt.reversed_at)continue
  const entry=byReceipt.get(receiptIdentity(receipt))
  const company=cents(entry?.company_amount??0)
  const thirdParty=cents(entry?.third_party_amount??0)
  const code=currency(receipt.proposal_id)
  totals.company=addTo(totals.company,code,company)
  totals.thirdParty=addTo(totals.thirdParty,code,thirdParty)
  totals.unassigned=addTo(totals.unassigned,code,cents(receipt.amount)-company-thirdParty)
 }
 return totals
}