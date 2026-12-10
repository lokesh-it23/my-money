// Data structure of the Google Sheet the app creates. Bump SCHEMA_VERSION when columns change.
export const SCHEMA_VERSION = 1;
export const TABS = {
  "Transactions": [
    "id",
    "date",
    "type",
    "category",
    "description",
    "amount",
    "account_id",
    "to_account_id",
    "tags",
    "source",
    "recurring_id",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Accounts": [
    "id",
    "name",
    "type",
    "bank",
    "last4",
    "opening_balance",
    "balance_as_of",
    "currency",
    "emergency_fund",
    "exclude_allocation",
    "color",
    "icon",
    "archived",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Assets": [
    "id",
    "name",
    "category",
    "asset_type",
    "units",
    "avg_price",
    "bought_on",
    "invested",
    "current_value",
    "currency",
    "ticker",
    "account_id",
    "geography",
    "count_monthly_investment",
    "emergency_fund",
    "exclude_allocation",
    "tags",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Liabilities": [
    "id",
    "name",
    "type",
    "currency",
    "outstanding",
    "interest_rate",
    "emi",
    "start_date",
    "principal",
    "due_date",
    "first_emi_date",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Goals": [
    "id",
    "name",
    "template",
    "target_amount",
    "currency",
    "target_date",
    "track_by",
    "linked_ids",
    "saved_manual",
    "monthly_contribution",
    "inflation",
    "expected_return",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Recurring": [
    "id",
    "type",
    "description",
    "category",
    "amount",
    "account_id",
    "frequency",
    "start_date",
    "end_date",
    "active",
    "tags",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Budgets": [
    "id",
    "month",
    "category",
    "amount",
    "created_at",
    "updated_at"
  ],
  "Snapshots": [
    "id",
    "date",
    "net_worth",
    "total_assets",
    "total_liabilities",
    "note",
    "created_at",
    "updated_at"
  ],
  "SipPlan": [
    "id",
    "instrument",
    "asset_id",
    "percent",
    "notes",
    "created_at",
    "updated_at"
  ],
  "Categories": [
    "id",
    "kind",
    "name",
    "exempt",
    "hidden",
    "custom",
    "sort_order"
  ],
  "Rules": [
    "id",
    "contains",
    "category",
    "created_at",
    "updated_at"
  ],
  "Settings": [
    "key",
    "value",
    "description"
  ]
};
export const NUMERIC = new Set(['amount','opening_balance','units','avg_price','invested','current_value','outstanding','interest_rate','emi','principal','target_amount','saved_manual','monthly_contribution','inflation','expected_return','net_worth','total_assets','total_liabilities','percent','sort_order']);
export const BOOL = new Set(['emergency_fund','exclude_allocation','archived','count_monthly_investment','active','exempt','hidden','custom']);
export const DEFAULT_CATEGORIES = [{"id": "cat_e01", "kind": "expense", "name": "Housing & Rent", "exempt": false, "hidden": false, "custom": false, "sort_order": 1}, {"id": "cat_e02", "kind": "expense", "name": "Food & Dining", "exempt": false, "hidden": false, "custom": false, "sort_order": 2}, {"id": "cat_e03", "kind": "expense", "name": "Groceries", "exempt": false, "hidden": false, "custom": false, "sort_order": 3}, {"id": "cat_e04", "kind": "expense", "name": "Transport", "exempt": false, "hidden": false, "custom": false, "sort_order": 4}, {"id": "cat_e05", "kind": "expense", "name": "Healthcare", "exempt": false, "hidden": false, "custom": false, "sort_order": 5}, {"id": "cat_e06", "kind": "expense", "name": "Education", "exempt": false, "hidden": false, "custom": false, "sort_order": 6}, {"id": "cat_e07", "kind": "expense", "name": "Insurance", "exempt": false, "hidden": false, "custom": false, "sort_order": 7}, {"id": "cat_e08", "kind": "expense", "name": "EMI & Loans", "exempt": false, "hidden": false, "custom": false, "sort_order": 8}, {"id": "cat_e09", "kind": "expense", "name": "Loan Interest", "exempt": false, "hidden": false, "custom": false, "sort_order": 9}, {"id": "cat_e10", "kind": "expense", "name": "Entertainment", "exempt": false, "hidden": false, "custom": false, "sort_order": 10}, {"id": "cat_e11", "kind": "expense", "name": "Utilities", "exempt": false, "hidden": false, "custom": false, "sort_order": 11}, {"id": "cat_e12", "kind": "expense", "name": "Shopping", "exempt": false, "hidden": false, "custom": false, "sort_order": 12}, {"id": "cat_e13", "kind": "expense", "name": "Investment", "exempt": true, "hidden": false, "custom": false, "sort_order": 13}, {"id": "cat_e14", "kind": "expense", "name": "Travel & Vacations", "exempt": false, "hidden": false, "custom": false, "sort_order": 14}, {"id": "cat_e15", "kind": "expense", "name": "Subscriptions", "exempt": false, "hidden": false, "custom": false, "sort_order": 15}, {"id": "cat_e16", "kind": "expense", "name": "Personal Care", "exempt": false, "hidden": false, "custom": false, "sort_order": 16}, {"id": "cat_e17", "kind": "expense", "name": "Transfers & Remittance", "exempt": false, "hidden": false, "custom": false, "sort_order": 17}, {"id": "cat_e18", "kind": "expense", "name": "Credit Card Payment", "exempt": true, "hidden": false, "custom": false, "sort_order": 18}, {"id": "cat_e19", "kind": "expense", "name": "Taxes", "exempt": false, "hidden": false, "custom": false, "sort_order": 19}, {"id": "cat_e20", "kind": "expense", "name": "Cash Withdrawal", "exempt": false, "hidden": false, "custom": false, "sort_order": 20}, {"id": "cat_e21", "kind": "expense", "name": "Childcare", "exempt": false, "hidden": false, "custom": false, "sort_order": 21}, {"id": "cat_e22", "kind": "expense", "name": "Other Expense", "exempt": false, "hidden": false, "custom": false, "sort_order": 22}, {"id": "cat_i01", "kind": "income", "name": "Salary", "exempt": false, "hidden": false, "custom": false, "sort_order": 1}, {"id": "cat_i02", "kind": "income", "name": "Freelance", "exempt": false, "hidden": false, "custom": false, "sort_order": 2}, {"id": "cat_i03", "kind": "income", "name": "Rental Income", "exempt": false, "hidden": false, "custom": false, "sort_order": 3}, {"id": "cat_i04", "kind": "income", "name": "Dividend", "exempt": false, "hidden": false, "custom": false, "sort_order": 4}, {"id": "cat_i05", "kind": "income", "name": "Interest", "exempt": false, "hidden": false, "custom": false, "sort_order": 5}, {"id": "cat_i06", "kind": "income", "name": "Business", "exempt": false, "hidden": false, "custom": false, "sort_order": 6}, {"id": "cat_i07", "kind": "income", "name": "Bonus", "exempt": false, "hidden": false, "custom": false, "sort_order": 7}, {"id": "cat_i08", "kind": "income", "name": "Investment Proceeds", "exempt": false, "hidden": false, "custom": false, "sort_order": 8}, {"id": "cat_i09", "kind": "income", "name": "Tax Refund", "exempt": false, "hidden": false, "custom": false, "sort_order": 9}, {"id": "cat_i10", "kind": "income", "name": "Self Transfer", "exempt": true, "hidden": false, "custom": false, "sort_order": 10}, {"id": "cat_i11", "kind": "income", "name": "Other Income", "exempt": false, "hidden": false, "custom": false, "sort_order": 11}];
export const DEFAULT_SETTINGS = {
  "schema_version": "1",
  "base_currency": "INR",
  "allocation_targets": "{\"Equity\":55,\"Debt\":20,\"Real Estate\":10,\"Commodities\":10,\"Cash & Savings\":5}",
  "rebalance_threshold": "5",
  "sip_budget": "0",
  "emergency_months_target": "6",
  "savings_rate_target": "20",
  "profile_age": "",
  "profile_monthly_income": "",
  "profile_monthly_expense": ""
};
export const ACCOUNT_TYPES = ['Bank account','Credit card','Cash','Wallet','Broker','Other'];
export const ASSET_CLASSES = ['Equity','Debt','Real Estate','Commodities','Cash & Savings','Crypto','Alternatives','Other'];
export const ASSET_TYPES = {
  'Equity': ['Direct Stock','Equity Mutual Fund','Hybrid Mutual Fund','Arbitrage Fund','ETF','ESOP / RSU','Unlisted Equity','NPS','ULIP','PMS / AIF'],
  'Debt': ['Bank FD','Corporate FD','Recurring Deposit','Bond / Debenture','PPF','EPF / VPF','NPS','SSY','Govt. Savings Scheme','Debt Mutual Fund','Liquid Fund','ETF','ULIP','Endowment','Moneyback','Annuity','Retirement Account','Loan Given'],
  'Real Estate': ['Property','REIT / InvIT'],
  'Commodities': ['Physical Gold / Silver','Digital (ETF / SGB / MF)'],
  'Cash & Savings': ['Savings Account','Cash'],
  'Crypto': ['Crypto Token','ETF'],
  'Alternatives': ['P2P Lending','PMS / AIF'],
  'Other': ['Other'],
};
export const LIABILITY_TYPES = ['Home Loan','Vehicle Loan','Personal Loan','Education Loan','Credit Card','Gold Loan','Business Loan','Friends / Family','Other'];
export const GEOGRAPHIES = ['India','USA','Canada','Europe','UK','Singapore','Japan','China','Taiwan','Korea','Brazil','Global','Other'];
export const FREQUENCIES = ['Weekly','Monthly','Quarterly','Half-yearly','Yearly'];
export const GOAL_TEMPLATES = ['Retirement Corpus','Emergency Fund','Home Purchase','Education Fund','Vacation Fund','Bike Purchase','Car Purchase','Wedding Expense','Other'];
