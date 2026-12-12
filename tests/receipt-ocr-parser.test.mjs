import assert from 'node:assert/strict';
import { parseReceiptOcrText } from '../src/services/receiptOcrService.ts';

// 1. Valid Indian Hotel / Restaurant Bill
const hotelBill = `
  SARAVANA BHAVAN
  Anna Salai, Chennai
  GSTIN: 33AAACS1234F1Z5
  Date: 12/12/2026
  Mini Tiffin        140.00
  Masala Dosa        120.00
  Filter Coffee       50.00
  CGST 2.5%            7.75
  SGST 2.5%            7.75
  Grand Total: Rs. 325.50
  Thank You!
`;
const r1 = parseReceiptOcrText(hotelBill, 86);
assert.equal(r1.ok, true);
assert.equal(r1.transaction?.amount, 325.5);
assert.equal(r1.transaction?.merchant, 'SARAVANA BHAVAN');
assert.equal(r1.transaction?.date, '2026-12-12');
console.log('PASS: Hotel bill OCR parsed accurately');

// 2. Valid Indian Pharmacy Bill
const pharmaBill = `
  APOLLO PHARMACY
  Tax Invoice #44192
  Date: 10-12-2026
  Paracetamol 650mg   32.00
  Vitamin D3         180.00
  Net Payable: ₹212.00
`;
const r2 = parseReceiptOcrText(pharmaBill, 84);
assert.equal(r2.ok, true);
assert.equal(r2.transaction?.amount, 212);
assert.equal(r2.transaction?.merchant, 'APOLLO PHARMACY');
console.log('PASS: Pharmacy bill OCR parsed accurately');

// 3. Valid Petrol Bunk Receipt
const fuelBill = `
  INDIAN OIL PETROL PUMP
  IOCL Fuel Station
  Date: 08-12-2026
  Total Qty: 5.00 L
  Total Amount: Rs 515.00
`;
const r3 = parseReceiptOcrText(fuelBill, 82);
assert.equal(r3.ok, true);
assert.equal(r3.transaction?.amount, 515);
console.log('PASS: Petrol bunk bill OCR parsed accurately');

// 4. Unparsable / Blurry / Garbled / Non-Bill Rejection (MUST NOT fabricate Rs. 850.00!)
const garbled = `x7# @!! \n ... \n 99`;
const r4 = parseReceiptOcrText(garbled, 18);
assert.equal(r4.ok, false);
assert.equal(r4.transaction, undefined);
assert.ok(r4.errorMessage?.toLowerCase().includes('not parsable'));

const noAmountBill = `
  RANDOM SHOPPING BAG
  Welcome to our store
  Visit again soon
  GSTIN 33AABCU9603R1ZM
`;
const r5 = parseReceiptOcrText(noAmountBill, 75);
assert.equal(r5.ok, false);
assert.equal(r5.transaction, undefined);
assert.ok(r5.errorMessage?.toLowerCase().includes('not parsable'));
console.log('PASS: Unparsable/garbled/no-total receipts strictly rejected without fabricating data');
