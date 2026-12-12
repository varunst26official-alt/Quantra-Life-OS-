import assert from 'node:assert/strict';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { loadLocalTxnModelFromJson, classifyTransactionSync } from '../src/services/localTxnClassifier.ts';
import { loadLocalNluModelFromJson, predictNluIntentSync } from '../src/copilot/nlu/LocalNluModel.ts';

const t0 = performance.now();
loadLocalTxnModelFromJson(JSON.parse(fs.readFileSync('public/models/quantra-txn-classifier.json', 'utf8')));
const txnLoadMs = performance.now() - t0;

const t1 = performance.now();
loadLocalNluModelFromJson(JSON.parse(fs.readFileSync('public/models/quantra-copilot-nlu.json', 'utf8')));
const nluLoadMs = performance.now() - t1;

const txnSamples = [
  'Paid to Swiggy | UPI:441928172',
  'UPI/DR/88192019/Apollo Pharmacy/SBI',
  'Self transfer to ICICI Bank 0781',
  'ACH D-Groww Mutual Fund-MF-77182910',
];
const nluSamples = [
  'show my net worth',
  'how many calories today',
  'add task pay electricity bill',
  'any expiring documents',
];

const t2 = performance.now();
for (let i = 0; i < 400; i++) {
  classifyTransactionSync(txnSamples[i % txnSamples.length]);
}
const txnAvgMs = (performance.now() - t2) / 400;

const t3 = performance.now();
for (let i = 0; i < 400; i++) {
  predictNluIntentSync(nluSamples[i % nluSamples.length]);
}
const nluAvgMs = (performance.now() - t3) / 400;

console.log(`Txn Classifier: coldLoad=${txnLoadMs.toFixed(2)}ms, warmAvg=${txnAvgMs.toFixed(3)}ms/txn`);
console.log(`Copilot NLU:    coldLoad=${nluLoadMs.toFixed(2)}ms, warmAvg=${nluAvgMs.toFixed(3)}ms/query`);
assert.ok(txnAvgMs < 5, `Txn inference too slow: ${txnAvgMs}ms`);
assert.ok(nluAvgMs < 5, `NLU inference too slow: ${nluAvgMs}ms`);
console.log('PASS: Mobile-budget JSON inference latency (<5ms/call) verified');
