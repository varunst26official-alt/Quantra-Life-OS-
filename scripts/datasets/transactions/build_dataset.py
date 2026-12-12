"""
Download open-source Indian transaction datasets from HuggingFace into
scripts/datasets/transactions/ and combine them with a comprehensive
Indian UPI / Bank / SMS / GPay narration corpus.
"""

import csv
import os
import random
from collections import Counter
from pathlib import Path
from datasets import load_dataset

OUT_DIR = Path(__file__).resolve().parent
random.seed(42)

HF_TO_QUANTRA = {
    "Eating Out": "FOOD_DINING",
    "Groceries": "SHOPPING_LIFESTYLE",
    "Shopping & Clothing": "SHOPPING_LIFESTYLE",
    "Personal Care": "SHOPPING_LIFESTYLE",
    "Utilities": "UTILITIES_BILLS",
    "Transportation & Gas": "TRAVEL_COMMUTE",
    "Travel": "TRAVEL_COMMUTE",
    "Hospital & Medical": "HEALTHCARE_INSURANCE",
    "Medicine & Pharmacy": "HEALTHCARE_INSURANCE",
    "Insurance": "HEALTHCARE_INSURANCE",
    "Entertainment & Subscriptions": "ENTERTAINMENT_SUBS",
    "Education": "EDUCATION",
    "Kids Activities": "EDUCATION",
    "Rent & Mortgage": "HOUSING_RENT",
    "Loan Payment": "EMI_LOANS",
    "Internal Transfer": "SELF_TRANSFER",
    "Investments & Savings Transfer": "INVESTMENT",
    "Salary": "INCOME_SALARY",
    "Income & Deposits": "INCOME_SALARY",
    "ATM & Cash": "OTHER_EXPENSE",
    "Fees & Interest": "OTHER_EXPENSE",
}

MERCHANT_BANK = {
    "FOOD_DINING": [
        "Swiggy", "Zomato", "Swiggy Instamart Cafe", "McDonald's", "KFC India",
        "Domino's Pizza", "Pizza Hut", "Starbucks India", "Chai Point", "Cafe Coffee Day",
        "Saravana Bhavan", "A2B Adyar Ananda Bhavan", "Murugan Idli Shop", "Sangeetha Veg Restaurant",
        "Anjappar Chettinad", "Dindigul Thalappakatti", "Ambur Star Briyani", "SS Hyderabad Briyani",
        "Buhari Hotel", "Madras Coffee House", "Sri Krishna Sweets", "Grand Sweets and Snacks",
        "Hot Breads Bakery", "FB Cakes", "Ibaco Ice Cream", "Barbeque Nation", "Haldiram's",
        "Bikanervala", "Subway", "Burger King", "Taco Bell", "EatClub", "Box8", "Faasos",
        "Behrouz Biryani", "Udupi Upahar", "Sri Annapoorna", "Rameshwaram Cafe", "MTR",
        "Tiffin Centre", "Annachi Tiffin", "Amma Unavagam", "Namma Veedu Vasanta Bhavan",
        "Shawarma King", "Albaik Chicken", "Hotel Aryaas", "Hotel Junior Kuppanna",
        "Kovai Pazhamudir Juice", "Lassi Shop", "Tea Kadai", "Bakery and Sweets",
        "FreshMenu", "Magicpin Food", "Dosa Plaza", "Idli Express", "Kebab Corner",
    ],
    "SHOPPING_LIFESTYLE": [
        "Amazon India", "Amazon Pay", "Flipkart", "Myntra", "Ajio", "Nykaa", "Nykaa Fashion",
        "Zepto", "Blinkit", "Swiggy Instamart", "BigBasket", "JioMart", "DMart", "DMart Ready",
        "Reliance Smart", "Reliance Trends", "Reliance Digital", "Croma", "Vijay Sales",
        "Zudio", "Westside", "Pantaloons", "Max Fashion", "Lifestyle Stores", "Shoppers Stop",
        "Zara", "H&M", "Uniqlo", "Decathlon", "IKEA India", "Pepperfry", "Urban Ladder",
        "Pothys Silks", "Nalli Silks", "RMKV Silks", "Saravana Stores", "The Chennai Silks",
        "Kalyan Jewellers", "Tanishq", "Malabar Gold", "Bata India", "Metro Shoes", "Lenskart",
        "Sri Murugan Provision Store", "Lakshmi Super Market", "Nilgiris Supermarket",
        "More Supermarket", "Spencer's Retail", "Grace Supermarket", "Kannan Departmental Store",
        "KPN Fresh", "Country Delight", "Milkbasket", "Urban Company", "FirstCry", "Hamleys",
        "Annachi Provision Store", "Siva Fancy and Gifts", "Balaji Hardwares and Electricals",
    ],
    "TRAVEL_COMMUTE": [
        "Uber India", "Ola Cabs", "Rapido Bike Taxi", "Namma Yatri", "RedBus", "AbhiBus",
        "IRCTC", "IRCTC Rail Connect", "Indian Railways", "Chennai Metro CMRL", "Namma Metro",
        "Delhi Metro DMRC", "Mumbai Metro", "IndiGo Airlines", "Air India", "Akasa Air",
        "SpiceJet", "Vistara", "MakeMyTrip", "Goibibo", "Cleartrip", "Ixigo", "Yatra",
        "IOCL Petrol Pump", "IndianOil Fuel Station", "BPCL Petrol Bunk", "Bharat Petroleum",
        "HPCL Fuel Station", "Hindustan Petroleum", "Shell Petrol Pump", "Nayara Energy",
        "Jio-bp Fuel", "NHAI FASTag", "Paytm FASTag", "ICICI FASTag", "HDFC FASTag",
        "Park+ Parking", "TNSTC Bus", "SETC Bus", "KSRTC", "APSRTC", "BMTC", "MTC Chennai",
        "Auto Rickshaw", "Sri Sai Travels", "KPN Travels", "Parveen Travels", "SRS Travels",
        "Zoomcar", "Revv Cars", "Vogo", "Yulu Bikes", "Honda Service Center", "Maruti Service",
    ],
    "UTILITIES_BILLS": [
        "TANGEDCO", "TNEB Online", "BESCOM", "MSEDCL Mahavitaran", "Tata Power", "Adani Electricity",
        "BSES Rajdhani", "CESC Kolkata", "UHBVN Electricity", "PSPCL", "KSEB", "TSSPDCL",
        "Airtel", "Airtel Postpaid", "Airtel Broadband", "Airtel Xstream", "Jio", "JioFiber",
        "Jio Prepaid Recharge", "Vi Vodafone Idea", "BSNL", "ACT Fibernet", "Hathway Broadband",
        "Tata Play", "Airtel DTH", "DishTV", "Sun Direct", "Indane Gas", "HP Gas", "Bharat Gas",
        "Mahanagar Gas", "Indraprastha Gas", "Adani Total Gas", "Chennai Metro Water",
        "BWSSB Water Bill", "BMC Water", "BBPS BillPay", "Electricity EB Bill", "WiFi Recharge",
    ],
    "HEALTHCARE_INSURANCE": [
        "Apollo Hospitals", "Apollo Pharmacy", "Apollo Diagnostics", "Kauvery Hospital",
        "MIOT International", "Fortis Hospital", "Max Healthcare", "Manipal Hospital",
        "Narayana Health", "Medanta", "AIIMS", "CMC Vellore", "Sankara Nethralaya",
        "Aravind Eye Hospital", "MedPlus Pharmacy", "PharmEasy", "Tata 1mg", "Netmeds",
        "Practo Consultation", "Dr Lal PathLabs", "Thyrocare", "Metropolis Labs",
        "Aarthi Scans and Labs", "Vijaya Diagnostic", "Clove Dental", "Sabka Dentist",
        "Sri Balaji Medicals", "Selvam Medicals", "LIC India", "HDFC Life Insurance",
        "ICICI Prudential Life", "SBI Life Insurance", "Star Health Insurance",
        "HDFC ERGO Health", "ICICI Lombard", "Niva Bupa Health", "AckO Insurance",
        "Digit Insurance", "Policybazaar", "Care Health Insurance",
    ],
    "ENTERTAINMENT_SUBS": [
        "BookMyShow", "PVR Cinemas", "INOX Movies", "Mayajaal Multiplex", "Sathyam Cinemas",
        "SPI Cinemas", "AGS Cinemas", "Rohini Silver Screens", "Vettri Theatres",
        "Netflix India", "Spotify India", "Amazon Prime Video", "Disney+ Hotstar", "JioCinema",
        "SonyLIV", "ZEE5", "Sun NXT", "Aha Video", "YouTube Premium", "Apple Music",
        "JioSaavn Pro", "Gaana Plus", "Audible India", "PlayStation Store", "Steam Games",
        "Google Play Games", "Wonderla", "VGP Universal Kingdom", "Imagicaa", "Timezone Gaming",
    ],
    "HOUSING_RENT": [
        "NoBroker Rent", "Housing.com Rent", "CRED RentPay", "RedGirraffe Rent",
        "MyGate Maintenance", "NoBrokerHood", "Adda Apartment Maintenance", "House Rent",
        "Monthly Flat Rent", "PG Hostel Rent", "Zolo Stays", "Stanza Living",
        "Nestaway Rent", "Colive Rent", "Society Maintenance Charges", "Landlord Rent Transfer",
        "Security Deposit Flat", "Brokerage Rent", "Water Tanker Society",
    ],
    "EMI_LOANS": [
        "Bajaj Finserv EMI", "HDFC Bank Home Loan EMI", "ICICI Bank Auto Loan EMI",
        "SBI Loan Repayment", "Axis Bank Personal Loan EMI", "Kotak Mahindra Loan EMI",
        "IDFC First Bank EMI", "Tata Capital EMI", "L&T Finance EMI", "Aditya Birla Finance",
        "Muthoot Finance Gold Loan", "Manappuram Finance", "IIFL Finance", "Home Credit",
        "KreditBee Repayment", "Navi Loan EMI", "LazyPay Bill", "Simpl Pay Later",
        "Amazon Pay Later EMI", "Flipkart Pay Later", "Slice Credit Repayment",
        "CRED Credit Card Bill", "HDFC Credit Card Payment", "SBI Card Payment",
        "ICICI Credit Card Bill", "Axis Credit Card Bill", "Cars24 Finance", "Shriram Finance",
        "Sundaram Finance", "Cholamandalam Finance", "Margadarsi Chits",
    ],
    "EDUCATION": [
        "Byju's", "Unacademy", "Vedantu", "PhysicsWallah", "UpGrad", "Simplilearn",
        "Coursera", "Udemy", "edX", "Scaler Academy", "Newton School", "Great Learning",
        "Allen Career Institute", "FIITJEE", "Aakash Institute", "Kumon Learning",
        "EuroKids", "Kindergarten School Fee", "DPS School Fee", "Kendriya Vidyalaya Fee",
        "SRM University Fee", "VIT Vellore Fee", "Anna University Exam Fee",
        "IIT Madras", "IGNOU Fee", "College Tuition Fee", "Semester Exam Fee",
        "Higginbothams Books", "Sapna Book House", "Crossword Bookstore", "Stationery Mart",
    ],
    "SELF_TRANSFER": [
        "Self transfer to ICICI Bank 0781", "Self transfer to HDFC Bank 4421",
        "Self transfer to SBI Savings 8890", "Self transfer to Union Bank 6504",
        "Self transfer to Kotak 1120", "Self transfer to Axis Bank 3319",
        "Own Account Transfer", "Transfer to Self", "Internal Fund Transfer",
        "Moved funds between own accounts", "Savings Account Sweep Transfer",
        "UPI Self Transfer", "IMPS Self Transfer", "NEFT Own Account",
    ],
    "INVESTMENT": [
        "Zerodha Broking", "Zerodha Coin", "Groww Mutual Fund", "Groww Stocks",
        "Upstox Securities", "Angel One", "ICICI Direct", "HDFC Securities",
        "Kotak Securities", "Motilal Oswal", "Sharekhan", "5paisa", "DhanHQ",
        "Paytm Money", "Kuvera", "ET Money", "INDmoney", "Smallcase",
        "PPF Deposit", "NPS Tier 1 Contribution", "Sovereign Gold Bond",
        "SBI Mutual Fund SIP", "HDFC Mutual Fund SIP", "Parag Parikh Mutual Fund",
        "Nippon India Mutual Fund", "Axis Mutual Fund", "ICCL Clearing Corp",
        "BSE Star MF", "CAMS Mutual Fund", "KFintech SIP", "Fixed Deposit Creation",
    ],
    "INCOME_SALARY": [
        "SALARY CREDIT", "Monthly Payroll Credit", "TCS Salary Credit",
        "Infosys Salary NEFT", "Wipro Payroll", "HCL Tech Salary", "Accenture Salary",
        "Cognizant Payroll", "Zoho Corp Salary", "Freshworks Salary", "Amazon Dev Salary",
        "Google India Payroll", "Flipkart Internet Salary", "Stipend Credit",
        "Freelance Consulting Payout", "Upwork Payout", "Razorpay Settlement",
        "Dividend Credit", "Quarterly Interest Credit", "Savings Bank Interest",
        "ITR Income Tax Refund", "Cashback Credit", "Merchant Refund",
        "Reimbursement Credit", "Expense Claim Settlement",
    ],
    "OTHER_EXPENSE": [
        "ATM Cash Withdrawal", "SBI ATM Withdrawal", "HDFC ATM Cash", "ICICI ATM Withdrawal",
        "Axis ATM Cash", "SMS Alert Charges", "Debit Card Annual Fee", "Minimum Balance Penalty",
        "Cheque Return Charges", "Bank Service Charge", "GST on Bank Charges",
        "Donation Tirupati TTD", "Temple Hundi Donation", "Charity Contribution",
        "Passport Seva Kendra Fee", "RTO Challan Fine", "Traffic E-Challan",
        "Stamp Duty Registration", "Notary Legal Fee", "Courier BlueDart", "DTDC Courier",
        "India Post Speed Post", "Laundry Dry Cleaning", "Tailoring Alterations",
    ],
}

VPA_HANDLES = ["@okaxis", "@okicici", "@oksbi", "@okhdfcbank", "@ybl", "@ibl", "@axl", "@paytm", "@upi"]
BANKS = ["HDFC", "SBI", "ICICI", "AXIS", "KOTAK", "YES BANK", "UNION BANK", "INDUSIND", "BOB", "PNB"]


def make_upi_id(merchant: str) -> str:
    slug = "".join(ch.lower() for ch in merchant if ch.isalnum())[:14]
    return f"{slug}{random.choice(VPA_HANDLES)}"


def generate_narration(merchant: str, category: str) -> str:
    bank = random.choice(BANKS)
    ref = random.randint(100000000, 999999999)
    acct = random.randint(1000, 9999)
    vpa = make_upi_id(merchant)

    if category == "SELF_TRANSFER":
        templates = [
            f"Self transfer to {bank} Bank {acct}",
            f"UPI/SELF/{ref}/{merchant}",
            f"IMPS-SELF-{ref}-OWN ACCOUNT-{bank}",
            f"NEFT OWN A/C TRANSFER {bank} XX{acct}",
            f"Paid to Self ({bank} {acct}) | UPI:{ref}",
            f"Transfer between own accounts {bank} to {random.choice(BANKS)}",
        ]
        return random.choice(templates)

    if category == "INCOME_SALARY":
        templates = [
            f"NEFT CR-{bank}00012-{merchant}-{ref}",
            f"ACH CR {merchant} {ref}",
            f"Received from {merchant} | UPI:{ref}",
            f"IMPS CR/{ref}/{merchant}/PAYOUT",
            f"SALARY CREDIT - {merchant}",
            f"BY TRANSFER-NEFT*{bank}*{merchant}",
        ]
        return random.choice(templates)

    if category == "INVESTMENT":
        templates = [
            f"UPI-{merchant}-{vpa}-{bank}-{ref}-SIP",
            f"ACH D-{merchant}-MF-{ref}",
            f"Paid to {merchant} | Paid by {bank} Bank {acct} | UPI:{ref}",
            f"NETBANKING {merchant} INVEST REF {ref}",
            f"TO TRANSFER-UPI/DR/{ref}/{merchant}/{bank}",
            f"BSEMF/{merchant}/{ref}",
        ]
        return random.choice(templates)

    templates = [
        f"UPI-{merchant}-{vpa}-{bank}-{ref}-UPI",
        f"UPI/DR/{ref}/{merchant}/{bank}/{vpa}",
        f"Paid to {merchant} | Paid by {bank} Bank {acct} | UPI:{ref}",
        f"Paid to {merchant}",
        f"TO TRANSFER-UPI/DR/{ref}/{merchant}/{vpa}",
        f"POS {acct} {merchant} CHENNAI IN",
        f"POS {acct} {merchant} BANGALORE IN",
        f"IMPS-{ref}-{merchant}-{bank}",
        f"NEFT Dr-{bank}0000412-{merchant}",
        f"Spent on {bank} Card XX{acct} at {merchant}",
        f"Paid via PhonePe to {merchant} ({vpa})",
        f"Paid via Paytm to {merchant} Ref {ref}",
        f"ACH D-{merchant}-{ref}",
    ]
    return random.choice(templates)


def main():
    rows = []

    # 1. Download and save HuggingFace datasets
    hf_configs = [
        ("Karthik-Eswar/indian-transaction-categorization-synthetic", "karthik_eswar_indian_txns.csv"),
        ("Sumeetgpt/indian-transaction-categorization-synthetic", "sumeetgpt_indian_txns.csv"),
    ]
    seen_pairs = set()

    for hf_name, filename in hf_configs:
        ds = load_dataset(hf_name, split="train")
        raw_path = OUT_DIR / filename
        with open(raw_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["text", "raw_category", "quantra_label"])
            for item in ds:
                text = item["text"].strip()
                raw_cat = item["category"].strip()
                q_label = HF_TO_QUANTRA.get(raw_cat, "OTHER_EXPENSE")
                writer.writerow([text, raw_cat, q_label])
                key = (text.lower(), q_label)
                if key not in seen_pairs:
                    seen_pairs.add(key)
                    rows.append((text, q_label, hf_name))
        print(f"Saved {len(ds)} rows to {raw_path}")

    # 2. Generate augmented Indian UPI/Bank/SMS/GPay corpus
    aug_path = OUT_DIR / "indian_upi_bank_augmented.csv"
    aug_rows = []
    for label, merchants in MERCHANT_BANK.items():
        # Ensure balanced representation (~300 per class)
        per_merchant = max(4, 320 // len(merchants))
        for m in merchants:
            # Always include clean merchant name & simple "Paid to <merchant>"
            candidates = [m, f"Paid to {m}", f"UPI/{m}"]
            for _ in range(per_merchant):
                candidates.append(generate_narration(m, label))
            for text in candidates:
                key = (text.lower(), label)
                if key not in seen_pairs:
                    seen_pairs.add(key)
                    aug_rows.append((text, label, "indian_upi_augmented"))
                    rows.append((text, label, "indian_upi_augmented"))

    with open(aug_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["text", "quantra_label", "source"])
        writer.writerows(aug_rows)
    print(f"Saved {len(aug_rows)} augmented Indian UPI/bank rows to {aug_path}")

    # 3. Save combined dataset
    combined_path = OUT_DIR / "combined_indian_txns.csv"
    random.shuffle(rows)
    with open(combined_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["text", "quantra_label", "source"])
        writer.writerows(rows)

    counts = Counter(r[1] for r in rows)
    print(f"Combined total unique rows: {len(rows)}")
    for k, v in sorted(counts.items()):
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
