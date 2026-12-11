// Small lookups for display: an emoji per category, bank / broker / wallet lists, account colours.
export const CAT_EMOJI = {
  'Housing & Rent': '🏠', 'Food & Dining': '🍽️', 'Groceries': '🛒', 'Transport': '🚗', 'Healthcare': '💊', 'Education': '🎓', 'Insurance': '🛡️',
  'EMI & Loans': '🏦', 'Loan Interest': '📉', 'Entertainment': '🎬', 'Utilities': '💡', 'Shopping': '🛍️', 'Investment': '📈', 'Travel & Vacations': '✈️',
  'Subscriptions': '🔁', 'Personal Care': '💇', 'Transfers & Remittance': '💸', 'Credit Card Payment': '💳', 'Taxes': '🧾', 'Cash Withdrawal': '🏧',
  'Childcare': '🧸', 'Other Expense': '📦', 'Salary': '💼', 'Freelance': '🧑‍💻', 'Rental Income': '🏘️', 'Dividend': '💰', 'Interest': '🪙', 'Business': '🏪',
  'Bonus': '🎁', 'Investment Proceeds': '📊', 'Tax Refund': '↩️', 'Self Transfer': '🔄', 'Other Income': '➕', 'Transfer': '⇄',
};
export const catEmoji = (name, type) => CAT_EMOJI[name] || (type === 'Income' ? '➕' : type === 'Transfer' ? '⇄' : '📦');

export const PROVIDERS = {
  bank: [
    ['Public sector', ['State Bank of India', 'Punjab National Bank', 'Bank of Baroda', 'Canara Bank', 'Union Bank of India', 'Bank of India', 'Indian Bank', 'Indian Overseas Bank',
      'Central Bank of India', 'UCO Bank', 'Bank of Maharashtra', 'Punjab & Sind Bank']],
    ['Private', ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'IndusInd Bank', 'Yes Bank', 'IDBI Bank', 'IDFC First Bank', 'Federal Bank', 'RBL Bank',
      'South Indian Bank', 'Karur Vysya Bank', 'City Union Bank', 'Karnataka Bank', 'DCB Bank', 'Bandhan Bank', 'CSB Bank', 'Dhanlaxmi Bank', 'Jammu & Kashmir Bank', 'Tamilnad Mercantile Bank']],
    ['Small finance', ['AU Small Finance Bank', 'Equitas Small Finance Bank', 'Ujjivan Small Finance Bank', 'ESAF Small Finance Bank', 'Jana Small Finance Bank',
      'Capital Small Finance Bank', 'Suryoday Small Finance Bank', 'Utkarsh Small Finance Bank', 'Unity Small Finance Bank', 'North East Small Finance Bank', 'Shivalik Small Finance Bank']],
    ['Payments', ['Airtel Payments Bank', 'India Post Payments Bank', 'Paytm Payments Bank', 'Jio Payments Bank', 'NSDL Payments Bank', 'Fino Payments Bank']],
    ['Foreign', ['HSBC', 'Standard Chartered', 'Citibank', 'Deutsche Bank', 'DBS Bank India', 'Barclays', 'Bank of America', 'SBM Bank India', 'Woori Bank', 'Emirates NBD']],
    ['Co-operative & regional', ['Saraswat Bank', 'Cosmos Bank', 'SVC Co-operative Bank', 'TJSB Sahakari Bank', 'Abhyudaya Bank', 'NKGSB Bank', 'Bharat Co-operative Bank', 'Kalupur Bank',
      'Tamil Nadu State Apex Co-op Bank', 'Kerala Gramin Bank', 'Kerala Bank', 'Andhra Pradesh Grameena Vikas Bank', 'Baroda UP Bank', 'Karnataka Gramin Bank', 'Tamil Nadu Grama Bank', 'Post Office Savings']],
    ['Cards & fintech', ['SBI Card', 'OneCard', 'Slice', 'Jupiter', 'Fi Money', 'Niyo', 'American Express', 'Scapia', 'Uni Card', 'Kiwi']],
  ],
  broker: [['Brokers', ['Zerodha', 'Groww', 'Upstox', 'Angel One', 'ICICI Direct', 'HDFC Securities', 'Kotak Securities', 'Motilal Oswal', '5paisa', 'Dhan', 'Paytm Money',
    'Sharekhan', 'IIFL Securities', 'Axis Direct', 'SBI Securities', 'INDmoney', 'Fyers', 'Kuvera', 'Coin by Zerodha', 'Kotak Neo', 'Samco', 'Alice Blue', 'Choice', 'Nuvama', 'Geojit', 'Vested', 'Interactive Brokers', 'Scripbox', 'ET Money', 'MF Central']]],
  wallet: [['Wallets & UPI', ['Paytm', 'PhonePe', 'Google Pay', 'Amazon Pay', 'MobiKwik', 'Freecharge', 'Airtel Thanks', 'JioMoney', 'CRED', 'BHIM', 'Navi', 'Super.money', 'Pluxee (Sodexo)', 'Zeta', 'FASTag']]],
};
export const providerKind = type => type === 'Broker' ? 'broker' : type === 'Wallet' ? 'wallet' : (type === 'Bank account' || type === 'Credit card') ? 'bank' : null;

export const ACC_EMOJI = { 'Bank account': '🏦', 'Credit card': '💳', 'Cash': '💵', 'Wallet': '📱', 'Broker': '📈', 'Other': '📦' };
export const ACC_GROUP = { 'Bank account': 'Banks', 'Credit card': 'Credit cards', 'Cash': 'Cash & Wallets', 'Wallet': 'Cash & Wallets', 'Broker': 'Brokers', 'Other': 'Other' };
export const ACC_ICONS = ['🏦', '💳', '💵', '📱', '💰', '🏧', '🪙', '💸', '📦', '🎁', '📈', '🐷'];
export const ACC_COLORS = ['#2c6e49', '#1e4d8c', '#7b3f7a', '#b45309', '#c0392b', '#0f766e', '#57606a', '#a16207'];
