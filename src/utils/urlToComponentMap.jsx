import SchemaCrud from '@/components/forms/SchemaCrud';
import Report from '@/components/reports/Report';
import TrialBalance from '@/components/reports/trialBalance/TrialBalance';
import FinancialStatement from '@/components/reports/financialStatement/FinancialStatement';
import WarehouseIncomeStatement from '@/components/reports/financialStatement/WarehouseIncomeStatement';
import ChartOfAccounts from '@/components/reports/chartOfAccounts/ChartOfAccounts';
import StatementPage from '@/components/reports/statement/StatementPage';
import PartyBalances from '@/components/reports/partyBalances/PartyBalances';
import ProductMovements from '@/components/reports/productMovements/ProductMovements';
import StockAdjustmentForm from '@/components/forms/StockAdjustmentForm';
import OpeningBalanceForm from '@/components/forms/OpeningBalanceForm';
import PurchaseInvoiceForm from '@/components/forms/PurchaseInvoiceForm';
import PurchaseReturnForm from '@/components/forms/PurchaseReturnForm';
import JournalEntryForm from '@/components/forms/JournalEntryForm';
import PaymentForm from '@/components/forms/PaymentForm';
import ReceiptForm from '@/components/forms/ReceiptForm';
import SalesInvoiceForm from '@/components/forms/SalesInvoiceForm';
import SalesReturnForm from '@/components/forms/SalesReturnForm';
import StockTransferForm from '@/components/forms/StockTransferForm';
import SettingsForm from '@/components/forms/SettingsForm';
import YearClosingForm from '@/components/forms/YearClosingForm';
import FaxForm from '@/components/forms/FaxForm';
import ReorderJobsForm from '@/components/forms/ReorderJobsForm';
import PurchaseRulesForm from '@/components/forms/PurchaseRulesForm';
import SupplierCodesForm from '@/components/forms/SupplierCodesForm';
import PurchaseSuggestionForm from '@/components/forms/PurchaseSuggestionForm';
import UsersPage from '@/components/users/UsersPage';
import RolesPage from '@/components/users/RolesPage';
import MigrationForm from '@/components/forms/MigrationForm';
import PacketsForm from '@/components/forms/PacketsForm';

// Each dashboard URL renders a fixed component. The entries return elements (rather than being the
// components themselves) so callers never render a component chosen at render time.
const urlToComponentMap = {
  '/dashboard/form': (props) => <SchemaCrud {...props} />,
  '/dashboard/report': (props) => <Report {...props} />,
  '/dashboard/trial-balance': (props) => <TrialBalance {...props} />,
  '/dashboard/income-statement': (props) => <FinancialStatement kind="income" {...props} />,
  '/dashboard/warehouse-income-statement': (props) => <WarehouseIncomeStatement {...props} />,
  '/dashboard/balance-sheet': (props) => <FinancialStatement kind="balance" {...props} />,
  '/dashboard/chart-of-accounts': (props) => <ChartOfAccounts {...props} />,
  '/dashboard/account-statement': (props) => <StatementPage kind="account" {...props} />,
  '/dashboard/supplier-statement': (props) => <StatementPage kind="supplier" {...props} />,
  '/dashboard/customer-statement': (props) => <StatementPage kind="customer" {...props} />,
  '/dashboard/journal-entry': (props) => <JournalEntryForm {...props} />,
  '/dashboard/payment': (props) => <PaymentForm {...props} />,
  '/dashboard/receipt': (props) => <ReceiptForm {...props} />,
  '/dashboard/supplier-balances': (props) => <PartyBalances kind="supplier" {...props} />,
  '/dashboard/customer-balances': (props) => <PartyBalances kind="customer" {...props} />,
  '/dashboard/product-movements': (props) => <ProductMovements {...props} />,
  '/dashboard/stock-adjustment': (props) => <StockAdjustmentForm {...props} />,
  '/dashboard/opening-balance': (props) => <OpeningBalanceForm {...props} />,
  '/dashboard/purchase-invoice': (props) => <PurchaseInvoiceForm {...props} />,
  '/dashboard/purchase-return': (props) => <PurchaseReturnForm {...props} />,
  '/dashboard/sales-invoice': (props) => <SalesInvoiceForm {...props} />,
  '/dashboard/sales-return': (props) => <SalesReturnForm {...props} />,
  '/dashboard/sales-packets': (props) => <PacketsForm {...props} />,
  '/dashboard/stock-transfer': (props) => <StockTransferForm {...props} />,
  '/dashboard/settings': (props) => <SettingsForm {...props} />,
  '/dashboard/year-closing': (props) => <YearClosingForm {...props} />,
  '/dashboard/fax': (props) => <FaxForm {...props} />,
  '/dashboard/reorder-jobs': (props) => <ReorderJobsForm {...props} />,
  '/dashboard/purchase-rules': (props) => <PurchaseRulesForm {...props} />,
  '/dashboard/supplier-codes': (props) => <SupplierCodesForm {...props} />,
  '/dashboard/purchase-suggestion': (props) => <PurchaseSuggestionForm {...props} />,
  '/dashboard/users': (props) => <UsersPage {...props} />,
  '/dashboard/roles': (props) => <RolesPage {...props} />,
  '/dashboard/migration': (props) => <MigrationForm {...props} />,
};

function pathOf(url) {
  return url.split('?')[0];
}

export function hasComponentForUrl(url) {
  return Object.hasOwn(urlToComponentMap, pathOf(url));
}

/** Renders the component for a dashboard URL, or null when the URL is unknown. */
export default function renderComponentForUrl(url, props) {
  const render = urlToComponentMap[pathOf(url)];
  return render ? render(props) : null;
}
