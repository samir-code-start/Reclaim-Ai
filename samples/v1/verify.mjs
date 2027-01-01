// Run from the repository root with Node 24. No browser, credentials or npm install.
import { registerHooks } from 'node:module'
import { readFileSync as read, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
registerHooks({
  resolve(id, context, next) {
    if (id.startsWith('@/engine/')) return { shortCircuit:true, url:new URL('../../src/'+id.slice(2)+'.ts',import.meta.url).href }
    if (context.parentURL?.includes('/src/engine/') && id.startsWith('./') && !id.endsWith('.ts')) id+='.ts'
    return next(id,context)
  }
})
const {buildSampleSeed}=await import('../../src/lib/sample-seed.ts')
const {computeAllBuyerCases,parseInvoicesCsv}=await import('../../src/engine/index.ts')
const asOf='2026-12-22'
const {buyers,invoices,payments,profile}=buildSampleSeed(asOf)
const cases=computeAllBuyerCases(buyers,invoices,payments,profile,asOf)
const data=name=>JSON.parse(read('samples/v1/'+name+'.json','utf8'))
const images=data('invoices')
assert.deepEqual([buyers.length,invoices.length,payments.length,images.length],[8,12,2,12])
assert.deepEqual(new Set(cases.map(c=>c.stage)),new Set([0,1,2,3,4]))
assert.deepEqual(readdirSync('public/sample-invoices').sort(),images.map(a=>a.file).sort())
for (const i of invoices) {
  const a=images.find(x=>x.id===i.id)
  assert.deepEqual([a.number,a.buyer,a.principalPaise,a.invoiceDate,a.delivery,a.accepted,a.days,a.file,a.quotes],
    [i.invoiceNumber,buyers.find(b=>b.id===i.buyerId).name,i.principalPaise,i.invoiceDate,i.deliveryDate,i.acceptanceDate,i.agreedCreditDays,i.sourceFileName,Object.values(i.fieldQuotes)])
  assert.deepEqual(read('public/sample-invoices/'+a.file),read('samples/v1/invoices/'+a.file))
}
for (const p of payments) {
  const e=data('evidence').find(x=>x.id===p.reference)
  assert.deepEqual([e.amountPaise,e.date,e.invoice],[p.amountPaise,p.paidDate,invoices.find(i=>i.id===p.invoiceId).invoiceNumber])
}
for (const [name,ok,bad] of [['all',12,0],['six-buyers',10,0],['exceptions',1,3]]) {
  const {accepted,rejected}=parseInvoicesCsv(read('samples/v1/imports/'+name+'.csv','utf8'))
  assert.deepEqual([accepted.length,rejected.length],[ok,bad])
  for (const r of accepted) {
    const a=images.find(x=>x.number===r.invoiceNumber)
    assert.deepEqual([r.principalPaise,r.buyerName,r.hasWrittenAgreement,r.agreedCreditDays],[a.principalPaise,a.buyer,!!a.days,a.days])
  }
}
const crest=cases.find(c=>c.buyer.id==='demo-b03')
assert.equal(crest.outstandingPrincipalPaise,8260000)
const late=crest.invoices.filter(i=>i.clock.value.daysOverdue>0)
assert.deepEqual(late.map(x=>[x.invoice.invoiceNumber,x.interest.value.principalRemainingPaise]),[['RCL/26-27/006',6136000]])
for(const [dir,n] of [['invoices',12],['review',9],['evidence',7],['replies',11]]) {
  const rows=data(dir)
  assert.equal(rows.length,n)
  for(const row of rows) {
    const path='samples/v1/'+dir+'/'+(row.file??row.id+'.png')
    const png=read(path)
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(png.readUInt32BE(16),1280)
    if(row.invoice) assert.ok([...images,...data('review')].some(x=>x.number===row.invoice))
    if(row.text) assert.equal(read(path.replace('.png','.txt'),'utf8').trim(),row.text)
  }
}
console.log('Verified 39 images, 3 CSVs, 2 seeded payments, 8 buyers and all five stages at '+asOf)
console.log(cases.map(c=>c.buyer.id+' stage '+c.stage).join(', '))
