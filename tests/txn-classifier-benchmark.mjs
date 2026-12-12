import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyTransactionSync,
  isLocalTxnModelLoaded,
  loadLocalTxnModelFromJson,
} from '../src/services/localTxnClassifier.ts';

// 1. Test fast fallback before model asset is loaded
const fallbackRes = classifyTransactionSync('Paid to Swiggy Instamart Cafe');
assert.equal(fallbackRes.usedModel, false);
assert.equal(fallbackRes.category, 'FOOD_DINING');
console.log('PASS: Fallback classifier works before model load');

// 2. Load the trained local model from public/models/quantra-txn-classifier.json
const modelPath = path.resolve('public/models/quantra-txn-classifier.json');
assert.ok(fs.existsSync(modelPath), `Model file not found at ${modelPath}`);
const modelSizeKb = fs.statSync(modelPath).size / 1024;
const modelJson = JSON.parse(fs.readFileSync(modelPath, 'utf8'));
loadLocalTxnModelFromJson(modelJson);
assert.equal(isLocalTxnModelLoaded(), true);

const gateAcc = modelJson.metrics?.lockedUnseenAccuracy ?? modelJson.metrics?.valAccuracy ?? 0;
console.log(
  `Loaded local txn model v${modelJson.version} (${modelSizeKb.toFixed(1)} KB) | ` +
    `Train=${modelJson.metrics?.trainSize}, Val=${modelJson.metrics?.valSize} (${modelJson.metrics?.valAccuracy}%), ` +
    `LockedTest=${modelJson.metrics?.lockedTestAccuracy ?? 'N/A'}%, LockedUnseen=${gateAcc}%`
);
assert.ok(
  gateAcc >= 90,
  `Locked unseen accuracy ${gateAcc}% < 90%`
);

// 3. Real-world Indian UPI, Bank Statement, GPay, PhonePe, Paytm, and SMS test suite
const CASES = [
  // Food & Dining
  { text: 'Sent Rs.485.00 from HDFC Bank A/c **1234 to SWIGGY on 29-OCT-24 via UPI', category: 'FOOD_DINING' },
  { text: 'UPI-ZOMATO-zomato@paytm-ICICI-429182390-UPI', category: 'FOOD_DINING' },
  { text: 'Paid to Ambur Star Briyani | Paid by ICICI Bank XX03 | UPI:412093812', category: 'FOOD_DINING' },
  { text: 'Paid to Annachi Tiffin Centre | UPI:882716251', category: 'FOOD_DINING' },
  { text: 'POS 4412 SARAVANA BHAVAN CHENNAI IN', category: 'FOOD_DINING' },
  { text: 'Paid via PhonePe to Sri Krishna Sweets (srikrishna@ybl)', category: 'FOOD_DINING' },
  { text: 'UPI/DR/551920192/Buhari Hotel/SBI/buhari@oksbi', category: 'FOOD_DINING' },
  { text: 'Paid to Murugan Idli Shop', category: 'FOOD_DINING' },

  // Healthcare & Insurance
  { text: 'Paid Rs 720.00 to APOLLO PHARMACY using Paytm UPI', category: 'HEALTHCARE_INSURANCE' },
  { text: 'UPI/DR/891029381/Kauvery Hospital/ICICI/kauvery@okicici', category: 'HEALTHCARE_INSURANCE' },
  { text: 'Paid to Sri Balaji Medicals | Paid by Union Bank of India 6504', category: 'HEALTHCARE_INSURANCE' },
  { text: 'NEFT Dr-HDFC0000112-Tata 1mg Pharmacy', category: 'HEALTHCARE_INSURANCE' },
  { text: 'ACH D-HDFC Life Insurance-99281726', category: 'HEALTHCARE_INSURANCE' },
  { text: 'UPI-Star Health Insurance-starhealth@okaxis-AXIS-88127162-UPI', category: 'HEALTHCARE_INSURANCE' },

  // Utilities & Bills
  { text: 'UPI/DR/771829102/TANGEDCO/SBI/tangedco@oksbi', category: 'UTILITIES_BILLS' },
  { text: 'Kotak Bank: Rs 1179 debited towards AIRTEL BROADBAND BILLPAY via Autopay', category: 'UTILITIES_BILLS' },
  { text: 'Paid to Jio Prepaid Recharge | Paid by HDFC Bank 4421', category: 'UTILITIES_BILLS' },
  { text: 'IMPS-7108629142-ARJUN-ICICI-BESCOM', category: 'UTILITIES_BILLS' },
  { text: 'Paid to Indane Gas Booking | UPI:991827361', category: 'UTILITIES_BILLS' },
  { text: 'BBPS BillPay ACT Fibernet CHENNAI', category: 'UTILITIES_BILLS' },

  // Shopping & Lifestyle
  { text: 'IMPS-2507895169-ANJALI REDDY-YES BANK-Zepto', category: 'SHOPPING_LIFESTYLE' },
  { text: 'UPI-Blinkit-blinkit@okicici-HDFC-441928172-UPI', category: 'SHOPPING_LIFESTYLE' },
  { text: 'Paid to Amazon India | Paid by ICICI Bank XX03', category: 'SHOPPING_LIFESTYLE' },
  { text: 'Alert: Rs 3499 spent on SBI Credit Card at FLIPKART', category: 'SHOPPING_LIFESTYLE' },
  { text: 'POS 8812 POTHYS SILKS CHENNAI IN', category: 'SHOPPING_LIFESTYLE' },
  { text: 'Paid to Sri Murugan Provision Store | UPI:554433221', category: 'SHOPPING_LIFESTYLE' },
  { text: 'Paid via Paytm to Saravana Stores Ref 771829102', category: 'SHOPPING_LIFESTYLE' },
  { text: 'DMart Ready GROCERIES BANGALORE IN', category: 'SHOPPING_LIFESTYLE' },

  // Travel & Commute
  { text: 'UPI-RedBus-redbus@ybl-AXIS-551827162-UPI', category: 'TRAVEL_COMMUTE' },
  { text: 'POS HPCL Petrol Bunk HYDERABAD IN', category: 'TRAVEL_COMMUTE' },
  { text: 'Paid to IOCL Fuel Station | Paid by ICICI Bank XX03', category: 'TRAVEL_COMMUTE' },
  { text: 'Paid to Auto Rickshaw | UPI:112233445', category: 'TRAVEL_COMMUTE' },
  { text: 'Dear Customer A/c XX892 debited towards VPA uber.pay@axisbank', category: 'TRAVEL_COMMUTE' },
  { text: 'NHAI FASTag Toll Recharge HDFC', category: 'TRAVEL_COMMUTE' },
  { text: 'IRCTC Rail Connect Ticket Booking', category: 'TRAVEL_COMMUTE' },
  { text: 'Chennai Metro CMRL Ticket UPI', category: 'TRAVEL_COMMUTE' },

  // Entertainment & Subscriptions
  { text: 'UPI-BookMyShow-bms@okaxis-ICICI-771829182-UPI', category: 'ENTERTAINMENT_SUBS' },
  { text: 'Paid to Mayajaal Multiplex | Paid by Union Bank of India 6504', category: 'ENTERTAINMENT_SUBS' },
  { text: 'IMPS-0028575123-PRIYA-SBI-PVR Cinemas', category: 'ENTERTAINMENT_SUBS' },
  { text: 'Netflix India Recurring Subscription', category: 'ENTERTAINMENT_SUBS' },
  { text: 'Spotify India Autopay UPI', category: 'ENTERTAINMENT_SUBS' },

  // EMI & Loans
  { text: 'ACH D-Bajaj Finserv EMI-881726152', category: 'EMI_LOANS' },
  { text: 'ECS EMI 298566 HDFC Bank Home Loan EMI', category: 'EMI_LOANS' },
  { text: 'Paid to Muthoot Finance Gold Loan | UPI:998811223', category: 'EMI_LOANS' },
  { text: 'CRED Credit Card Bill Payment', category: 'EMI_LOANS' },

  // Housing & Rent
  { text: 'IMPS-3190800785-VIKAS-YES BANK-Housing.com Rent', category: 'HOUSING_RENT' },
  { text: 'Paid to NoBroker Rent | UPI:667788990', category: 'HOUSING_RENT' },
  { text: 'NEFT Dr-ICICI000011-Society Maintenance Charges', category: 'HOUSING_RENT' },

  // Education
  { text: 'UPI-Vedantu-vedantu@ybl-SBI-506113222-UPI', category: 'EDUCATION' },
  { text: 'Paid to SRM University Fee | NetBanking', category: 'EDUCATION' },
  { text: 'Coursera Online Course Subscription', category: 'EDUCATION' },

  // Self Transfers
  { text: 'Self transfer to ICICI Bank 0781', category: 'OTHER_EXPENSE', isSelfTransfer: true },
  { text: 'Self transfer to Union Bank 6504', category: 'OTHER_EXPENSE', isSelfTransfer: true },
  { text: 'IMPS-SELF-991827361-OWN ACCOUNT-HDFC', category: 'OTHER_EXPENSE', isSelfTransfer: true },
  { text: 'moved funds between my own accounts', category: 'OTHER_EXPENSE', isSelfTransfer: true },

  // Investments
  { text: 'Your A/c XX9901 debited towards ZERODHA BROKING LTD via NetBanking', category: 'OTHER_EXPENSE', isInvestment: true },
  { text: 'ACH D-Groww Mutual Fund-MF-77182910', category: 'OTHER_EXPENSE', isInvestment: true },
  { text: 'UPI-Upstox Securities-upstox@okicici-HDFC-88192019-SIP', category: 'OTHER_EXPENSE', isInvestment: true },
  { text: 'transferred savings to PPF Deposit', category: 'OTHER_EXPENSE', isInvestment: true },

  // Salary & Income
  { text: 'SALARY CREDIT Infosys Limited NEFT', category: 'OTHER_EXPENSE', isIncome: true },
  { text: 'NEFT CR-HDFC00012-TCS Salary Credit-991827361', category: 'OTHER_EXPENSE', isIncome: true },
  { text: 'Dividend Credit DELHI IN', category: 'OTHER_EXPENSE', isIncome: true },

  // Other Expense
  { text: 'POS SBI ATM Withdrawal DELHI', category: 'OTHER_EXPENSE' },
  { text: 'SMS Alert Charges Ref#72943849', category: 'OTHER_EXPENSE' },
];

let passed = 0;
const failures = [];

for (const c of CASES) {
  const res = classifyTransactionSync(c.text);
  assert.equal(res.usedModel, true, `Expected ML model to be used for "${c.text}"`);

  const catOk = res.category === c.category;
  const selfOk = c.isSelfTransfer === undefined || res.isSelfTransfer === c.isSelfTransfer;
  const invOk = c.isInvestment === undefined || res.isInvestment === c.isInvestment;
  const incOk = c.isIncome === undefined || res.isIncome === c.isIncome;

  if (catOk && selfOk && invOk && incOk) {
    passed++;
  } else {
    failures.push({
      text: c.text,
      expected: { category: c.category, isSelfTransfer: c.isSelfTransfer, isInvestment: c.isInvestment, isIncome: c.isIncome },
      actual: res,
    });
  }
}

const accuracy = (passed / CASES.length) * 100;
console.log(`Real-World Indian UPI/Bank Benchmark: ${passed}/${CASES.length} (${accuracy.toFixed(2)}%)`);
if (failures.length > 0) {
  console.log('Failures:', JSON.stringify(failures, null, 2));
}

assert.ok(accuracy >= 90, `Benchmark accuracy ${accuracy.toFixed(2)}% is below 90%`);
console.log('PASS: On-device Indian transaction classifier meets >= 90% accuracy gate!');
