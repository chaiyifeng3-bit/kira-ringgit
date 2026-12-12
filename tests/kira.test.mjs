import test from 'node:test';
import assert from 'node:assert/strict';
import {identify,priceAt,invoiceGap,valueOf,summarize,transfers,csv} from '../web/ledger.js';
import data from '../web/snapshot.json' with {type:'json'};
const rows=data.sample.map(x=>valueOf(x,data.market));
test('public keys and signatures',()=>{
 for(const row of rows){
  assert.equal(identify(row.to),'wallet');
  assert.equal(identify(row.sig),'signature');
 }
 assert.equal(identify('0'.repeat(32)),null);
});
test('no future or stale rate',()=>{
 assert.deepEqual(priceAt([[1,2],[4,3]],3),[1,2]);
 assert.equal(priceAt([[1,2]],0),null);
 assert.equal(priceAt([[1,2]],7200002),null);
});
test('receipt and invoice in sen',()=>{
 assert.equal(rows[0].then,24086);
 assert.equal(invoiceGap(rows[0].then,'250'),-914);
 assert.equal(invoiceGap(100,'1.001'),null);
});
test('export and totals',()=>{
 assert.equal(summarize(rows).then,363812);
 assert.equal(csv(rows).split('\r\n').length,11);
});
test('skip failed transactions and self transfers',()=>{
 const info={source:'a',destination:'a',lamports:100};
 const tx={blockTime:100,transaction:{signatures:['s'],message:{instructions:[{programId:'1'.repeat(32),parsed:{type:'transfer',info}}]}},meta:{err:null}};
 assert.deepEqual(transfers(tx),[]);
 info.destination='b';
 assert.equal(transfers(tx,'b').length,1);
 tx.meta.err={};
 assert.deepEqual(transfers(tx),[]);
});
