'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';

type View = 'pos' | 'catalog' | 'inventory' | 'cash' | 'reports' | 'setup';
type Notice = { type: 'success' | 'error'; text: string };

interface Session {
  accessToken: string;
  refreshToken: string;
  tenantSlug: string;
  email: string;
  employeeName?: string;
}

interface RoleOption {
  id: string;
  name: string;
  description?: string;
}

interface Employee {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  hasPin: boolean;
  lastLoginAt?: string | null;
  role: RoleOption | null;
}

interface TokenPayload {
  sub: string;
  tenantId: string;
  permissions: string[];
}

interface Company { id: string; name: string }
interface Branch { id: string; name: string; companyId: string }
interface Terminal { id: string; name: string; branchId: string }
interface Ingredient { id: string; name: string; unit: string }
interface Stock {
  id: string;
  quantity: string;
  minQuantity: string;
  averageUnitCost: string;
  ingredient: Ingredient;
}
interface InventoryMovement {
  id: string;
  type: string;
  quantity: string;
  balanceBefore?: string | null;
  balanceAfter: string;
  reason?: string | null;
  note?: string | null;
  unitCost?: string | null;
  totalCost?: string | null;
  createdAt: string;
  stock: { ingredient: Ingredient };
  actor?: { firstName: string; lastName: string; email: string } | null;
}
interface InventoryRecipe {
  id: string;
  name: string;
  outputQuantity: string;
  deductMode: 'auto_on_sale' | 'hybrid' | 'manual_prep';
  outputIngredient: Ingredient;
  items: {
    ingredientId: string;
    quantity: string;
    ingredient: Ingredient;
  }[];
}
interface Recipe {
  ingredientId: string;
  quantity: string;
  ingredient: Ingredient;
}
interface ModifierOption {
  id: string;
  name: string;
  priceDelta: string;
  ingredients: Recipe[];
}
interface ModifierGroup {
  id: string;
  name: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  options: ModifierOption[];
}
interface Product {
  id: string;
  name: string;
  description?: string;
  price: string;
  ingredients: Recipe[];
  modifierGroups: ModifierGroup[];
}
interface Category {
  id: string;
  name: string;
  color: string;
  products: Product[];
}
interface CashMovement {
  id: string;
  type: 'in' | 'out';
  amount: string;
  reason: string;
  actorName?: string | null;
  createdAt: string;
}
interface CashSession {
  id: string;
  openingAmount: string;
  status: string;
  openedAt: string;
  branch: Branch;
  terminal: Terminal;
  cashierName?: string | null;
  cashInTotal?: string;
  cashOutTotal?: string;
  cashSalesTotal?: string;
  tipsTotal?: string;
  expectedCashNow?: string;
  movements?: CashMovement[];
}
interface ClosedCashSession extends CashSession {
  closedAt: string;
  expectedCash?: string | null;
  countedCash?: string | null;
  difference?: string | null;
  salesTotal?: string | null;
  saleCount?: number | null;
}
interface CartLine {
  key: string;
  product: Product;
  quantity: number;
  options: ModifierOption[];
  isCourtesy?: boolean;
}
interface Receipt {
  id: string;
  folio: number;
  total: string;
  subtotal: string;
  discountAmount?: string;
  discountReason?: string | null;
  taxRate?: string;
  taxAmount?: string;
  taxIncluded?: boolean;
  tipAmount?: string;
  cashAmount?: string;
  cardAmount?: string;
  transferAmount?: string;
  cashReceived: string;
  changeAmount: string;
  paymentMethod: 'cash' | 'card' | 'transfer' | 'mixed';
  createdAt: string;
  branch: Branch;
  terminal: Terminal;
  cashierName?: string | null;
  items: {
    id: string;
    productName: string;
    quantity: number;
    unitPrice: string;
    isCourtesy?: boolean;
    discountAmount?: string;
    subtotal: string;
    modifiers: { id: string; name: string; priceDelta: string }[];
  }[];
}
interface RecentSale extends Receipt {
  costTotal: string;
  grossProfit: string;
  grossMargin: string;
}

interface OrderItemModifier {
  id: string;
  name: string;
  priceDelta: string | number;
  modifierOptionId: string;
}

interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  unitPrice: string | number;
  quantity: number;
  isCourtesy?: boolean;
  subtotal: string | number;
  notes?: string;
  modifiers: OrderItemModifier[];
}

interface Order {
  id: string;
  folio: number;
  branchId: string;
  terminalId?: string;
  tableName: string;
  customerName?: string;
  notes?: string;
  status: 'open' | 'printed' | 'closed' | 'cancelled';
  subtotal: string | number;
  total: string | number;
  createdAt: string;
  updatedAt: string;
  printedAt?: string;
  closedAt?: string;
  items: OrderItem[];
}

interface TicketSettings {
  businessName: string;
  rfc: string;
  address: string;
  phone: string;
  footerMessage: string;
  defaultFormat: 'thermal' | 'sheet';
  logoType: 'default' | 'custom' | 'text';
  logoUrl?: string;
  currency: string;
  showTax: boolean;
  taxRate: number;
  taxIncluded: boolean;
  taxConfigured?: boolean;
}

const DEFAULT_TICKET_SETTINGS: TicketSettings = {
  businessName: 'CoffeeOS Café',
  rfc: 'XAXX010101000',
  address: 'Av. Principal #123, Centro',
  phone: '55 1234 5678',
  footerMessage: '¡Gracias por su compra! Vuelva pronto.',
  defaultFormat: 'thermal',
  logoType: 'default',
  logoUrl: '',
  currency: '$',
  showTax: true,
  taxRate: 16,
  taxIncluded: true,
  taxConfigured: true,
};
interface SalesSummary {
  saleCount: number;
  total: string;
  costTotal: string;
  grossProfit: string;
  grossMargin: string;
  cash: string;
  card: string;
  transfer: string;
}
interface ReportAggregate {
  count?: number;
  revenue: string;
  cost: string;
  profit: string;
  margin: string;
  units: number;
}
interface ReportsOverview {
  period: { from: string; to: string };
  sales: ReportAggregate & { count: number; averageTicket: string };
  comparison: {
    revenue: { current: string; previous: string; difference: string; trend: string };
    cost: { current: string; previous: string; difference: string; trend: string };
    profit: { current: string; previous: string; difference: string; trend: string };
    margin: { current: string; previous: string; difference: string; trend: string };
    units: { current: string; previous: string; difference: string; trend: string };
  };
  daily: (ReportAggregate & { date: string })[];
  weekly: (ReportAggregate & { weekStart: string })[];
  monthly: (ReportAggregate & { month: string })[];
  products: (ReportAggregate & { productId: string; name: string; category: string })[];
  categories: (ReportAggregate & { name: string })[];
  topProducts: (ReportAggregate & { productId: string; name: string; category: string })[];
  lowMarginProducts: (ReportAggregate & { productId: string; name: string; category: string })[];
  inventory: {
    value: string;
    trackedIngredients: number;
    lowStock: {
      ingredientId: string;
      name: string;
      quantity: string;
      minQuantity: string;
      unit: string;
      averageUnitCost: string;
    }[];
  };
  alerts: {
    lowMarginProducts: number;
    lowStockIngredients: number;
    salesWithoutCost: number;
    productsWithoutRecipe: number;
  };
}
interface CloseSummary {
  saleCount: number;
  salesTotal: string;
  expectedCash: string;
  countedCash: string;
  difference: string;
  cashSalesTotal: string;
  cardSalesTotal: string;
  transferSalesTotal: string;
  cashInTotal?: string;
  cashOutTotal?: string;
  tipsTotal?: string;
  lowStock: Stock[];
}

interface RecipeRow {
  ingredientId: string;
  quantity: number;
}

interface ModifierOptionDraft {
  id?: string;
  name: string;
  priceDelta: number;
  ingredientId: string;
  quantity: number;
}

interface ModifierGroupDraft {
  id?: string;
  name: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  options: ModifierOptionDraft[];
}

const SESSION_KEY = 'coffeeos.session';

function decodeToken(token: string): TokenPayload | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))) as TokenPayload;
  } catch {
    return null;
  }
}

function messageOf(payload: unknown, fallback = 'No fue posible completar la operación') {
  if (!payload || typeof payload !== 'object') return fallback;
  const message = (payload as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.join('. ');
  if (message && typeof message === 'object') {
    const nested = (message as { message?: unknown }).message;
    if (typeof nested === 'string') return nested;
    if (Array.isArray(nested)) return nested.join('. ');
  }
  return fallback;
}

function money(value: number | string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(Number(value || 0));
}

function paymentLabel(method: 'cash' | 'card' | 'transfer' | 'mixed') {
  return method === 'cash'
    ? 'Efectivo'
    : method === 'card'
      ? 'Tarjeta'
      : method === 'mixed'
        ? 'Pago Mixto'
        : 'Transferencia';
}

function Icon({ children }: { children: React.ReactNode }) {
  return <span className="nav-icon" aria-hidden="true">{children}</span>;
}

function CoffeeLogo({
  size = 32,
  monochrome = false,
  className = '',
}: {
  size?: number;
  monochrome?: boolean;
  className?: string;
}) {
  if (monochrome) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        style={{ display: 'inline-block', verticalAlign: 'middle' }}
      >
        <path d="M16 11C16 8 18 6 18 4" stroke="#000" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M24 12C24 8 26 6 26 3" stroke="#000" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M32 11C32 8 34 6 34 4" stroke="#000" strokeWidth="2.5" strokeLinecap="round" />
        <path
          d="M10 16H38V28C38 34.6274 32.6274 40 26 40H22C15.3726 40 10 34.6274 10 28V16Z"
          fill="#000"
        />
        <path
          d="M38 20H40C42.2091 20 44 21.7909 44 24C44 26.2091 42.2091 28 40 28H38"
          stroke="#000"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path d="M8 44H40" stroke="#000" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle' }}
    >
      <defs>
        <linearGradient id="cupGrad" x1="10" y1="16" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c87b45" />
          <stop offset="1" stopColor="#8d4a23" />
        </linearGradient>
        <linearGradient id="steamGrad" x1="16" y1="3" x2="34" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="#e2a172" />
          <stop offset="1" stopColor="#c87b45" />
        </linearGradient>
      </defs>
      <path d="M16 11C16 8 18 6 18 4" stroke="url(#steamGrad)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 12C24 8 26 6 26 3" stroke="url(#steamGrad)" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M32 11C32 8 34 6 34 4" stroke="url(#steamGrad)" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M10 16H38V28C38 34.6274 32.6274 40 26 40H22C15.3726 40 10 34.6274 10 28V16Z"
        fill="url(#cupGrad)"
      />
      <path
        d="M24 23.5C22.5 21.5 19.5 22 19.5 24C19.5 26.5 24 29.5 24 29.5C24 29.5 28.5 26.5 28.5 24C28.5 22 25.5 21.5 24 23.5Z"
        fill="#fcf8f2"
        fillOpacity="0.85"
      />
      <path
        d="M38 20H40C42.2091 20 44 21.7909 44 24C44 26.2091 42.2091 28 40 28H38"
        stroke="#c87b45"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M8 44H40" stroke="#194c3b" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function BarcodeSVG({ value }: { value: string | number }) {
  const folioFormatted = String(value).padStart(6, '0');
  return (
    <div className="ticket-barcode-wrap">
      <svg viewBox="0 0 220 38" className="ticket-barcode-svg">
        <rect x="5" y="0" width="3" height="38" fill="#000" />
        <rect x="11" y="0" width="2" height="38" fill="#000" />
        <rect x="16" y="0" width="5" height="38" fill="#000" />
        <rect x="25" y="0" width="2" height="38" fill="#000" />
        <rect x="30" y="0" width="4" height="38" fill="#000" />
        <rect x="37" y="0" width="1" height="38" fill="#000" />
        <rect x="41" y="0" width="3" height="38" fill="#000" />
        <rect x="47" y="0" width="6" height="38" fill="#000" />
        <rect x="56" y="0" width="2" height="38" fill="#000" />
        <rect x="61" y="0" width="4" height="38" fill="#000" />
        <rect x="68" y="0" width="2" height="38" fill="#000" />
        <rect x="73" y="0" width="5" height="38" fill="#000" />
        <rect x="81" y="0" width="2" height="38" fill="#000" />
        <rect x="86" y="0" width="3" height="38" fill="#000" />
        <rect x="92" y="0" width="6" height="38" fill="#000" />
        <rect x="101" y="0" width="2" height="38" fill="#000" />
        <rect x="106" y="0" width="4" height="38" fill="#000" />
        <rect x="113" y="0" width="1" height="38" fill="#000" />
        <rect x="117" y="0" width="5" height="38" fill="#000" />
        <rect x="125" y="0" width="3" height="38" fill="#000" />
        <rect x="131" y="0" width="2" height="38" fill="#000" />
        <rect x="136" y="0" width="4" height="38" fill="#000" />
        <rect x="143" y="0" width="2" height="38" fill="#000" />
        <rect x="148" y="0" width="6" height="38" fill="#000" />
        <rect x="157" y="0" width="2" height="38" fill="#000" />
        <rect x="162" y="0" width="3" height="38" fill="#000" />
        <rect x="168" y="0" width="5" height="38" fill="#000" />
        <rect x="176" y="0" width="2" height="38" fill="#000" />
        <rect x="181" y="0" width="4" height="38" fill="#000" />
        <rect x="188" y="0" width="3" height="38" fill="#000" />
        <rect x="194" y="0" width="5" height="38" fill="#000" />
        <rect x="202" y="0" width="2" height="38" fill="#000" />
        <rect x="207" y="0" width="4" height="38" fill="#000" />
        <rect x="214" y="0" width="3" height="38" fill="#000" />
      </svg>
      <div className="ticket-barcode-label">*{folioFormatted}*</div>
    </div>
  );
}

function formatTicketSerial(
  folio: number,
  createdAt: string,
  id?: string,
  prefix: 'TCK' | 'PRE' = 'TCK',
) {
  const year = new Date(createdAt).getFullYear() || new Date().getFullYear();
  const num = String(folio).padStart(6, '0');
  const code = id ? `-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}` : '';
  return `${prefix}-${year}-${num}${code}`;
}

function TicketLogoHeader({
  settings,
  size = 32,
}: {
  settings: TicketSettings;
  size?: number;
}) {
  if (settings.logoType === 'custom' && settings.logoUrl) {
    return (
      <div className="ticket-header-logo">
        <img
          src={settings.logoUrl}
          alt={settings.businessName}
          style={{
            maxHeight: `${Math.round(size * 1.5)}px`,
            maxWidth: '150px',
            objectFit: 'contain',
            margin: '0 auto 6px',
            display: 'block',
          }}
        />
      </div>
    );
  }
  if (settings.logoType === 'text') {
    return (
      <div className="ticket-header-logo" style={{ margin: '4px 0 8px' }}>
        <div
          style={{
            fontWeight: 800,
            fontSize: `${Math.max(14, Math.round(size * 0.48))}px`,
            letterSpacing: '0.5px',
            textTransform: 'uppercase',
            textAlign: 'center',
            lineHeight: 1.2,
          }}
        >
          ☕ {settings.businessName || 'CAFETERÍA'}
        </div>
      </div>
    );
  }
  return (
    <div className="ticket-header-logo">
      <CoffeeLogo size={size} monochrome={true} />
    </div>
  );
}

function blankModifierGroup(): ModifierGroupDraft {
  return {
    name: '',
    required: false,
    minSelections: 0,
    maxSelections: 1,
    options: [{ name: '', priceDelta: 0, ingredientId: '', quantity: 0 }],
  };
}

export default function CoffeeOSApp() {
  const [session, setSession] = useState<Session | null>(null);
  const refreshPromise = useRef<
    Promise<Pick<Session, 'accessToken' | 'refreshToken'>> | null
  >(null);
  const [ready, setReady] = useState(false);
  const [authMode, setAuthMode] = useState<
    'login' | 'register' | 'recover-verification' | 'verify' | 'forgot-password' | 'reset-password'
  >('login');
  const [pendingVerification, setPendingVerification] = useState({
    tenantSlug: '',
    email: '',
    password: '',
    developmentCode: '',
  });
  const [resetData, setResetData] = useState({
    tenantSlug: '',
    email: '',
    token: '',
    newPassword: '',
  });
  const [theme, setTheme] = useState<'espresso' | 'sage' | 'obsidian' | 'emerald'>('espresso');
  const [view, setView] = useState<View>('pos');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [catalog, setCatalog] = useState<Category[]>([]);
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [inventoryRecipes, setInventoryRecipes] = useState<InventoryRecipe[]>([]);
  const [editingInventoryRecipeId, setEditingInventoryRecipeId] = useState('');
  const [recipeStock, setRecipeStock] = useState<Stock | null>(null);
  const [inventoryRecipeDraft, setInventoryRecipeDraft] = useState({
    name: '',
    outputIngredientId: '',
    outputQuantity: '1',
    deductMode: 'auto_on_sale' as 'auto_on_sale' | 'hybrid' | 'manual_prep',
  });
  const [inventoryRecipeRows, setInventoryRecipeRows] = useState<
    { ingredientId: string; quantity: string }[]
  >([{ ingredientId: '', quantity: '1' }]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [cashSession, setCashSession] = useState<CashSession | null>(null);
  const [cashHistory, setCashHistory] = useState<ClosedCashSession[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [cashReceived, setCashReceived] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'transfer' | 'mixed'>('cash');
  const [tipPercent, setTipPercent] = useState<'0' | '10' | '15' | '20' | 'custom'>('0');
  const [customTip, setCustomTip] = useState('');
  const [mixedCash, setMixedCash] = useState('');
  const [mixedCard, setMixedCard] = useState('');
  const [mixedTransfer, setMixedTransfer] = useState('');
  const [splitPeople, setSplitPeople] = useState(1);
  const [splitOrderTarget, setSplitOrderTarget] = useState<Order | null>(null);
  const [splitSelectedIds, setSplitSelectedIds] = useState<string[]>([]);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [closeSummary, setCloseSummary] = useState<CloseSummary | null>(null);
  const [recentSales, setRecentSales] = useState<RecentSale[]>([]);
  const [salesSummary, setSalesSummary] = useState<SalesSummary | null>(null);
  const [reports, setReports] = useState<ReportsOverview | null>(null);
  const [reportFrom, setReportFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return date.toISOString().slice(0, 10);
  });
  const [reportTo, setReportTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportSalesHistory, setReportSalesHistory] = useState<RecentSale[]>([]);
  const [reportPeriodTab, setReportPeriodTab] = useState<'daily' | 'weekly' | 'monthly' | 'tickets'>('daily');
  const [reportPreset, setReportPreset] = useState<string>('30d');
  const [ticketSearch, setTicketSearch] = useState('');
  const [dailySalesSearch, setDailySalesSearch] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [showCourtesyModal, setShowCourtesyModal] = useState(false);
  const [recipeRows, setRecipeRows] = useState<RecipeRow[]>([{ ingredientId: '', quantity: 1 }]);
  const [modifierGroups, setModifierGroups] = useState([blankModifierGroup()]);
  const [editingStock, setEditingStock] = useState<Stock | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [productDraft, setProductDraft] = useState({
    categoryId: '',
    name: '',
    description: '',
    price: '',
  });
  const [posSearch, setPosSearch] = useState('');
  const [showDailySales, setShowDailySales] = useState(false);
  const [ticketFormat, setTicketFormat] = useState<'thermal' | 'sheet'>('thermal');
  const [ticketSettings, setTicketSettings] = useState<TicketSettings>(DEFAULT_TICKET_SETTINGS);
  const [inventorySubView, setInventorySubView] = useState<'stocks' | 'valuation' | 'labels'>('stocks');
  const [labelItemName, setLabelItemName] = useState('');
  const [labelPrepAt, setLabelPrepAt] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [labelExpAt, setLabelExpAt] = useState(() => {
    const d = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [labelStorage, setLabelStorage] = useState('Refrigeración (2°C - 4°C)');
  const [labelAuthor, setLabelAuthor] = useState('');
  const [labelQuantity, setLabelQuantity] = useState(1);
  const [labelFormat, setLabelFormat] = useState<'thermal' | 'sheet'>('thermal');
  const [printCorteZ, setPrintCorteZ] = useState<ClosedCashSession | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState('');
  const [catalogViewMode, setCatalogViewMode] = useState<'list' | 'builder'>('list');
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryStockFilter, setInventoryStockFilter] = useState<'all' | 'low' | 'ok'>('all');
  const [quickRestockStock, setQuickRestockStock] = useState<Stock | null>(null);
  const [quickRestockAmount, setQuickRestockAmount] = useState('');
  const [quickRestockCost, setQuickRestockCost] = useState('');
  const [mermaStock, setMermaStock] = useState<Stock | null>(null);
  const [mermaQuantity, setMermaQuantity] = useState('');
  const [mermaReason, setMermaReason] = useState('Caducidad');
  const [cashMovementType, setCashMovementType] = useState<'out' | 'in'>('out');
  const [cashMovementAmount, setCashMovementAmount] = useState('');
  const [cashMovementReason, setCashMovementReason] = useState('');
  const [setupTab, setSetupTab] = useState<'ticket' | 'branches' | 'appearance' | 'ingredients' | 'employees'>('ticket');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [showPinSwitchModal, setShowPinSwitchModal] = useState(false);
  const [pinSwitchInput, setPinSwitchInput] = useState('');
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);

  // ── COMANDAS Y MESAS (Fase 2) ─────────────────────────────
  const [posMode, setPosMode] = useState<'counter' | 'tables'>('counter');
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [newOrderTableName, setNewOrderTableName] = useState('');
  const [newOrderCustomerName, setNewOrderCustomerName] = useState('');
  const [newOrderNotes, setNewOrderNotes] = useState('');
  const [preTicketOrder, setPreTicketOrder] = useState<Order | null>(null);
  const [orderToCharge, setOrderToCharge] = useState<Order | null>(null);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('coffeeos_theme') as 'espresso' | 'sage' | 'obsidian' | 'emerald';
      if (savedTheme) {
        setTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
      } else {
        document.documentElement.setAttribute('data-theme', 'espresso');
      }
    } catch {}
  }, []);

  function changeTheme(newTheme: 'espresso' | 'sage' | 'obsidian' | 'emerald') {
    setTheme(newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    try {
      localStorage.setItem('coffeeos_theme', newTheme);
    } catch {}
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem('coffeeos_ticket_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        setTicketSettings((prev) => ({
          ...prev,
          ...parsed,
          showTax: parsed.taxConfigured ? Boolean(parsed.showTax) : true,
          taxRate: parsed.taxRate ?? 16,
          taxIncluded: parsed.taxIncluded ?? true,
        }));
        if (parsed.defaultFormat) setTicketFormat(parsed.defaultFormat);
      }
    } catch {}
  }, []);

  function saveTicketSettings(updated: Partial<TicketSettings>) {
    const next = { ...ticketSettings, ...updated, taxConfigured: true };
    setTicketSettings(next);
    try {
      localStorage.setItem('coffeeos_ticket_settings', JSON.stringify(next));
    } catch {}
    setNotice({ type: 'success', text: 'Preferencias guardadas correctamente.' });
  }

  const payload = useMemo(
    () => (session ? decodeToken(session.accessToken) : null),
    [session],
  );
  const permissions = useMemo(
    () => payload?.permissions ?? [],
    [payload],
  );
  const can = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions],
  );

  const persistSession = useCallback((next: Session | null) => {
    setSession(next);
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  }, []);

  useEffect(() => {
    const restore = window.setTimeout(() => {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved) {
        try {
          setSession(JSON.parse(saved) as Session);
        } catch {
          localStorage.removeItem(SESSION_KEY);
        }
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(restore);
  }, []);

  const publicRequest = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const response = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(messageOf(body));
    return body as T;
  }, []);

  const apiRequest = useCallback(async <T,>(path: string, init?: RequestInit) => {
    if (!session) throw new Error('No hay una sesión activa');
    const send = (token: string) =>
      fetch(`/api/v1${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(init?.headers ?? {}),
        },
      });
    let response = await send(session.accessToken);
    const isPinCheck = path.startsWith('/auth/switch-pin') || path.startsWith('/auth/verify-pin');
    if (response.status === 401 && !isPinCheck && session.refreshToken) {
      if (!refreshPromise.current) {
        refreshPromise.current = (async () => {
          const refreshedResponse = await fetch('/api/v1/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: session.refreshToken }),
          });
          if (!refreshedResponse.ok) {
            throw new Error('Tu sesión venció. Inicia sesión nuevamente.');
          }
          return refreshedResponse.json() as Promise<
            Pick<Session, 'accessToken' | 'refreshToken'>
          >;
        })().finally(() => {
          refreshPromise.current = null;
        });
      }

      try {
        const refreshed = await refreshPromise.current;
        persistSession({ ...session, ...refreshed });
        response = await send(refreshed.accessToken);
      } catch {
        // El refresh token puede expirar, revocarse o quedar invalidado
        // después de una rotación de JWT_SECRET. Se borran únicamente los
        // tokens locales; los datos del negocio permanecen en el servidor.
        persistSession(null);
        throw new Error('Tu sesión venció. Inicia sesión nuevamente.');
      }
    }
    const body = await response.json().catch(() => null);
    if (response.status === 401) {
      if (!isPinCheck) {
        persistSession(null);
      }
      throw new Error(messageOf(body) || 'Tu sesión venció. Inicia sesión nuevamente.');
    }
    if (!response.ok) throw new Error(messageOf(body));
    return body as T;
  }, [persistSession, session]);

  const run = useCallback(async (action: () => Promise<void>, success?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ type: 'success', text: success });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Ocurrió un error',
      });
    } finally {
      setBusy(false);
    }
  }, []);

  const loadCompanies = useCallback(async () => {
    if (!session) return;
    const result = await apiRequest<Company[]>('/organization/companies');
    setCompanies(result);
    setCompanyId((current) => current || result[0]?.id || '');
  }, [apiRequest, session]);

  const loadCatalog = useCallback(async () => {
    if (!session || !can('sales.create')) return;
    const result = await apiRequest<Category[]>('/catalog');
    setCatalog(result);
    setCategoryFilter((current) => current || result[0]?.id || '');
    setProductDraft((current) => ({
      ...current,
      categoryId: current.categoryId || result[0]?.id || '',
    }));
  }, [apiRequest, can, session]);

  const loadStocks = useCallback(async () => {
    if (!branchId || !can('inventory.manage')) return;
    const [stockResult, recipeResult] = await Promise.all([
      apiRequest<Stock[]>(`/inventory?branchId=${branchId}`),
      apiRequest<InventoryRecipe[]>('/inventory/recipes'),
    ]);
    setStocks(stockResult);
    setInventoryRecipes(recipeResult);
  }, [apiRequest, branchId, can]);

  const loadInventoryMovements = useCallback(async () => {
    if (!branchId || !can('inventory.manage')) return;
    setInventoryMovements(
      await apiRequest<InventoryMovement[]>(`/inventory/movements?branchId=${branchId}`),
    );
  }, [apiRequest, branchId, can]);

  const loadCash = useCallback(async () => {
    if (!terminalId || !can('cash.manage')) return;
    setCashSession(
      await apiRequest<CashSession | null>(`/cash/current?terminalId=${terminalId}`),
    );
  }, [apiRequest, can, terminalId]);

  const loadCashHistory = useCallback(async () => {
    if (!can('cash.manage')) return;
    setCashHistory(
      await apiRequest<ClosedCashSession[]>(
        `/cash/history${branchId ? `?branchId=${branchId}` : ''}`,
      ),
    );
  }, [apiRequest, branchId, can]);

  const loadSales = useCallback(async () => {
    if (!cashSession?.id || !can('sales.create')) {
      setRecentSales([]);
      setSalesSummary(null);
      return;
    }
    const [recent, summary] = await Promise.all([
      apiRequest<RecentSale[]>(`/sales?cashSessionId=${cashSession.id}`),
      apiRequest<SalesSummary>(`/sales/summary?cashSessionId=${cashSession.id}`),
    ]);
    setRecentSales(recent);
    setSalesSummary(summary);
  }, [apiRequest, can, cashSession]);

  const loadReports = useCallback(async (overrideFrom?: string, overrideTo?: string) => {
    if (!session || !can('sales.create')) {
      setReports(null);
      setReportSalesHistory([]);
      return;
    }
    const params = new URLSearchParams();
    const fromVal = overrideFrom ?? reportFrom;
    const toVal = overrideTo ?? reportTo;
    if (fromVal) params.set('from', fromVal);
    if (toVal) params.set('to', toVal);
    if (branchId) params.set('branchId', branchId);
    const qs = params.toString();
    const [overview, history] = await Promise.all([
      apiRequest<ReportsOverview>(`/reports/overview?${qs}`),
      apiRequest<RecentSale[]>(`/reports/sales-history?${qs}`),
    ]);
    setReports(overview);
    setReportSalesHistory(history);
  }, [apiRequest, branchId, can, reportFrom, reportTo, session]);

  function selectReportPreset(preset: 'today' | 'week' | 'month' | 'prevMonth' | '90d' | 'year') {
    const now = new Date();
    const toIso = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    let fromDate = new Date(now);
    let toDate = new Date(now);
    if (preset === 'today') {
      fromDate = new Date(now);
    } else if (preset === 'week') {
      const day = now.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      fromDate.setDate(now.getDate() + diff);
    } else if (preset === 'month') {
      fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (preset === 'prevMonth') {
      fromDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      toDate = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (preset === '90d') {
      fromDate.setDate(now.getDate() - 89);
    } else if (preset === 'year') {
      fromDate = new Date(now.getFullYear(), 0, 1);
    }
    const nextFrom = toIso(fromDate);
    const nextTo = toIso(toDate);
    setReportPreset(preset);
    setReportFrom(nextFrom);
    setReportTo(nextTo);
    void run(() => loadReports(nextFrom, nextTo));
  }

  // ── COMANDAS: cargar y polling ───────────────────────────
  const loadOrders = useCallback(async () => {
    if (!branchId || !session) {
      setOrders([]);
      return;
    }
    const result = await apiRequest<Order[]>(`/sales/orders?branchId=${branchId}`);
    setOrders(result);
  }, [apiRequest, branchId, session]);

  const syncHandlersRef = useRef({
    loadOrders,
    loadCash,
    loadSales,
    loadStocks,
    loadCatalog,
  });
  useEffect(() => {
    syncHandlersRef.current = {
      loadOrders,
      loadCash,
      loadSales,
      loadStocks,
      loadCatalog,
    };
  }, [loadOrders, loadCash, loadSales, loadStocks, loadCatalog]);

  const isAuthenticated = Boolean(session);
  useEffect(() => {
    if (!branchId || !isAuthenticated) return;
    const syncLive = () => {
      if (document.visibilityState === 'hidden') return;
      void syncHandlersRef.current.loadOrders().catch(() => {});
      if (terminalId) void syncHandlersRef.current.loadCash().catch(() => {});
      void syncHandlersRef.current.loadSales().catch(() => {});
    };
    syncLive();
    const interval = window.setInterval(syncLive, 20000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      syncLive();
      void syncHandlersRef.current.loadStocks().catch(() => {});
      void syncHandlersRef.current.loadCatalog().catch(() => {});
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [branchId, terminalId, isAuthenticated]);

  function exportReportCsv() {
    if (!reports) return;
    const rows = [
      ['Sección', 'Nombre', 'Categoría', 'Unidades', 'Ingresos', 'Costo', 'Utilidad', 'Margen'],
      ...reports.products.map((product) => [
        'Producto',
        product.name,
        product.category,
        String(product.units),
        product.revenue,
        product.cost,
        product.profit,
        product.margin,
      ]),
      ...reports.categories.map((category) => [
        'Categoría',
        category.name,
        '',
        String(category.units),
        category.revenue,
        category.cost,
        category.profit,
        category.margin,
      ]),
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `coffeeos-reporte-${reportFrom}-${reportTo}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (!session) return;
    const load = window.setTimeout(() => {
      void Promise.all([loadCompanies(), loadCatalog()]);
    }, 0);
    return () => window.clearTimeout(load);
  }, [session, loadCompanies, loadCatalog]);

  useEffect(() => {
    const load = window.setTimeout(() => {
      if (!companyId || !session) {
        setBranches([]);
        return;
      }
      void apiRequest<Branch[]>(`/organization/companies/${companyId}/branches`)
        .then((result) => {
          setBranches(result);
          setBranchId((current) =>
            result.some((branch) => branch.id === current) ? current : result[0]?.id || '',
          );
        })
        .catch((error) =>
          setNotice({
            type: 'error',
            text: error instanceof Error ? error.message : 'No se pudieron cargar las sucursales',
          }),
        );
    }, 0);
    return () => window.clearTimeout(load);
  }, [apiRequest, companyId, session]);

  useEffect(() => {
    const load = window.setTimeout(() => {
      if (!branchId || !session) {
        setTerminals([]);
        setStocks([]);
        return;
      }
      void Promise.all([
        apiRequest<Terminal[]>(`/organization/branches/${branchId}/terminals`).then((result) => {
          setTerminals(result);
          setTerminalId((current) =>
            result.some((terminal) => terminal.id === current) ? current : result[0]?.id || '',
          );
        }),
        loadStocks(),
        loadInventoryMovements(),
      ]).catch((error) =>
        setNotice({ type: 'error', text: error instanceof Error ? error.message : 'No se pudieron cargar los datos' }),
      );
    }, 0);
    return () => window.clearTimeout(load);
  }, [apiRequest, branchId, loadInventoryMovements, loadStocks, session]);

  useEffect(() => {
    const load = window.setTimeout(() => {
      if (terminalId) void loadCash();
    }, 0);
    return () => window.clearTimeout(load);
  }, [terminalId, loadCash]);

  useEffect(() => {
    const load = window.setTimeout(() => {
      void loadCashHistory().catch((error) =>
        setNotice({
          type: 'error',
          text: error instanceof Error ? error.message : 'No se pudo cargar el historial de caja',
        }),
      );
    }, 0);
    return () => window.clearTimeout(load);
  }, [loadCashHistory]);

  useEffect(() => {
    const load = window.setTimeout(() => {
      void loadSales().catch((error) =>
        setNotice({
          type: 'error',
          text: error instanceof Error ? error.message : 'No se pudieron cargar las ventas',
        }),
      );
    }, 0);
    return () => window.clearTimeout(load);
  }, [loadSales]);

  useEffect(() => {
    if (view !== 'reports') return;
    const load = window.setTimeout(() => {
      void loadReports().catch((error) =>
        setNotice({
          type: 'error',
          text: error instanceof Error ? error.message : 'No se pudieron cargar los reportes',
        }),
      );
    }, 0);
    return () => window.clearTimeout(load);
  }, [loadReports, view]);

  const loadEmployees = useCallback(async () => {
    if (!session || !can('users.manage')) {
      setEmployees([]);
      setRoles([]);
      return;
    }
    const [empList, roleList] = await Promise.all([
      apiRequest<Employee[]>('/users'),
      apiRequest<RoleOption[]>('/roles'),
    ]);
    setEmployees(empList);
    setRoles(roleList);
  }, [apiRequest, can, session]);

  useEffect(() => {
    if (view === 'setup' && setupTab === 'employees') {
      void loadEmployees().catch(() => {});
    }
  }, [view, setupTab, loadEmployees]);

  async function login(tenantSlug: string, email: string, password: string) {
    const cleanSlug = tenantSlug.trim();
    const result = await publicRequest<{
      accessToken: string;
      refreshToken: string;
      tenantSlug?: string;
      employeeName?: string;
      email?: string;
    }>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        ...(cleanSlug ? { tenantSlug: cleanSlug } : {}),
        email,
        password,
      }),
    });
    persistSession({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      tenantSlug: result.tenantSlug || cleanSlug || 'negocio',
      email: result.email || email,
      employeeName: result.employeeName,
    });
  }

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      await login(
        String(form.get('tenantSlug') || ''),
        String(form.get('email')),
        String(form.get('password')),
      );
    }, 'Bienvenido a CoffeeOS.');
  }

  function handlePinSwitchSubmit(event?: FormEvent) {
    if (event) event.preventDefault();
    if (!pinSwitchInput.trim() || !session) return;
    void run(async () => {
      const result = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        employeeName?: string;
        email?: string;
      }>('/auth/switch-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: pinSwitchInput.trim() }),
      });
      persistSession({
        ...session,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        email: result.email || session.email,
        employeeName: result.employeeName,
      });
      setShowPinSwitchModal(false);
      setPinSwitchInput('');
      setNotice({
        type: 'success',
        text: `Turno activo: ${result.employeeName || result.email || 'Empleado'}`,
      });
    }, '');
  }

  function handleCreateEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const formEl = event.currentTarget;
    void run(async () => {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({
          firstName: String(form.get('firstName')),
          lastName: String(form.get('lastName')),
          email: String(form.get('email')),
          roleId: String(form.get('roleId')),
          password: String(form.get('password')),
          pin: String(form.get('pin') || '').trim() || undefined,
        }),
      });
      formEl.reset();
      await loadEmployees();
    }, 'Empleado registrado y activo.');
  }

  function handleSaveEmployeeEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingEmployee) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password') || '').trim();
    const pin = String(form.get('pin') ?? '').trim();
    void run(async () => {
      await apiRequest(`/users/${editingEmployee.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: String(form.get('firstName')),
          lastName: String(form.get('lastName')),
          roleId: String(form.get('roleId')),
          status: String(form.get('status')) as 'active' | 'blocked',
          ...(password ? { password } : {}),
          pin,
        }),
      });
      setEditingEmployee(null);
      await loadEmployees();
    }, 'Empleado actualizado.');
  }

  function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tenantSlug = String(form.get('slug')).toLowerCase().trim().replace(/\s+/g, '-');
    const email = String(form.get('email'));
    const password = String(form.get('password'));
    void run(async () => {
      const result = await publicRequest<{
        verificationRequired: boolean;
        developmentCode?: string;
      }>('/v1/tenants', {
        method: 'POST',
        body: JSON.stringify({
          name: form.get('businessName'),
          slug: tenantSlug,
          plan: 'starter',
          owner: {
            email,
            password,
            firstName: form.get('firstName'),
            lastName: form.get('lastName'),
          },
        }),
      });
      setPendingVerification({
        tenantSlug,
        email,
        password,
        developmentCode: result.developmentCode ?? '',
      });
      setAuthMode('verify');
    }, 'Negocio creado. Revisa tu correo para obtener el código.');
  }

  function handleRecoverVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tenantSlug = String(form.get('tenantSlug'))
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-');
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));

    void run(async () => {
      const result = await publicRequest<{ developmentCode?: string }>(
        '/v1/auth/email/resend',
        {
          method: 'POST',
          body: JSON.stringify({ tenantSlug, email }),
        },
      );
      setPendingVerification({
        tenantSlug,
        email,
        password,
        developmentCode: result.developmentCode ?? '',
      });
      setAuthMode('verify');
    }, 'Código reenviado. Revisa tu correo.');
  }

  function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      await publicRequest('/v1/auth/email/verify', {
        method: 'POST',
        body: JSON.stringify({
          tenantSlug: pendingVerification.tenantSlug,
          email: pendingVerification.email,
          code: form.get('code'),
        }),
      });
      await login(
        pendingVerification.tenantSlug,
        pendingVerification.email,
        pendingVerification.password,
      );
    }, 'Correo verificado. Tu negocio ya está activo.');
  }

  function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tenantSlug = String(form.get('tenantSlug')).trim().toLowerCase();
    const email = String(form.get('email')).trim();
    void run(async () => {
      const result = await publicRequest<{ requested?: boolean; resetToken?: string }>(
        '/v1/auth/password/recovery',
        {
          method: 'POST',
          body: JSON.stringify({ tenantSlug, email }),
        },
      );
      setResetData((c) => ({
        ...c,
        tenantSlug,
        email,
        token: result?.resetToken ?? '',
      }));
      setAuthMode('reset-password');
    }, 'Instrucciones enviadas. Ingresa el código o token de restablecimiento.');
  }

  function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const token = String(form.get('token')).trim();
    const newPassword = String(form.get('newPassword'));
    void run(async () => {
      await publicRequest('/v1/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setAuthMode('login');
      setNotice({
        type: 'success',
        text: 'Contraseña actualizada. Inicia sesión con tu nueva contraseña.',
      });
    });
  }

  async function handleLocalQuickLogin() {
    void run(async () => {
      const demoSlug = 'cafeteria-demo';
      const demoEmail = 'admin@coffeeos.local';
      const demoPass = 'Password123!';
      try {
        await login(demoSlug, demoEmail, demoPass);
      } catch {
        const reg = await publicRequest<{ developmentCode?: string }>('/v1/tenants', {
          method: 'POST',
          body: JSON.stringify({
            name: 'Cafetería Demo Local',
            slug: demoSlug,
            plan: 'starter',
            owner: {
              email: demoEmail,
              password: demoPass,
              firstName: 'Administrador',
              lastName: 'Local',
            },
          }),
        });
        if (reg?.developmentCode) {
          await publicRequest('/v1/auth/email/verify', {
            method: 'POST',
            body: JSON.stringify({
              tenantSlug: demoSlug,
              email: demoEmail,
              code: reg.developmentCode,
            }),
          });
        }
        await login(demoSlug, demoEmail, demoPass);
      }
    }, 'Sesión local de prueba iniciada.');
  }

  function logout() {
    void apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    persistSession(null);
    setCompanies([]);
    setBranches([]);
    setTerminals([]);
    setCatalog([]);
    setStocks([]);
    setCart([]);
    setCashSession(null);
  }

  function submitCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    void run(async () => {
      const company = await apiRequest<Company>('/organization/companies', {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), currency: 'MXN' }),
      });
      setCompanies((current) => [...current, company]);
      setCompanyId(company.id);
      setBranches([]);
      setBranchId('');
      setTerminals([]);
      setTerminalId('');
      formElement.reset();
    }, 'Empresa creada.');
  }

  function submitBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    void run(async () => {
      const branch = await apiRequest<Branch>(
        `/organization/companies/${companyId}/branches`,
        {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), address: form.get('address') }),
        },
      );
      setBranches((current) => [...current, branch]);
      setBranchId(branch.id);
      setTerminals([]);
      setTerminalId('');
      formElement.reset();
    }, 'Sucursal creada.');
  }

  function submitTerminal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    void run(async () => {
      const terminal = await apiRequest<Terminal>(
        `/organization/branches/${branchId}/terminals`,
        {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), code: form.get('code') }),
        },
      );
      setTerminals((current) => [...current, terminal]);
      setTerminalId(terminal.id);
      formElement.reset();
    }, 'Terminal creada.');
  }

  function submitIngredient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    void run(async () => {
      const stock = await apiRequest<Stock>('/inventory/ingredients', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          name: form.get('name'),
          unit: form.get('unit'),
          quantity: Number(form.get('quantity')),
          minQuantity: Number(form.get('minQuantity')),
          initialUnitCost: Number(form.get('initialUnitCost') || 0),
        }),
      });
      setStocks((current) =>
        [...current, stock].sort((a, b) =>
          a.ingredient.name.localeCompare(b.ingredient.name, 'es'),
        ),
      );
      formElement.reset();
    }, 'Ingrediente agregado al inventario.');
  }

  function resetInventoryRecipeEditor() {
    setEditingInventoryRecipeId('');
    setRecipeStock(null);
    setInventoryRecipeDraft({
      name: '',
      outputIngredientId: '',
      outputQuantity: '1',
      deductMode: 'auto_on_sale',
    });
    setInventoryRecipeRows([{ ingredientId: '', quantity: '1' }]);
  }

  function openIngredientRecipe(stock: Stock) {
    setRecipeStock(stock);
    const existing = inventoryRecipes.find(
      (r) => r.outputIngredient.id === stock.ingredient.id,
    );
    if (existing) {
      setEditingInventoryRecipeId(existing.id);
      setInventoryRecipeDraft({
        name: existing.name || stock.ingredient.name,
        outputIngredientId: stock.ingredient.id,
        outputQuantity: String(existing.outputQuantity),
        deductMode: existing.deductMode || 'auto_on_sale',
      });
      setInventoryRecipeRows(
        existing.items.map((item) => ({
          ingredientId: item.ingredientId,
          quantity: String(item.quantity),
        })),
      );
    } else {
      setEditingInventoryRecipeId('');
      setInventoryRecipeDraft({
        name: `Receta de ${stock.ingredient.name}`,
        outputIngredientId: stock.ingredient.id,
        outputQuantity: '1',
        deductMode: 'auto_on_sale',
      });
      setInventoryRecipeRows([{ ingredientId: '', quantity: '1' }]);
    }
  }

  function submitInventoryRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validItems = inventoryRecipeRows
      .filter((row) => row.ingredientId && Number(row.quantity) > 0)
      .map((row) => ({
        ingredientId: row.ingredientId,
        quantity: Number(row.quantity),
      }));
    if (
      !inventoryRecipeDraft.outputIngredientId ||
      Number(inventoryRecipeDraft.outputQuantity) <= 0 ||
      validItems.length === 0
    ) {
      setNotice({
        type: 'error',
        text: 'Completa al menos un ingrediente y su cantidad consumida.',
      });
      return;
    }

    void run(async () => {
      await apiRequest('/inventory/recipes', {
        method: 'POST',
        body: JSON.stringify({
          name: inventoryRecipeDraft.name.trim() || undefined,
          outputIngredientId: inventoryRecipeDraft.outputIngredientId,
          outputQuantity: Number(inventoryRecipeDraft.outputQuantity),
          deductMode: inventoryRecipeDraft.deductMode,
          items: validItems,
        }),
      });
      resetInventoryRecipeEditor();
      setInventoryRecipes(await apiRequest<InventoryRecipe[]>('/inventory/recipes'));
    }, 'Receta del ingrediente guardada exitosamente.');
  }

  function deleteInventoryRecipe(recipe: InventoryRecipe) {
    if (!window.confirm(`¿Quieres eliminar la receta del ingrediente "${recipe.outputIngredient.name}"?`)) return;
    void run(async () => {
      await apiRequest(`/inventory/recipes/${recipe.id}`, {
        method: 'DELETE',
      });
      resetInventoryRecipeEditor();
      setInventoryRecipes((current) =>
        current.filter((item) => item.id !== recipe.id),
      );
    }, 'Receta eliminada.');
  }

  function executeInventoryRecipe(recipe: InventoryRecipe) {
    const value = window.prompt(
      `¿Cuántas unidades de ${recipe.outputIngredient.name} (${recipe.outputIngredient.unit}) preparaste?\nEl sistema descontará automáticamente los insumos consumidos.`,
      Number(recipe.outputQuantity).toString(),
    );
    if (value === null) return;
    const units = Number(value);
    if (!Number.isFinite(units) || units <= 0) {
      setNotice({ type: 'error', text: 'Escribe una cantidad mayor que cero.' });
      return;
    }
    const batches = units / Number(recipe.outputQuantity);
    void run(async () => {
      await apiRequest(`/inventory/recipes/${recipe.id}/execute`, {
        method: 'POST',
        body: JSON.stringify({ branchId, batches }),
      });
      await Promise.all([loadStocks(), loadInventoryMovements()]);
    }, `Preparación registrada: se sumaron ${units} ${recipe.outputIngredient.unit} de ${recipe.outputIngredient.name}.`);
  }

  function restock(stock: Stock) {
    const amount = window.prompt(`¿Cuánto deseas agregar de ${stock.ingredient.name} (${stock.ingredient.unit})?`);
    if (!amount) return;
    const unitCost = window.prompt(
      `¿Cuál es el costo por ${stock.ingredient.unit} de esta entrada?`,
      Number(stock.averageUnitCost || 0).toFixed(2),
    );
    if (unitCost === null) return;
    void run(async () => {
      const updated = await apiRequest<Stock>(
        `/inventory/stocks/${stock.id}/restock`,
        {
        method: 'POST',
        body: JSON.stringify({
          quantity: Number(amount),
          unitCost: Number(unitCost),
          note: 'Reposición manual',
        }),
        },
      );
      setStocks((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      await loadInventoryMovements();
    }, 'Entrada registrada.');
  }

  function registerInventoryMovement(stock: Stock, type: 'salida' | 'ajuste') {
    const amount = window.prompt(
      type === 'salida'
        ? `¿Cuánto deseas retirar de ${stock.ingredient.name} (${stock.ingredient.unit})?`
        : `¿Cuánto deseas agregar como ajuste a ${stock.ingredient.name} (${stock.ingredient.unit})?`,
    );
    if (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return;
    const reason = window.prompt('Motivo del movimiento (opcional):') || undefined;
    void run(async () => {
      await apiRequest(`/inventory/stocks/${stock.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          quantity: Number(amount),
          reason,
        }),
      });
      await Promise.all([loadStocks(), loadInventoryMovements()]);
    }, type === 'salida' ? 'Salida registrada.' : 'Ajuste registrado.');
  }

  function submitIngredientEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingStock) return;
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const updated = await apiRequest<Stock>(
        `/inventory/stocks/${editingStock.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: form.get('name'),
            unit: form.get('unit'),
            quantity: Number(form.get('quantity')),
            minQuantity: Number(form.get('minQuantity')),
          }),
        },
      );
      setStocks((current) =>
        current
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) =>
            a.ingredient.name.localeCompare(b.ingredient.name, 'es'),
          ),
      );
      setCatalog((current) =>
        current.map((category) => ({
          ...category,
          products: category.products.map((product) => ({
            ...product,
            ingredients: product.ingredients.map((recipe) =>
              recipe.ingredientId === updated.ingredient.id
                ? { ...recipe, ingredient: updated.ingredient }
                : recipe,
            ),
            modifierGroups: product.modifierGroups.map((group) => ({
              ...group,
              options: group.options.map((option) => ({
                ...option,
                ingredients: option.ingredients.map((recipe) =>
                  recipe.ingredientId === updated.ingredient.id
                    ? { ...recipe, ingredient: updated.ingredient }
                    : recipe,
                ),
              })),
            })),
          })),
        })),
      );
      setEditingStock(null);
    }, 'Ingrediente actualizado correctamente.');
  }

  function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    void run(async () => {
      const category = await apiRequest<Omit<Category, 'products'>>(
        '/catalog/categories',
        {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), color: form.get('color') }),
        },
      );
      setCatalog((current) => [...current, { ...category, products: [] }]);
      setCategoryFilter(category.id);
      setProductDraft((current) => ({ ...current, categoryId: category.id }));
      formElement.reset();
    }, 'Categoría creada.');
  }

  function handleSaveCategoryEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingCategory) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') || '').trim();
    const color = String(form.get('color') || '#C87B45');
    void run(async () => {
      const updated = await apiRequest<Category>(`/catalog/categories/${editingCategory.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, color }),
      });
      setCatalog((current) =>
        current.map((cat) => (cat.id === editingCategory.id ? { ...cat, name: updated.name, color: updated.color } : cat)),
      );
      setEditingCategory(null);
    }, 'Categoría actualizada.');
  }

  function handleDeleteCategory(category: Category) {
    void run(async () => {
      await apiRequest(`/catalog/categories/${category.id}`, {
        method: 'DELETE',
      });
      setCatalog((current) => current.filter((cat) => cat.id !== category.id));
      setCategoryToDelete(null);
      if (categoryFilter === category.id) setCategoryFilter('');
      if (catalogCategoryFilter === category.id) setCatalogCategoryFilter('');
    }, `Categoría "${category.name}" eliminada.`);
  }

  function handleMoveCategory(categoryId: string, direction: 'prev' | 'next') {
    const index = catalog.findIndex((c) => c.id === categoryId);
    if (index === -1) return;
    const targetIndex = direction === 'prev' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= catalog.length) return;

    const newCatalog = [...catalog];
    const [moved] = newCatalog.splice(index, 1);
    newCatalog.splice(targetIndex, 0, moved);

    const items = newCatalog.map((cat, idx) => ({ id: cat.id, sortOrder: idx }));
    setCatalog(newCatalog);

    void run(async () => {
      await apiRequest('/catalog/categories/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ items }),
      });
    }, 'Orden de categorías guardado.');
  }

  function handleQuickRestock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quickRestockStock) return;
    const amount = Number(quickRestockAmount);
    const unitCost = Number(quickRestockCost || quickRestockStock.averageUnitCost || 0);
    if (!amount || amount <= 0) return;

    void run(async () => {
      const updated = await apiRequest<Stock>(
        `/inventory/stocks/${quickRestockStock.id}/restock`,
        {
          method: 'POST',
          body: JSON.stringify({
            quantity: amount,
            unitCost,
          }),
        },
      );
      setStocks((current) =>
        current.map((item) => (item.id === quickRestockStock.id ? updated : item)),
      );
      setQuickRestockStock(null);
      setQuickRestockAmount('');
      setQuickRestockCost('');
      await loadInventoryMovements();
    }, `Entrada registrada: se sumaron ${amount} ${quickRestockStock.ingredient.unit} de ${quickRestockStock.ingredient.name}.`);
  }

  function updateRecipe(index: number, field: 'ingredientId' | 'quantity', value: string | number) {
    setRecipeRows((rows) => rows.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [field]: value } : row,
    ));
  }

  function updateGroup(index: number, field: string, value: string | number | boolean) {
    setModifierGroups((groups) => groups.map((group, groupIndex) =>
      groupIndex === index ? { ...group, [field]: value } : group,
    ));
  }

  function updateOption(groupIndex: number, optionIndex: number, field: string, value: string | number) {
    setModifierGroups((groups) => groups.map((group, currentGroupIndex) =>
      currentGroupIndex === groupIndex
        ? {
            ...group,
            options: group.options.map((option, currentOptionIndex) =>
              currentOptionIndex === optionIndex ? { ...option, [field]: value } : option,
            ),
          }
        : group,
    ));
  }

  function removeOption(groupIndex: number, optionIndex: number) {
    setModifierGroups((groups) =>
      groups.map((group, currentGroupIndex) =>
        currentGroupIndex === groupIndex
          ? {
              ...group,
              options: group.options.filter(
                (_, currentOptionIndex) => currentOptionIndex !== optionIndex,
              ),
            }
          : group,
      ),
    );
  }

  function productDefinitionError() {
    const recipeIds = recipeRows
      .filter((row) => row.ingredientId && Number(row.quantity) > 0)
      .map((row) => row.ingredientId);
    if (new Set(recipeIds).size !== recipeIds.length) {
      return 'La receta base no puede repetir el mismo ingrediente.';
    }

    const activeGroups = modifierGroups.filter(
      (group) => group.name.trim() && group.options.some((option) => option.name.trim()),
    );
    const groupNames = activeGroups.map((group) =>
      group.name.trim().toLocaleLowerCase('es'),
    );
    if (new Set(groupNames).size !== groupNames.length) {
      return 'No puedes repetir el nombre de un grupo de opciones.';
    }

    for (const group of activeGroups) {
      const activeOptions = group.options.filter((option) => option.name.trim());
      const optionNames = activeOptions.map((option) =>
        option.name.trim().toLocaleLowerCase('es'),
      );
      if (new Set(optionNames).size !== optionNames.length) {
        return `El grupo "${group.name}" tiene opciones repetidas.`;
      }
      const maximum = Math.max(1, Number(group.maxSelections) || 1);
      if (maximum > activeOptions.length) {
        return `El máximo de "${group.name}" no puede superar sus ${activeOptions.length} opciones.`;
      }
    }

    return null;
  }

  function resetProductEditor(categoryId = categoryFilter) {
    setEditingProduct(null);
    setProductDraft({
      categoryId,
      name: '',
      description: '',
      price: '',
    });
    setRecipeRows([{ ingredientId: '', quantity: 1 }]);
    setModifierGroups([blankModifierGroup()]);
    setCatalogViewMode('list');
  }

  function beginEditProduct(categoryId: string, product: Product) {
    setEditingProduct(product);
    setCatalogViewMode('builder');
    setProductDraft({
      categoryId,
      name: product.name,
      description: product.description ?? '',
      price: String(product.price),
    });
    setRecipeRows(
      product.ingredients.length
        ? product.ingredients.map((recipe) => ({
            ingredientId: recipe.ingredientId,
            quantity: Number(recipe.quantity),
          }))
        : [{ ingredientId: '', quantity: 1 }],
    );
    setModifierGroups(
      product.modifierGroups.length
        ? product.modifierGroups.map((group) => ({
            id: group.id,
            name: group.name,
            required: group.required,
            minSelections: group.minSelections,
            maxSelections: Math.max(1, group.maxSelections),
            options: group.options.map((option) => ({
              id: option.id,
              name: option.name,
              priceDelta: Number(option.priceDelta),
              ingredientId: option.ingredients[0]?.ingredientId ?? '',
              quantity: Number(option.ingredients[0]?.quantity ?? 0),
            })),
          }))
        : [blankModifierGroup()],
    );
    document
      .querySelector('.product-builder')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const definitionError = productDefinitionError();
    if (definitionError) {
      setNotice({ type: 'error', text: definitionError });
      return;
    }
    const categoryId = productDraft.categoryId;
    const cleanRecipes = recipeRows.filter((row) => row.ingredientId && Number(row.quantity) > 0);
    const cleanGroups = modifierGroups
      .filter((group) => group.name && group.options.some((option) => option.name))
      .map((group) => ({
        ...(group.id ? { id: group.id } : {}),
        name: group.name,
        required: group.required,
        minSelections: group.required ? Math.max(1, Number(group.minSelections)) : Number(group.minSelections),
        maxSelections: Math.max(1, Number(group.maxSelections) || 1),
        options: group.options.filter((option) => option.name).map((option) => ({
          ...(option.id ? { id: option.id } : {}),
          name: option.name,
          priceDelta: Number(option.priceDelta),
          ingredients: option.ingredientId && Number(option.quantity) > 0
            ? [{ ingredientId: option.ingredientId, quantity: Number(option.quantity) }]
            : [],
        })),
      }));
    void run(async () => {
      const product = await apiRequest<Product>(
        editingProduct
          ? `/catalog/products/${editingProduct.id}`
          : '/catalog/products',
        {
        method: editingProduct ? 'PATCH' : 'POST',
        body: JSON.stringify({
          categoryId,
          name: productDraft.name,
          description: productDraft.description,
          price: Number(productDraft.price),
          ingredients: cleanRecipes.map((row) => ({
            ingredientId: row.ingredientId,
            quantity: Number(row.quantity),
          })),
          modifierGroups: cleanGroups,
        }),
        },
      );
      setCatalog((current) =>
        current.map((category) => ({
          ...category,
          products: (
            category.id === categoryId
              ? [
                  ...category.products.filter(
                    (item) => item.id !== product.id,
                  ),
                  product,
                ]
              : category.products.filter((item) => item.id !== product.id)
          ).sort((a, b) => a.name.localeCompare(b.name, 'es')),
        })),
      );
      setCategoryFilter(categoryId);
      resetProductEditor(categoryId);
    }, editingProduct ? 'Producto y receta actualizados.' : 'Producto y receta creados.');
  }

  function confirmDeleteProduct() {
    if (!deletingProduct) return;
    const product = deletingProduct;
    void run(async () => {
      await apiRequest(`/catalog/products/${product.id}`, {
        method: 'DELETE',
      });
      setCatalog((current) =>
        current.map((category) => ({
          ...category,
          products: category.products.filter((item) => item.id !== product.id),
        })),
      );
      setCart((current) =>
        current.filter((line) => line.product.id !== product.id),
      );
      if (selectedProduct?.id === product.id) setSelectedProduct(null);
      setDeletingProduct(null);
      resetProductEditor();
    }, `Producto "${product.name}" eliminado del menú.`);
  }

  function beginAddProduct(product: Product) {
    if (product.modifierGroups.length === 0) {
      addToCart(product, [], 1);
      return;
    }
    setSelectedProduct(product);
    setSelectedOptions([]);
    setSelectedQuantity(1);
  }

  function toggleOption(group: ModifierGroup, optionId: string) {
    setSelectedOptions((current) => {
      const groupIds = new Set(group.options.map((option) => option.id));
      if (current.includes(optionId)) return current.filter((id) => id !== optionId);
      const maximum = Math.max(1, group.maxSelections || 1);
      if (maximum === 1) {
        return [...current.filter((id) => !groupIds.has(id)), optionId];
      }
      const selectedInGroup = current.filter((id) => groupIds.has(id)).length;
      if (selectedInGroup >= maximum) {
        setNotice({
          type: 'error',
          text: `Sólo puedes elegir ${maximum} opciones de ${group.name}.`,
        });
        return current;
      }
      return [...current, optionId];
    });
  }

  function addToCart(product: Product, optionIds: string[], quantity: number) {
    const options = product.modifierGroups.flatMap((group) =>
      group.options.filter((option) => optionIds.includes(option.id)),
    );
    const key = `${product.id}:${optionIds.slice().sort().join(',')}`;
    setCart((lines) => {
      const existing = lines.find((line) => line.key === key);
      return existing
        ? lines.map((line) => line.key === key ? { ...line, quantity: line.quantity + quantity } : line)
        : [...lines, { key, product, options, quantity }];
    });
    setSelectedProduct(null);
  }

  const cartItemsSubtotal = orderToCharge
    ? splitSelectedIds.length > 0 && splitOrderTarget?.id === orderToCharge.id
      ? orderToCharge.items
          .filter((item) => splitSelectedIds.includes(item.id))
          .reduce((sum, item) => sum + Number(item.subtotal), 0)
      : Number(orderToCharge.total)
    : cart.reduce((sum, line) => {
        if (line.isCourtesy) return sum;
        const extras = line.options.reduce((optionSum, option) => optionSum + Number(option.priceDelta), 0);
        return sum + (Number(line.product.price) + extras) * line.quantity;
      }, 0);

  const numericDiscountInput = Math.max(0, Number(discountValue) || 0);
  const cartDiscountAmount =
    numericDiscountInput > 0 && cartItemsSubtotal > 0
      ? discountType === 'percent'
        ? Math.min(cartItemsSubtotal, Number(((cartItemsSubtotal * Math.min(100, numericDiscountInput)) / 100).toFixed(2)))
        : Math.min(cartItemsSubtotal, Number(numericDiscountInput.toFixed(2)))
      : 0;
  const cartNetAfterDiscount = Math.max(0, Number((cartItemsSubtotal - cartDiscountAmount).toFixed(2)));
  const activeTaxRate = ticketSettings.showTax ? Math.min(100, Math.max(0, Number(ticketSettings.taxRate ?? 16))) : 0;
  const activeTaxIncluded = ticketSettings.taxIncluded ?? true;
  const cartSubtotalBeforeTax =
    activeTaxRate > 0
      ? activeTaxIncluded
        ? Number((cartNetAfterDiscount / (1 + activeTaxRate / 100)).toFixed(2))
        : cartNetAfterDiscount
      : cartNetAfterDiscount;
  const cartTaxAmount =
    activeTaxRate > 0
      ? activeTaxIncluded
        ? Number((cartNetAfterDiscount - cartSubtotalBeforeTax).toFixed(2))
        : Number(((cartSubtotalBeforeTax * activeTaxRate) / 100).toFixed(2))
      : 0;
  const cartTotal =
    activeTaxRate > 0 && !activeTaxIncluded
      ? Number((cartSubtotalBeforeTax + cartTaxAmount).toFixed(2))
      : cartNetAfterDiscount;

  const paymentTipAmount =
    tipPercent === '0'
      ? 0
      : tipPercent === 'custom'
        ? Math.max(0, Number(customTip) || 0)
        : Number(((cartTotal * Number(tipPercent)) / 100).toFixed(2));
  const paymentGrandTotal = Number((cartTotal + paymentTipAmount).toFixed(2));
  const mixedSum =
    (Math.max(0, Number(mixedCash) || 0)) +
    (Math.max(0, Number(mixedCard) || 0)) +
    (Math.max(0, Number(mixedTransfer) || 0));

  function resetPaymentModalState() {
    setPaymentMethod('cash');
    setCashReceived('');
    setTipPercent('0');
    setCustomTip('');
    setMixedCash('');
    setMixedCard('');
    setMixedTransfer('');
    setSplitPeople(1);
  }

  function beginPayment() {
    if (!cashSession) {
      setNotice({ type: 'error', text: 'Primero abre la caja de esta terminal.' });
      setView('cash');
      return;
    }
    resetPaymentModalState();
    setPaymentOpen(true);
  }

  function charge() {
    if (!cashSession) {
      setNotice({ type: 'error', text: 'Primero abre la caja de esta terminal.' });
      setView('cash');
      return;
    }
    const splitIdsToSend =
      orderToCharge &&
      splitSelectedIds.length > 0 &&
      splitOrderTarget?.id === orderToCharge.id
        ? splitSelectedIds
        : undefined;
    const cashPart = paymentMethod === 'mixed' ? Math.max(0, Number(mixedCash) || 0) : 0;
    const cardPart = paymentMethod === 'mixed' ? Math.max(0, Number(mixedCard) || 0) : 0;
    const transferPart = paymentMethod === 'mixed' ? Math.max(0, Number(mixedTransfer) || 0) : 0;
    const cashReceivedPayload =
      paymentMethod === 'cash'
        ? Number(cashReceived)
        : paymentMethod === 'mixed'
          ? (Number(cashReceived) > 0 ? Number(cashReceived) : cashPart)
          : 0;

    void run(async () => {
      let sale: Receipt;
      if (orderToCharge) {
        // Cobrar comanda existente (completa o dividida)
        const charged = await apiRequest<Receipt | { sale: Receipt }>(
          `/sales/orders/${orderToCharge.id}/charge`,
          {
            method: 'POST',
            body: JSON.stringify({
              terminalId: terminalId || undefined,
              cashSessionId: cashSession.id,
              paymentMethod,
              cashReceived: cashReceivedPayload,
              tipAmount: paymentTipAmount,
              ...(paymentMethod === 'mixed'
                ? { cashAmount: cashPart, cardAmount: cardPart, transferAmount: transferPart }
                : {}),
              ...(splitIdsToSend ? { splitItemIds: splitIdsToSend } : {}),
              discountType: cartDiscountAmount > 0 ? discountType : undefined,
              discountValue: cartDiscountAmount > 0 ? numericDiscountInput : undefined,
              discountReason: discountReason.trim() || undefined,
              taxRate: activeTaxRate,
              taxIncluded: activeTaxIncluded,
            }),
          },
        );
        sale = 'sale' in charged ? charged.sale : charged;
        setOrderToCharge(null);
        setSplitOrderTarget(null);
        setSplitSelectedIds([]);
        setActiveOrder(null);
        await loadOrders();
      } else {
        // Venta directa mostrador
        sale = await apiRequest<Receipt>('/sales', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            terminalId,
            cashSessionId: cashSession.id,
            paymentMethod,
            cashReceived: cashReceivedPayload,
            tipAmount: paymentTipAmount,
            ...(paymentMethod === 'mixed'
              ? { cashAmount: cashPart, cardAmount: cardPart, transferAmount: transferPart }
              : {}),
            discountType: cartDiscountAmount > 0 ? discountType : undefined,
            discountValue: cartDiscountAmount > 0 ? numericDiscountInput : undefined,
            discountReason: discountReason.trim() || undefined,
            taxRate: activeTaxRate,
            taxIncluded: activeTaxIncluded,
            items: cart.map((line) => ({
              productId: line.product.id,
              quantity: line.quantity,
              isCourtesy: Boolean(line.isCourtesy),
              modifierOptionIds: line.options.map((option) => option.id),
            })),
          }),
        });
      }
      setReceipt(sale);
      setPaymentOpen(false);
      setCart([]);
      setDiscountValue('');
      setDiscountReason('');
      resetPaymentModalState();
      await loadStocks();
      await loadSales();
      await loadCash();
    }, 'Venta registrada correctamente.');
  }

  // ── COMANDAS: handlers ────────────────────────────────────
  function handleOpenOrder(order: Order) {
    setActiveOrder(order);
    // Reconstituir el carrito desde los items de la comanda
    const lines: CartLine[] = order.items.map((item) => {
      const product = catalog.flatMap((c) => c.products).find((p) => p.id === item.productId);
      if (!product) return null;
      const opts = product.modifierGroups.flatMap((g) => g.options).filter((o) =>
        item.modifiers.some((m) => m.modifierOptionId === o.id)
      );
      return {
        key: `order-${item.id}`,
        product,
        quantity: item.quantity,
        options: opts,
        isCourtesy: Boolean(item.isCourtesy),
      } as CartLine;
    }).filter(Boolean) as CartLine[];
    setCart(lines);
    setPosMode('counter');
  }

  function handleSaveOrder() {
    if (cart.length === 0) {
      setNotice({ type: 'error', text: 'Agrega al menos un producto antes de guardar la comanda.' });
      return;
    }
    if (activeOrder) {
      // Actualizar comanda existente
      void run(async () => {
        const updated = await apiRequest<Order>(`/sales/orders/${activeOrder.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            items: cart.map((line) => ({
              productId: line.product.id,
              quantity: line.quantity,
              isCourtesy: Boolean(line.isCourtesy),
              modifierOptionIds: line.options.map((o) => o.id),
            })),
          }),
        });
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        setActiveOrder(null);
        setCart([]);
        setNotice({ type: 'success', text: `Comanda "${updated.tableName}" actualizada.` });
      }, '');
    } else {
      // Abrir modal para nueva comanda
      setNewOrderTableName('');
      setNewOrderCustomerName('');
      setNewOrderNotes('');
      setShowNewOrderModal(true);
    }
  }

  function handleConfirmNewOrder() {
    if (!newOrderTableName.trim()) {
      setNotice({ type: 'error', text: 'Ingresa un nombre de mesa o etiqueta.' });
      return;
    }
    void run(async () => {
      const created = await apiRequest<Order>('/sales/orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          terminalId: terminalId || undefined,
          tableName: newOrderTableName.trim(),
          customerName: newOrderCustomerName.trim() || undefined,
          notes: newOrderNotes.trim() || undefined,
          items: cart.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            isCourtesy: Boolean(line.isCourtesy),
            modifierOptionIds: line.options.map((o) => o.id),
          })),
        }),
      });
      setOrders((prev) => [...prev, created]);
      setActiveOrder(null);
      setShowNewOrderModal(false);
      setCart([]);
      setNotice({ type: 'success', text: `Comanda "${created.tableName}" creada. Folio #${created.folio}` });
    }, '');
  }

  function handlePrintPreTicket(order: Order) {
    void run(async () => {
      const updated = await apiRequest<Order>(`/sales/orders/${order.id}/pre-ticket`, { method: 'POST' });
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (activeOrder?.id === updated.id) setActiveOrder(updated);
      setPreTicketOrder(updated);
    }, '');
  }

  function handleChargeOrder(order: Order) {
    if (!cashSession) {
      setNotice({ type: 'error', text: 'Primero abre la caja de esta terminal.' });
      setView('cash');
      return;
    }
    setSplitOrderTarget(null);
    setSplitSelectedIds([]);
    setOrderToCharge(order);
    resetPaymentModalState();
    setPaymentOpen(true);
  }

  function handleBeginSplitOrder(order: Order) {
    if (!cashSession) {
      setNotice({ type: 'error', text: 'Primero abre la caja de esta terminal.' });
      setView('cash');
      return;
    }
    setSplitOrderTarget(order);
    setSplitSelectedIds([]);
  }

  function handleCancelOrder(order: Order) {
    if (!window.confirm(`¿Cancelar la comanda "${order.tableName}" (#${order.folio})? Esta acción no se puede deshacer.`)) return;
    void run(async () => {
      await apiRequest(`/sales/orders/${order.id}`, { method: 'DELETE' });
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      if (activeOrder?.id === order.id) {
        setActiveOrder(null);
        setCart([]);
      }
    }, `Comanda "${order.tableName}" cancelada.`);
  }



  function openCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const opened = await apiRequest<CashSession>('/cash/open', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          terminalId,
          openingAmount: Number(form.get('openingAmount')),
        }),
      });
      setCashSession(opened);
      setCloseSummary(null);
    }, 'Caja abierta. Ya puedes comenzar a vender.');
  }

  function closeCash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cashSession) return;
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const summary = await apiRequest<CloseSummary>(`/cash/${cashSession.id}/close`, {
        method: 'POST',
        body: JSON.stringify({ countedCash: Number(form.get('countedCash')) }),
      });
      setCloseSummary(summary);
      setCashSession(null);
      await loadCashHistory();
    }, 'Día finalizado y caja cerrada.');
  }

  function submitCashMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cashSession) return;
    const amount = Number(cashMovementAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setNotice({ type: 'error', text: 'Ingresa un monto válido mayor a 0.' });
      return;
    }
    void run(async () => {
      await apiRequest(`/cash/${cashSession.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type: cashMovementType,
          amount,
          reason: cashMovementReason.trim() || (cashMovementType === 'out' ? 'Retiro de caja chica' : 'Ingreso a caja'),
        }),
      });
      setCashMovementAmount('');
      setCashMovementReason('');
      await loadCash();
    }, cashMovementType === 'out' ? 'Retiro / gasto registrado en caja.' : 'Entrada de efectivo registrada en caja.');
  }

  function submitMerma(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mermaStock) return;
    const qty = Math.abs(Number(mermaQuantity));
    if (!Number.isFinite(qty) || qty <= 0) {
      setNotice({ type: 'error', text: 'Ingresa una cantidad válida mayor a 0.' });
      return;
    }
    void run(async () => {
      await apiRequest(`/inventory/stocks/${mermaStock.id}/movements`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'merma',
          quantity: -qty,
          reason: mermaReason.trim() || 'Merma / Caducidad',
        }),
      });
      setMermaStock(null);
      setMermaQuantity('');
      setMermaReason('Caducidad');
      await Promise.all([loadStocks(), loadInventoryMovements()]);
    }, 'Merma registrada y descontada del inventario.');
  }

  if (!ready) return <main className="coffee-loading">CoffeeOS</main>;

  if (!session) {
    return (
      <main className="coffee-auth">
        <section className="coffee-auth-hero">
          <div className="coffee-logo"><CoffeeLogo size={38} /> <span>CoffeeOS</span></div>
          <div>
            <small>PUNTO DE VENTA PARA NEGOCIOS REALES</small>
            <h1>Vende rápido.<br />Controla cada ingrediente.</h1>
            <p>Productos, extras, inventario, efectivo, tickets y cierre diario en un solo lugar.</p>
          </div>
          <p>Tu información queda separada y protegida por negocio.</p>
        </section>
        <section className="coffee-auth-panel">
          <div className="coffee-auth-card">
            <div className="auth-switch">
              <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Ingresar</button>
              <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Crear negocio</button>
            </div>
            {notice && <div className={`notice ${notice.type}`}>{notice.text}</div>}
            {authMode === 'login' && (
              <form className="coffee-form" onSubmit={handleLogin}>
                <header><small>BIENVENIDO</small><h2>Inicia sesión</h2><p>Entra con tu correo y contraseña desde cualquier dispositivo.</p></header>
                <label>Correo<input name="email" type="email" placeholder="tu@correo.com" required /></label>
                <label>Contraseña<input name="password" type="password" required /></label>
                <label>Identificador del negocio (opcional)<input name="tenantSlug" placeholder="Automático por correo (solo si tienes varios)" /></label>
                <button className="coffee-primary" disabled={busy}>{busy ? 'Ingresando…' : 'Entrar a CoffeeOS'}</button>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                  <button
                    type="button"
                    className="coffee-link"
                    onClick={() => {
                      setNotice(null);
                      setAuthMode('forgot-password');
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                  <button
                    type="button"
                    className="coffee-link"
                    onClick={() => {
                      setNotice(null);
                      setAuthMode('recover-verification');
                    }}
                  >
                    Verificar una cuenta pendiente
                  </button>
                  <button
                    type="button"
                    className="dev-quick-login-btn"
                    onClick={handleLocalQuickLogin}
                    title="Crea o inicia sesión con la cuenta de prueba local (admin@coffeeos.local)"
                  >
                    ⚡ Acceso rápido local (Demostración)
                  </button>
                </div>
              </form>
            )}
            {authMode === 'forgot-password' && (
              <form className="coffee-form" onSubmit={handleForgotPassword}>
                <header>
                  <small>RECUPERACIÓN</small>
                  <h2>Restablece tu contraseña</h2>
                  <p>Ingresa el identificador de tu negocio y tu correo. Te enviaremos un código de seguridad.</p>
                </header>
                <label>Identificador del negocio<input name="tenantSlug" placeholder="mi-cafeteria" required /></label>
                <label>Correo electrónico<input name="email" type="email" required /></label>
                <button className="coffee-primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código de recuperación'}</button>
                <button
                  type="button"
                  className="coffee-link"
                  onClick={() => {
                    setNotice(null);
                    setAuthMode('login');
                  }}
                >
                  Volver a iniciar sesión
                </button>
              </form>
            )}
            {authMode === 'reset-password' && (
              <form className="coffee-form" onSubmit={handleResetPassword}>
                <header>
                  <small>NUEVA CONTRASEÑA</small>
                  <h2>Establece tu contraseña</h2>
                  <p>Pega el código o token de restablecimiento y escribe tu nueva contraseña.</p>
                </header>
                <label>Código o token de restablecimiento<input name="token" defaultValue={resetData.token} placeholder="Pega el código recibido" required /></label>
                <label>Nueva contraseña<input name="newPassword" type="password" minLength={8} placeholder="Mínimo 8 caracteres" required /></label>
                <button className="coffee-primary" disabled={busy}>{busy ? 'Actualizando…' : 'Cambiar contraseña y entrar'}</button>
                <button
                  type="button"
                  className="coffee-link"
                  onClick={() => {
                    setNotice(null);
                    setAuthMode('login');
                  }}
                >
                  Volver a iniciar sesión
                </button>
              </form>
            )}
            {authMode === 'register' && (
              <form className="coffee-form two" onSubmit={handleRegister}>
                <header className="wide"><small>NUEVO NEGOCIO</small><h2>Crea tu espacio</h2><p>Te enviaremos un código de seis dígitos para confirmar el correo.</p></header>
                <label className="wide">Nombre del negocio<input name="businessName" required /></label>
                <label className="wide">Identificador<input name="slug" pattern="[a-z0-9-]+" placeholder="mi-negocio" required /></label>
                <label>Nombre<input name="firstName" required /></label>
                <label>Apellido<input name="lastName" required /></label>
                <label className="wide">Correo<input name="email" type="email" required /></label>
                <label className="wide">Contraseña<input name="password" type="password" minLength={8} required /></label>
                <button className="coffee-primary wide" disabled={busy}>{busy ? 'Creando…' : 'Crear y verificar'}</button>
              </form>
            )}
            {authMode === 'recover-verification' && (
              <form className="coffee-form" onSubmit={handleRecoverVerification}>
                <header>
                  <small>CUENTA PENDIENTE</small>
                  <h2>Recupera la verificación</h2>
                  <p>Usa los mismos datos con los que creaste el negocio. Te enviaremos un código nuevo.</p>
                </header>
                <label>Identificador<input name="tenantSlug" placeholder="mi-negocio" required /></label>
                <label>Correo<input name="email" type="email" required /></label>
                <label>Contraseña<input name="password" type="password" minLength={8} required /></label>
                <button className="coffee-primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar código nuevo'}</button>
                <button
                  type="button"
                  className="coffee-link"
                  onClick={() => {
                    setNotice(null);
                    setAuthMode('login');
                  }}
                >
                  Volver a ingresar
                </button>
              </form>
            )}
            {authMode === 'verify' && (
              <form className="coffee-form" onSubmit={handleVerify}>
                <header><small>SEGURIDAD</small><h2>Verifica tu correo</h2><p>Escribe el código enviado a {pendingVerification.email}.</p></header>
                <label>Código de 6 dígitos<input name="code" inputMode="numeric" maxLength={6} defaultValue={pendingVerification.developmentCode} required /></label>
                {pendingVerification.developmentCode && <p className="dev-code">Prueba local: el código fue completado automáticamente. También puedes verlo en MailHog.</p>}
                <button className="coffee-primary" disabled={busy}>Verificar y entrar</button>
                <button type="button" className="coffee-link" onClick={() => void run(async () => {
                  const result = await publicRequest<{ developmentCode?: string }>('/v1/auth/email/resend', {
                    method: 'POST',
                    body: JSON.stringify({
                      tenantSlug: pendingVerification.tenantSlug,
                      email: pendingVerification.email,
                    }),
                  });
                  setPendingVerification((current) => ({ ...current, developmentCode: result.developmentCode ?? '' }));
                }, 'Código reenviado.')}>Reenviar código</button>
              </form>
            )}
          </div>
        </section>
      </main>
    );
  }

  const searchLower = posSearch.trim().toLowerCase();
  const visibleProducts = catalog
    .filter((category) => !categoryFilter || category.id === categoryFilter)
    .flatMap((category) => category.products)
    .filter(
      (product) =>
        !searchLower ||
        product.name.toLowerCase().includes(searchLower) ||
        (product.description && product.description.toLowerCase().includes(searchLower)),
    );
  const lowStock = stocks.filter((stock) => Number(stock.quantity) <= Number(stock.minQuantity));

  const catalogSearchLower = catalogSearch.trim().toLowerCase();
  const filteredCatalogProducts = catalog
    .filter((cat) => !catalogCategoryFilter || cat.id === catalogCategoryFilter)
    .flatMap((cat) => cat.products.map((p) => ({ ...p, categoryId: cat.id, categoryName: cat.name, categoryColor: cat.color })))
    .filter(
      (product) =>
        !catalogSearchLower ||
        product.name.toLowerCase().includes(catalogSearchLower) ||
        (product.description && product.description.toLowerCase().includes(catalogSearchLower)),
    );

  const inventorySearchLower = inventorySearch.trim().toLowerCase();
  const filteredStocks = stocks.filter((stock) => {
    const matchesSearch =
      !inventorySearchLower ||
      stock.ingredient.name.toLowerCase().includes(inventorySearchLower) ||
      stock.ingredient.unit.toLowerCase().includes(inventorySearchLower);
    if (!matchesSearch) return false;
    const isLow = Number(stock.quantity) <= Number(stock.minQuantity);
    if (inventoryStockFilter === 'low') return isLow;
    if (inventoryStockFilter === 'ok') return !isLow;
    return true;
  });

  return (
    <main className="coffee-app">
      <aside className="coffee-sidebar">
        <div className="coffee-logo"><CoffeeLogo size={32} /> <span>CoffeeOS</span></div>
        <div className="business-chip">
          <small>NEGOCIO</small>
          <strong>{session.tenantSlug}</strong>
          <small style={{ marginTop: '6px', display: 'block', opacity: 0.8 }}>
            👤 {session.employeeName || session.email}
          </small>
        </div>
        <button
          type="button"
          className="table-quick-chip"
          style={{ marginBottom: '10px', width: '100%', textAlign: 'center', padding: '7px' }}
          onClick={() => { setPinSwitchInput(''); setShowPinSwitchModal(true); }}
        >
          🔑 Cambiar Cajero (PIN)
        </button>
        <nav>
          {can('sales.create') && <button className={view === 'pos' ? 'active' : ''} onClick={() => setView('pos')}><Icon>▦</Icon>Punto de venta</button>}
          {can('catalog.manage') && <button className={view === 'catalog' ? 'active' : ''} onClick={() => setView('catalog')}><Icon>☕</Icon>Menú y productos</button>}
          {can('inventory.manage') && <button className={view === 'inventory' ? 'active' : ''} onClick={() => setView('inventory')}><Icon>▤</Icon>Inventario {lowStock.length > 0 && <b>{lowStock.length}</b>}</button>}
          {can('cash.manage') && <button className={view === 'cash' ? 'active' : ''} onClick={() => setView('cash')}><Icon>$</Icon>Caja y cierre</button>}
          {can('sales.create') && <button className={view === 'reports' ? 'active' : ''} onClick={() => setView('reports')}><Icon>▥</Icon>Reportes</button>}
          {can('organization.manage') && <button className={view === 'setup' ? 'active' : ''} onClick={() => setView('setup')}><Icon>⚙</Icon>Configuración</button>}
        </nav>
        <button className="logout-button" onClick={logout}>Cerrar sesión</button>
      </aside>

      <section className="coffee-workspace">
        <header className="coffee-topbar">
          <div><small>SUCURSAL Y TERMINAL</small><h1>{({ pos: 'Nueva venta', catalog: 'Menú y productos', inventory: 'Inventario', cash: 'Caja y cierre diario', reports: 'Reportes y rentabilidad', setup: 'Configuración inicial' })[view]}</h1></div>
          <div className="context-selectors">
            <select value={branchId} onChange={(event) => setBranchId(event.target.value)}>
              <option value="">Sin sucursal</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
            <select value={terminalId} onChange={(event) => setTerminalId(event.target.value)}>
              <option value="">Sin terminal</option>
              {terminals.map((terminal) => <option key={terminal.id} value={terminal.id}>{terminal.name}</option>)}
            </select>
            <span className={`cash-indicator ${cashSession ? 'open' : ''}`}>{cashSession ? 'Caja abierta' : 'Caja cerrada'}</span>
          </div>
        </header>

        {notice && <div className={`notice floating ${notice.type}`}>{notice.text}<button onClick={() => setNotice(null)}>×</button></div>}

        <div className="coffee-content">
          {view !== 'setup' && (!branchId || !terminalId) && (
            <div className="empty-banner">
              <h2>Completa la configuración inicial</h2>
              <p>Crea una empresa, una sucursal y una terminal para comenzar.</p>
              <button className="coffee-primary compact" onClick={() => setView('setup')}>Ir a configuración</button>
            </div>
          )}

          {view === 'setup' && (
            <div className="page-stack">
              <div className="intro">
                <div>
                  <small>AJUSTES DEL SISTEMA</small>
                  <h2>Configuración de Cafetería y Tickets</h2>
                  <p>Personaliza los datos impresos en los tickets de venta, define el formato de impresión y administra sucursales y terminales.</p>
                </div>
              </div>

              <div className="subview-tabs">
                <button
                  type="button"
                  className={setupTab === 'ticket' ? 'active' : ''}
                  onClick={() => setSetupTab('ticket')}
                >
                  🧾 Datos del Ticket e Impresión
                </button>
                <button
                  type="button"
                  className={setupTab === 'branches' ? 'active' : ''}
                  onClick={() => setSetupTab('branches')}
                >
                  🏢 Sucursales y Terminales ({branches.length} / {terminals.length})
                </button>
                <button
                  type="button"
                  className={setupTab === 'appearance' ? 'active' : ''}
                  onClick={() => setSetupTab('appearance')}
                >
                  🎨 Apariencia y Tema
                </button>
                <button
                  type="button"
                  className={setupTab === 'ingredients' ? 'active' : ''}
                  onClick={() => setSetupTab('ingredients')}
                >
                  📦 Insumos y Recetas Maestras ({stocks.length})
                </button>
                {can('users.manage') && (
                  <button
                    type="button"
                    className={setupTab === 'employees' ? 'active' : ''}
                    onClick={() => setSetupTab('employees')}
                  >
                    👥 Empleados y Llaves (PIN) ({employees.length})
                  </button>
                )}
              </div>

              {setupTab === 'employees' && can('users.manage') && (
                <div className="setup-ticket-grid">
                  <form className="panel coffee-form" onSubmit={handleCreateEmployee}>
                    <h3>+ Nuevo Empleado / Llave</h3>
                    <p>Crea usuarios para tus cajeros, meseros o encargados y asígnales un PIN personal (llave de 4 a 6 dígitos) para cambiar rápido de turno en caja.</p>
                    <div className="form-row">
                      <label>Nombre<input name="firstName" placeholder="Ej. Ana" required /></label>
                      <label>Apellido<input name="lastName" placeholder="Ej. López" required /></label>
                    </div>
                    <label>Correo (para entrar desde celular o PC)<input name="email" type="email" placeholder="ana@correo.com" required /></label>
                    <div className="form-row">
                      <label>
                        Rol / Permisos
                        <select name="roleId" required defaultValue="">
                          <option value="" disabled>Elige un rol...</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} {r.description ? `— ${r.description}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Llave / PIN (4–6 dígitos)
                        <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} placeholder="Ej. 1234" />
                      </label>
                    </div>
                    <label>Contraseña de acceso (mín. 6 caracteres)<input name="password" type="password" minLength={6} required /></label>
                    <button className="coffee-primary" disabled={busy}>Crear empleado</button>
                  </form>

                  <div className="panel">
                    <div className="panel-title">
                      <h3>Equipo registrado</h3>
                      <span className="count-badge">{employees.length}</span>
                    </div>
                    {employees.length === 0 ? (
                      <p>No hay empleados cargados.</p>
                    ) : (
                      <div className="report-list">
                        {employees.map((emp) => (
                          <article key={emp.id}>
                            <div>
                              <strong>
                                {emp.firstName} {emp.lastName}{' '}
                                <span className="ticket-serial-pill">{emp.role?.name || 'SIN ROL'}</span>
                              </strong>
                              <small>
                                {emp.email} · {emp.hasPin ? '🔑 PIN activo' : 'Sin PIN'} · {emp.status === 'active' ? '🟢 Activo' : '🔴 Bloqueado'}
                              </small>
                            </div>
                            <button
                              type="button"
                              className="coffee-link compact"
                              onClick={() => setEditingEmployee(emp)}
                            >
                              ✏️ Editar / PIN
                            </button>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {setupTab === 'ticket' && (
                <div className="setup-ticket-grid">
                  <form
                    className="panel coffee-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      saveTicketSettings({
                        businessName: String(form.get('businessName') || ''),
                        rfc: String(form.get('rfc') || ''),
                        address: String(form.get('address') || ''),
                        phone: String(form.get('phone') || ''),
                        footerMessage: String(form.get('footerMessage') || ''),
                        defaultFormat: form.get('defaultFormat') as 'thermal' | 'sheet',
                        logoType: form.get('logoType') as 'default' | 'custom' | 'text',
                        logoUrl: String(form.get('logoUrl') || ''),
                        showTax: form.get('showTax') === 'on',
                        taxRate: Number(form.get('taxRate') ?? 16),
                        taxIncluded: form.get('taxIncluded') !== 'extra',
                      });
                    }}
                  >
                    <h3>Datos para el Ticket Impreso</h3>
                    <p>Estos datos se imprimen en el encabezado y pie de cada ticket térmico o en hoja carta.</p>
                    <label>
                      Nombre comercial de la cafetería
                      <input
                        name="businessName"
                        defaultValue={ticketSettings.businessName}
                        placeholder="Ej. CoffeeOS Café Gourmet"
                        required
                      />
                    </label>

                    <label>
                      Logo en el encabezado del ticket
                      <select
                        name="logoType"
                        value={ticketSettings.logoType}
                        onChange={(e) =>
                          setTicketSettings((prev) => ({
                            ...prev,
                            logoType: e.target.value as 'default' | 'custom' | 'text',
                          }))
                        }
                      >
                        <option value="default">☕ Logo CoffeeOS (Monocromático Térmico)</option>
                        <option value="custom">🖼️ Logo personalizado de tu cafetería (URL / Imagen)</option>
                        <option value="text">🔤 Sin logotipo (Sólo texto comercial destacado)</option>
                      </select>
                      <small>Aplica exclusivamente al ticket de compra impreso para los clientes.</small>
                    </label>

                    {ticketSettings.logoType === 'custom' && (
                      <label>
                        URL del logo de tu cafetería
                        <input
                          name="logoUrl"
                          value={ticketSettings.logoUrl || ''}
                          onChange={(e) =>
                            setTicketSettings((prev) => ({
                              ...prev,
                              logoUrl: e.target.value,
                            }))
                          }
                          placeholder="https://ejemplo.com/logo-cafeteria.png o data:image/..."
                        />
                        <small>Pega el enlace a la imagen de tu logotipo. Se ajustará al ancho del ticket.</small>
                      </label>
                    )}

                    <div className="form-row">
                      <label>
                        RFC / Identificación fiscal
                        <input
                          name="rfc"
                          defaultValue={ticketSettings.rfc}
                          placeholder="XAXX010101000"
                        />
                      </label>
                      <label>
                        Teléfono de contacto
                        <input
                          name="phone"
                          defaultValue={ticketSettings.phone}
                          placeholder="55 1234 5678"
                        />
                      </label>
                    </div>
                    <label>
                      Dirección comercial
                      <input
                        name="address"
                        defaultValue={ticketSettings.address}
                        placeholder="Av. Principal #123, Col. Centro"
                      />
                    </label>
                    <label>
                      Mensaje de agradecimiento (Pie del ticket)
                      <input
                        name="footerMessage"
                        defaultValue={ticketSettings.footerMessage}
                        placeholder="¡Gracias por su compra! Vuelva pronto."
                      />
                    </label>
                    <label>
                      Formato de impresión predeterminado
                      <select name="defaultFormat" defaultValue={ticketSettings.defaultFormat}>
                        <option value="thermal">📠 Rollo Térmico (80mm / 58mm POS)</option>
                        <option value="sheet">📄 Hoja Normal (Carta / A4 para pruebas)</option>
                      </select>
                      <small>En la ventana del ticket podrás alternar entre rollo térmico y hoja carta en cualquier momento.</small>
                    </label>
                    <div className="form-row">
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', flexDirection: 'row' }}>
                        <input
                          type="checkbox"
                          name="showTax"
                          defaultChecked={ticketSettings.showTax}
                          style={{ width: 'auto' }}
                        />
                        <span>Desglosar IVA en tickets</span>
                      </label>
                      <label>
                        Porcentaje de IVA (%)
                        <input
                          name="taxRate"
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          defaultValue={ticketSettings.taxRate ?? 16}
                        />
                      </label>
                    </div>
                    <label>
                      Cálculo del IVA
                      <select name="taxIncluded" defaultValue={ticketSettings.taxIncluded === false ? 'extra' : 'included'}>
                        <option value="included">Incluido en los precios (desglosar del total)</option>
                        <option value="extra">Más IVA (sumar al subtotal)</option>
                      </select>
                    </label>
                    <button className="coffee-primary" disabled={busy}>
                      Guardar configuración del ticket
                    </button>
                  </form>

                  <div className="panel ticket-live-preview">
                    <div className="panel-title">
                      <h3>Vista previa del ticket</h3>
                      <span className="count-badge">Diseño en vivo</span>
                    </div>
                    <div className="sample-ticket-preview">
                      <TicketLogoHeader settings={ticketSettings} size={36} />
                      <div className="sample-ticket-name">{ticketSettings.businessName || 'CoffeeOS Café'}</div>
                      <div className="sample-ticket-muted">RFC: {ticketSettings.rfc || 'XAXX010101000'}</div>
                      <div className="sample-ticket-muted">{ticketSettings.address || 'Av. Principal #123, Centro'}</div>
                      <div className="sample-ticket-muted">Tel: {ticketSettings.phone || '55 1234 5678'}</div>
                      <hr className="ticket-divider" />
                      <div className="sample-ticket-row"><span>Ticket #000101</span><span>{new Date().toLocaleDateString('es-MX')}</span></div>
                      <div className="sample-ticket-row"><span>Caja: Principal</span><span>Turno: Abierto</span></div>
                      <hr className="ticket-divider" />
                      <div className="sample-ticket-row"><span>1 × Americano Especial 12oz</span><b>$45.00</b></div>
                      <div className="sample-ticket-sub">+ Jarabe Avellana (+$10.00)</div>
                      <div className="sample-ticket-row"><span>1 × Muffin Chocolate</span><b>$38.00</b></div>
                      <hr className="ticket-divider" />
                      <div className="sample-ticket-row"><span>Subtotal</span><b>$93.00</b></div>
                      <div className="sample-ticket-row total"><span>TOTAL</span><b>$93.00</b></div>
                      <div className="sample-ticket-row"><span>Método</span><span>Efectivo</span></div>
                      <div className="sample-ticket-row"><span>Recibido</span><span>$100.00</span></div>
                      <div className="sample-ticket-row"><span>Cambio</span><b>$7.00</b></div>
                      <div className="ticket-barcode-wrap">
                        <BarcodeSVG value="101" />
                      </div>
                      <div className="sample-ticket-footer">{ticketSettings.footerMessage}</div>
                    </div>
                  </div>
                </div>
              )}

              {setupTab === 'branches' && (
                <>
                  <div className="panel" style={{ padding: '18px 22px', marginBottom: '20px' }}>
                    <div className="panel-title">
                      <h3>Estructura actual del negocio</h3>
                      <span>{companies.length} empresa(s) · {branches.length} sucursal(es) · {terminals.length} terminal(es)</span>
                    </div>
                    <div className="structure-summary-grid">
                      {companies.map((c) => (
                        <div key={c.id} className="structure-card">
                          <small>EMPRESA</small>
                          <strong>{c.name}</strong>
                          <div className="structure-branches">
                            {branches.filter((b) => b.companyId === c.id).map((b) => (
                              <div key={b.id} className="structure-branch-item">
                                <span>📍 {b.name}</span>
                                <div className="structure-terminals">
                                  {terminals.filter((t) => t.branchId === b.id).map((t) => (
                                    <span key={t.id} className="terminal-pill">💻 {t.name}</span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="three-cards">
                    <form className="panel coffee-form" onSubmit={submitCompany}>
                      <span className="step">1</span><h3>Empresa</h3>
                      <label>Nombre<input name="name" placeholder="Cafetería Central" required /></label>
                      <button className="coffee-primary compact" disabled={busy}>Crear empresa</button>
                    </form>
                    <form className="panel coffee-form" onSubmit={submitBranch}>
                      <span className="step">2</span><h3>Sucursal</h3>
                      <label>Empresa<select value={companyId} onChange={(event) => setCompanyId(event.target.value)} required><option value="">Selecciona</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
                      <label>Nombre<input name="name" placeholder="Sucursal Centro" required /></label>
                      <label>Dirección<input name="address" /></label>
                      <button className="coffee-primary compact" disabled={busy || !companyId}>Crear sucursal</button>
                    </form>
                    <form className="panel coffee-form" onSubmit={submitTerminal}>
                      <span className="step">3</span><h3>Terminal</h3>
                      <label>Sucursal<select value={branchId} onChange={(event) => setBranchId(event.target.value)} required><option value="">Selecciona</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
                      <label>Nombre<input name="name" placeholder="Caja principal" required /></label>
                      <label>Código<input name="code" placeholder="CAJA-01" required /></label>
                      <button className="coffee-primary compact" disabled={busy || !branchId}>Crear terminal</button>
                    </form>
                  </div>
                </>
              )}

              {setupTab === 'appearance' && (
                <div className="panel" style={{ padding: '24px' }}>
                  <div className="panel-title" style={{ marginBottom: '16px' }}>
                    <div>
                      <small style={{ color: 'var(--green-2)', fontWeight: 700 }}>PERSONALIZACIÓN VISUAL</small>
                      <h3 style={{ margin: '4px 0 0' }}>Temas y Paleta de Color del Sistema</h3>
                    </div>
                    <span className="count-badge">Tema activo: {theme.toUpperCase()}</span>
                  </div>
                  <p style={{ color: 'var(--muted)', marginBottom: '24px', maxWidth: '680px', fontSize: '13px', lineHeight: 1.5 }}>
                    Elige la atmósfera cromática que mejor represente la personalidad de tu cafetería. El tema se aplica al instante en todo el punto de venta, inventario, reportes y configuraciones.
                  </p>

                  <div className="theme-selector-grid">
                    <div
                      className={`theme-card ${theme === 'espresso' ? 'active' : ''}`}
                      onClick={() => changeTheme('espresso')}
                    >
                      <div className="theme-card-preview espresso-preview">
                        <div className="preview-swatch primary" />
                        <div className="preview-swatch accent" />
                        <div className="preview-swatch surface" />
                      </div>
                      <div className="theme-card-body">
                        <div className="theme-card-header">
                          <strong>☕ Espresso Gold</strong>
                          {theme === 'espresso' && <span className="theme-active-tag">Activo</span>}
                        </div>
                        <p>Ambiente tostado artesanal, ámbar cálido y crema suave. Ideal para cafeterías de especialidad.</p>
                      </div>
                    </div>

                    <div
                      className={`theme-card ${theme === 'sage' ? 'active' : ''}`}
                      onClick={() => changeTheme('sage')}
                    >
                      <div className="theme-card-preview sage-preview">
                        <div className="preview-swatch primary" />
                        <div className="preview-swatch accent" />
                        <div className="preview-swatch surface" />
                      </div>
                      <div className="theme-card-body">
                        <div className="theme-card-header">
                          <strong>🌿 Salvia Nórdica</strong>
                          {theme === 'sage' && <span className="theme-active-tag">Activo</span>}
                        </div>
                        <p>Verde salvia fresco, orgánico y relajante. Perfecto para concepto botánico o brunch saludable.</p>
                      </div>
                    </div>

                    <div
                      className={`theme-card ${theme === 'obsidian' ? 'active' : ''}`}
                      onClick={() => changeTheme('obsidian')}
                    >
                      <div className="theme-card-preview obsidian-preview">
                        <div className="preview-swatch primary" />
                        <div className="preview-swatch accent" />
                        <div className="preview-swatch surface" />
                      </div>
                      <div className="theme-card-body">
                        <div className="theme-card-header">
                          <strong>🌑 Obsidian Roast</strong>
                          {theme === 'obsidian' && <span className="theme-active-tag">Activo</span>}
                        </div>
                        <p>Modo oscuro premium con acentos cobre brillante. Máximo contraste para bares y turnos nocturnos.</p>
                      </div>
                    </div>

                    <div
                      className={`theme-card ${theme === 'emerald' ? 'active' : ''}`}
                      onClick={() => changeTheme('emerald')}
                    >
                      <div className="theme-card-preview emerald-preview">
                        <div className="preview-swatch primary" />
                        <div className="preview-swatch accent" />
                        <div className="preview-swatch surface" />
                      </div>
                      <div className="theme-card-body">
                        <div className="theme-card-header">
                          <strong>💎 Esmeralda Pulido</strong>
                          {theme === 'emerald' && <span className="theme-active-tag">Activo</span>}
                        </div>
                        <p>Verde joya contemporáneo, pulcro y elegante con alta legibilidad en pantallas táctiles.</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {setupTab === 'ingredients' && (
                <div className="inventory-layout" style={{ marginTop: '16px' }}>
                  <form className="panel coffee-form" onSubmit={submitIngredient}>
                    <div className="panel-title">
                      <div>
                        <small>CATÁLOGO MAESTRO</small>
                        <h3>Nuevo Insumo Base</h3>
                      </div>
                    </div>
                    <p className="field-help" style={{ margin: '-6px 0 12px' }}>
                      Define materias primas o insumos que se consumen en las recetas de venta o sub-recetas.
                    </p>
                    <label>Nombre del insumo<input name="name" placeholder="Ej. Jarabe de Vainilla, Leche Entera" required /></label>
                    <label>Unidad de medida<select name="unit" defaultValue="g"><option value="pieza">pieza</option><option value="g">gramos (g)</option><option value="kg">kilogramos (kg)</option><option value="ml">mililitros (ml)</option><option value="l">litros (l)</option></select></label>
                    <div className="form-row">
                      <label>Cantidad inicial en stock<input name="quantity" type="number" step="any" min="0" required /></label>
                      <label>Costo unitario de compra ($)<input name="initialUnitCost" type="number" step="any" min="0" defaultValue="0" required /></label>
                    </div>
                    <label>Avisar al llegar a stock mínimo<input name="minQuantity" type="number" step="any" min="0" required /></label>
                    <button className="coffee-primary compact" disabled={busy}>+ Registrar en Catálogo Maestro</button>
                  </form>

                  <div className="panel table-panel">
                    <div className="panel-title">
                      <div>
                        <small>CONFIGURACIÓN DE FÓRMULAS</small>
                        <h3>Insumos Registrados y Sub-recetas</h3>
                      </div>
                      <span>{stocks.length} insumos</span>
                    </div>
                    <p className="field-help" style={{ margin: '0 0 14px' }}>
                      Configura recetas de preparación para insumos compuestos para que descuenten sus materias primas.
                    </p>
                    <div className="stock-grid">
                      {stocks.map((stock) => {
                        const isLow = Number(stock.quantity) <= Number(stock.minQuantity);
                        const recipe = inventoryRecipes.find((r) => r.outputIngredient.id === stock.ingredient.id);
                        return (
                          <article key={stock.id} className={isLow ? 'low' : ''}>
                            <div>
                              <div>
                                <strong>{stock.ingredient.name}</strong>
                                <small>{stock.ingredient.unit}</small>
                              </div>
                              {recipe && (
                                <span
                                  className={`recipe-badge ${recipe.deductMode === 'auto_on_sale' ? 'auto' : recipe.deductMode === 'hybrid' ? 'hybrid' : 'manual'}`}
                                  title={`Modo de descuento: ${recipe.deductMode}`}
                                >
                                  {recipe.deductMode === 'auto_on_sale' && '⚡ Auto en venta'}
                                  {recipe.deductMode === 'hybrid' && '🔄 Híbrido'}
                                  {recipe.deductMode === 'manual_prep' && '👨‍🍳 Manual'}
                                </span>
                              )}
                            </div>
                            <b>{Number(stock.quantity).toLocaleString('es-MX')} <span style={{ fontSize: '12px', fontWeight: 400, color: 'var(--muted)' }}>{stock.ingredient.unit}</span></b>
                            <p>Mínimo: {Number(stock.minQuantity).toLocaleString('es-MX')} · Costo promedio: {money(stock.averageUnitCost)}</p>
                            <div className="stock-actions" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                              <button type="button" onClick={() => setEditingStock(stock)}>✏️ Editar Insumo</button>
                              <button
                                type="button"
                                className={recipe ? 'stock-btn-subrecipe' : ''}
                                onClick={() => openIngredientRecipe(stock)}
                                title={recipe ? 'Ver o modificar receta de este insumo' : 'Crear receta para este insumo'}
                              >
                                {recipe ? '⚙ Sub-receta' : '+ Sub-receta'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                      {stocks.length === 0 && <div className="blank-state">Todavía no hay insumos base creados.</div>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {view === 'inventory' && branchId && (
            <div className="page-stack">
              <div className="intro">
                <div>
                  <small>CONTROL DE EXISTENCIAS Y COSTOS</small>
                  <h2>Inventario y Auditoría</h2>
                  <p>Gestiona existencias en tiempo real, fórmulas de preparación y genera reportes valorizados imprimibles.</p>
                </div>
                <span className={`alert-pill ${lowStock.length ? 'danger' : ''}`}>{lowStock.length} avisos de stock</span>
              </div>

              <div className="subview-tabs">
                <button
                  type="button"
                  className={inventorySubView === 'stocks' ? 'active' : ''}
                  onClick={() => setInventorySubView('stocks')}
                >
                  📦 Existencias y Movimientos ({stocks.length})
                </button>
                <button
                  type="button"
                  className={inventorySubView === 'valuation' ? 'active' : ''}
                  onClick={() => setInventorySubView('valuation')}
                >
                  📊 Reporte Valorizado Imprimible
                </button>
                <button
                  type="button"
                  className={inventorySubView === 'labels' ? 'active' : ''}
                  onClick={() => setInventorySubView('labels')}
                >
                  🏷️ Etiquetas de Caducidad
                </button>
              </div>

              {inventorySubView === 'labels' && (() => {
                const formatDdMmYyHm = (isoLocal: string) => {
                  if (!isoLocal) return '--/--/-- --:--';
                  const d = new Date(isoLocal);
                  if (Number.isNaN(d.getTime())) return isoLocal;
                  const pad = (n: number) => String(n).padStart(2, '0');
                  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
                };
                const applyOffsetHours = (hours: number) => {
                  const base = labelPrepAt ? new Date(labelPrepAt) : new Date();
                  const target = new Date((Number.isNaN(base.getTime()) ? Date.now() : base.getTime()) + hours * 3600 * 1000);
                  const pad = (n: number) => String(n).padStart(2, '0');
                  setLabelExpAt(
                    `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`,
                  );
                };
                const displayItemName = labelItemName.trim() || 'Insumo / Preparación';
                const prepFormatted = formatDdMmYyHm(labelPrepAt);
                const expFormatted = formatDdMmYyHm(labelExpAt);
                const labelCount = Math.min(24, Math.max(1, Number(labelQuantity) || 1));

                return (
                  <div className="setup-ticket-grid expiry-labels-layout">
                    <div className="panel coffee-form">
                      <h3>Creador de Etiquetas de Caducidad</h3>
                      <p>Genera etiquetas físicas con fecha y hora exacta (<code>dd/mm/aa h:m - dd/mm/aa h:m</code>) para tus insumos o preparaciones.</p>

                      <label>
                        Seleccionar insumo del inventario (opcional)
                        <select
                          value={stocks.some((s) => s.ingredient.name === labelItemName) ? labelItemName : ''}
                          onChange={(e) => {
                            if (e.target.value) setLabelItemName(e.target.value);
                          }}
                        >
                          <option value="">-- Elegir de inventario o escribir abajo --</option>
                          {stocks.map((s) => (
                            <option key={s.id} value={s.ingredient.name}>
                              {s.ingredient.name} ({s.ingredient.unit})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Nombre en la etiqueta *
                        <input
                          type="text"
                          value={labelItemName}
                          onChange={(e) => setLabelItemName(e.target.value)}
                          placeholder="Ej. Masa de crepas, Leche abierta, Crema batida..."
                        />
                      </label>

                      <div className="form-row">
                        <label>
                          Fecha y hora de inicio / elaboración
                          <input
                            type="datetime-local"
                            value={labelPrepAt}
                            onChange={(e) => setLabelPrepAt(e.target.value)}
                          />
                          <small>Formato: <b>{prepFormatted}</b></small>
                        </label>
                        <label>
                          Fecha y hora de caducidad
                          <input
                            type="datetime-local"
                            value={labelExpAt}
                            onChange={(e) => setLabelExpAt(e.target.value)}
                          />
                          <small>Formato: <b>{expFormatted}</b></small>
                        </label>
                      </div>

                      <div>
                        <small style={{ display: 'block', marginBottom: '6px', color: 'var(--muted)' }}>
                          Atajos rápidos desde fecha de inicio:
                        </small>
                        <div className="table-quick-chips">
                          {[
                            [12, '+12 hrs'],
                            [24, '+24 hrs'],
                            [48, '+48 hrs'],
                            [72, '+3 días'],
                            [120, '+5 días'],
                            [168, '+7 días'],
                            [360, '+15 días'],
                            [720, '+1 mes'],
                          ].map(([hrs, lbl]) => (
                            <button
                              key={String(hrs)}
                              type="button"
                              className="table-quick-chip"
                              onClick={() => applyOffsetHours(Number(hrs))}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <small style={{ display: 'block', marginBottom: '6px', color: 'var(--muted)' }}>
                          Almacenamiento / Conservación:
                        </small>
                        <div className="table-quick-chips" style={{ marginBottom: '6px' }}>
                          {[
                            'Refrigeración (2°C - 4°C)',
                            'Congelación (-18°C)',
                            'Ambiente / Seco',
                          ].map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              className={`table-quick-chip${labelStorage === opt ? ' selected' : ''}`}
                              onClick={() => setLabelStorage(opt)}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={labelStorage}
                          onChange={(e) => setLabelStorage(e.target.value)}
                          placeholder="Ej. Refrigeración 4°C"
                        />
                      </div>

                      <div className="form-row">
                        <label>
                          Responsable / Lote (opcional)
                          <input
                            type="text"
                            value={labelAuthor}
                            onChange={(e) => setLabelAuthor(e.target.value)}
                            placeholder="Ej. Turno matutino / Lote 04"
                          />
                        </label>
                        <label>
                          Cantidad de etiquetas
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={labelQuantity}
                            onChange={(e) => setLabelQuantity(Math.min(24, Math.max(1, Number(e.target.value) || 1)))}
                          />
                        </label>
                      </div>

                      <label>
                        Formato de impresión
                        <select value={labelFormat} onChange={(e) => setLabelFormat(e.target.value as 'thermal' | 'sheet')}>
                          <option value="thermal">📠 Etiquetadora / Rollo Térmico (80mm / 58mm)</option>
                          <option value="sheet">📄 Hoja Carta (Plantilla múltiple para recortar / adhesivo)</option>
                        </select>
                      </label>

                      <button type="button" className="coffee-primary" onClick={() => window.print()}>
                        🖨️ Imprimir {labelCount} {labelCount === 1 ? 'etiqueta' : 'etiquetas'}
                      </button>
                    </div>

                    <div className="panel ticket-live-preview">
                      <div className="panel-title">
                        <h3>Vista previa física</h3>
                        <span className="count-badge">{labelFormat === 'thermal' ? 'Térmica' : 'Hoja Carta'} · {labelCount}x</span>
                      </div>
                      <div id="print-expiry-labels" className={`expiry-labels-print-area ${labelFormat}`}>
                        {Array.from({ length: labelCount }).map((_, idx) => (
                          <div key={idx} className="expiry-label-card">
                            <div className="expiry-label-top">
                              <span>{ticketSettings.businessName || 'CoffeeOS'}</span>
                              {labelCount > 1 && <small>#{idx + 1}</small>}
                            </div>
                            <div className="expiry-label-name">{displayItemName}</div>
                            <div className="expiry-label-range">
                              {prepFormatted} &ndash; {expFormatted}
                            </div>
                            <div className="expiry-label-dates">
                              <div><small>ELAB / APERTURA:</small><b>{prepFormatted}</b></div>
                              <div><small>CADUCIDAD:</small><b>{expFormatted}</b></div>
                            </div>
                            {(labelStorage || labelAuthor) && (
                              <div className="expiry-label-meta">
                                {labelStorage && <span>❄️ {labelStorage}</span>}
                                {labelAuthor && <span>👤 {labelAuthor}</span>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {inventorySubView === 'valuation' && (
                <div className="valuation-report-container">
                  <div className="valuation-screen-actions">
                    <div className="report-kpis">
                      <div className="panel">
                        <small>INSUMOS REGISTRADOS</small>
                        <strong>{stocks.length}</strong>
                        <span>Total de materias primas</span>
                      </div>
                      <div className="panel">
                        <small>VALOR TOTAL DEL INVENTARIO</small>
                        <strong>{money(stocks.reduce((acc, s) => acc + (Number(s.quantity) * Number(s.averageUnitCost || 0)), 0))}</strong>
                        <span>Costo promedio ponderado</span>
                      </div>
                      <div className="panel">
                        <small>INSUMOS BAJO MÍNIMO</small>
                        <strong className={lowStock.length > 0 ? 'text-danger' : ''}>{lowStock.length}</strong>
                        <span>Requieren resurtido urgente</span>
                      </div>
                    </div>
                    <div className="valuation-action-bar">
                      <button
                        type="button"
                        className="coffee-primary"
                        onClick={() => window.print()}
                      >
                        🖨️ Imprimir Reporte de Inventario
                      </button>
                    </div>
                  </div>

                  <div id="print-inventory-report" className="printable-report-sheet">
                    <header className="report-print-header">
                      <div className="report-brand-row">
                        <CoffeeLogo size={42} monochrome={true} />
                        <div>
                          <h2>{ticketSettings.businessName || 'CoffeeOS Café'}</h2>
                          <p>RFC: {ticketSettings.rfc} · Tel: {ticketSettings.phone}</p>
                          <small>{ticketSettings.address}</small>
                        </div>
                      </div>
                      <div className="report-title-badge">
                        <h1>REPORTE DE AUDITORÍA Y VALORACIÓN DE INVENTARIO</h1>
                        <p>Sucursal: <strong>{branches.find((b) => b.id === branchId)?.name || 'Sucursal Principal'}</strong> · Emitido: <strong>{new Date().toLocaleString('es-MX')}</strong></p>
                      </div>
                    </header>

                    <table className="printable-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Insumo / Materia Prima</th>
                          <th>Unidad</th>
                          <th className="num">Existencia</th>
                          <th className="num">Mínimo</th>
                          <th className="num">Costo Unit. Promedio</th>
                          <th className="num">Valor Total</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stocks.map((stock, idx) => {
                          const isLow = Number(stock.quantity) <= Number(stock.minQuantity);
                          const totalVal = Number(stock.quantity) * Number(stock.averageUnitCost || 0);
                          return (
                            <tr key={stock.id} className={isLow ? 'row-alert' : ''}>
                              <td>{idx + 1}</td>
                              <td><strong>{stock.ingredient.name}</strong></td>
                              <td>{stock.ingredient.unit}</td>
                              <td className="num">{Number(stock.quantity).toLocaleString('es-MX', { maximumFractionDigits: 3 })}</td>
                              <td className="num">{Number(stock.minQuantity).toLocaleString('es-MX', { maximumFractionDigits: 3 })}</td>
                              <td className="num">{money(stock.averageUnitCost)}</td>
                              <td className="num"><strong>{money(totalVal)}</strong></td>
                              <td>
                                <span className={`status-tag ${isLow ? 'danger' : 'ok'}`}>
                                  {isLow ? '⚠️ Reabastecer' : '✓ Óptimo'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'right' }}><strong>VALOR TOTAL DEL INVENTARIO:</strong></td>
                          <td className="num"><strong>{money(stocks.reduce((acc, s) => acc + (Number(s.quantity) * Number(s.averageUnitCost || 0)), 0))}</strong></td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>

                    <div className="report-signature-block">
                      <div className="signature-box">
                        <div className="sig-line"></div>
                        <strong>Responsable de Inventario</strong>
                        <p>Nombre y firma de quien realizó el conteo</p>
                      </div>
                      <div className="signature-box">
                        <div className="sig-line"></div>
                        <strong>Administrador / Gerente</strong>
                        <p>Aprobación y sello de auditoría</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {inventorySubView === 'stocks' && (
                <>
              <div className="panel" style={{ marginBottom: '16px' }}>
                <div className="inventory-ops-bar">
                  <div className="catalog-search-box" style={{ maxWidth: '380px' }}>
                    <span style={{ fontSize: '14px', color: 'var(--muted)' }}>🔍</span>
                    <input
                      type="text"
                      placeholder="Buscar por insumo o unidad..."
                      value={inventorySearch}
                      onChange={(e) => setInventorySearch(e.target.value)}
                    />
                    {inventorySearch && (
                      <button
                        type="button"
                        onClick={() => setInventorySearch('')}
                        style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0 }}
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="catalog-category-pills">
                    <button
                      type="button"
                      className={inventoryStockFilter === 'all' ? 'active' : ''}
                      onClick={() => setInventoryStockFilter('all')}
                    >
                      Todos ({stocks.length})
                    </button>
                    <button
                      type="button"
                      className={inventoryStockFilter === 'low' ? 'active' : ''}
                      onClick={() => setInventoryStockFilter('low')}
                      style={inventoryStockFilter === 'low' ? { borderColor: 'var(--danger)', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.12)' } : {}}
                    >
                      ⚠️ Stock Bajo ({lowStock.length})
                    </button>
                    <button
                      type="button"
                      className={inventoryStockFilter === 'ok' ? 'active' : ''}
                      onClick={() => setInventoryStockFilter('ok')}
                    >
                      ✓ Óptimo ({stocks.length - lowStock.length})
                    </button>
                  </div>

                  <div className="inventory-ops-actions">
                    <button
                      type="button"
                      className="coffee-primary compact"
                      onClick={() => {
                        if (stocks.length > 0) {
                          setQuickRestockStock(stocks[0]);
                          setQuickRestockAmount('');
                          setQuickRestockCost(String(stocks[0].averageUnitCost || ''));
                        }
                      }}
                      disabled={stocks.length === 0}
                    >
                      📥 + Entrada de Stock / Compra
                    </button>
                    <button
                      type="button"
                      className="table-quick-chip"
                      style={{ padding: '8px 12px', borderColor: '#ef4444', color: '#ef4444' }}
                      onClick={() => {
                        if (stocks.length > 0) {
                          setMermaStock(stocks[0]);
                          setMermaQuantity('');
                          setMermaReason('Caducidad');
                        }
                      }}
                      disabled={stocks.length === 0}
                    >
                      ⚠️ Registrar Merma
                    </button>
                    <button
                      type="button"
                      className="coffee-link"
                      onClick={() => {
                        setView('setup');
                        setSetupTab('ingredients');
                      }}
                      title="Crear nuevos insumos base o editar fórmulas de sub-recetas"
                    >
                      ⚙️ Maestro de Insumos →
                    </button>
                  </div>
                </div>

                <div className="panel-title" style={{ marginTop: '12px', borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                  <div>
                    <small>EXISTENCIAS OPERATIVAS</small>
                    <h3>Materias Primas e Insumos ({filteredStocks.length})</h3>
                  </div>
                  <span>{filteredStocks.length} de {stocks.length} mostrados</span>
                </div>

                <div className="stock-grid" style={{ marginTop: '14px' }}>
                  {filteredStocks.map((stock) => {
                    const isLow = Number(stock.quantity) <= Number(stock.minQuantity);
                    const recipe = inventoryRecipes.find((r) => r.outputIngredient.id === stock.ingredient.id);
                    return (
                      <article key={stock.id} className={isLow ? 'low' : ''}>
                        <div>
                          <div>
                            <strong>{stock.ingredient.name}</strong>
                            <small>{stock.ingredient.unit}</small>
                          </div>
                          {recipe && (
                            <span
                              className={`recipe-badge ${recipe.deductMode === 'auto_on_sale' ? 'auto' : recipe.deductMode === 'hybrid' ? 'hybrid' : 'manual'}`}
                              title={`Modo de descuento: ${recipe.deductMode}`}
                            >
                              {recipe.deductMode === 'auto_on_sale' && '⚡ Auto en venta'}
                              {recipe.deductMode === 'hybrid' && '🔄 Híbrido'}
                              {recipe.deductMode === 'manual_prep' && '👨‍🍳 Manual'}
                            </span>
                          )}
                        </div>
                        <b>{Number(stock.quantity).toLocaleString('es-MX')} <span style={{ fontSize: '13px', fontWeight: 400, color: 'var(--muted)' }}>{stock.ingredient.unit}</span></b>
                        <p>Mínimo: {Number(stock.minQuantity).toLocaleString('es-MX')} · Costo prom.: {money(stock.averageUnitCost)}</p>
                        {isLow && <span style={{ color: 'var(--danger)', fontSize: '11px', fontWeight: 700 }}>⚠️ Reponer pronto</span>}
                        <div className="stock-actions" style={{ display: 'grid', gridTemplateColumns: recipe ? '1fr 1fr' : '1.3fr 1fr', gap: '6px' }}>
                          <button
                            type="button"
                            className="coffee-primary compact"
                            onClick={() => {
                              setQuickRestockStock(stock);
                              setQuickRestockAmount('');
                              setQuickRestockCost(String(stock.averageUnitCost || ''));
                            }}
                          >
                            📥 + Entrada
                          </button>
                          <button type="button" onClick={() => setEditingStock(stock)}>Editar</button>
                          {recipe && (
                            <button
                              type="button"
                              className="stock-btn-prepare"
                              onClick={() => executeInventoryRecipe(recipe)}
                              title="Registrar preparación de unidades de este ingrediente"
                            >
                              Preparar
                            </button>
                          )}
                          {recipe && (
                            <button
                              type="button"
                              className="stock-btn-subrecipe"
                              onClick={() => openIngredientRecipe(stock)}
                              title="Ver o modificar receta de este ingrediente"
                            >
                              ⚙ Receta
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {filteredStocks.length === 0 && (
                    <div className="blank-state">
                      {stocks.length === 0 ? 'No hay insumos registrados en el inventario.' : 'No se encontraron insumos con los filtros seleccionados.'}
                    </div>
                  )}
                </div>
              </div>

              {recipeStock && (
                <div className="panel coffee-form" style={{ marginTop: '20px', border: '2px solid var(--green)', background: 'var(--paper)' }}>
                  <div className="panel-title">
                    <div>
                      <small style={{ color: 'var(--green-2)', fontWeight: 700, letterSpacing: '1px' }}>RECETA DEL INGREDIENTE</small>
                      <h3>Receta para: {recipeStock.ingredient.name} ({recipeStock.ingredient.unit})</h3>
                    </div>
                    <button type="button" className="coffee-link" onClick={() => resetInventoryRecipeEditor()}>
                      Cerrar ✕
                    </button>
                  </div>
                  <p className="field-help" style={{ marginBottom: '16px' }}>
                    Configura de qué insumos primarios se compone <strong>{recipeStock.ingredient.name}</strong> y cómo se descontará al operar el negocio.
                  </p>

                  <form onSubmit={submitInventoryRecipe} style={{ display: 'grid', gap: '16px' }}>
                    <div>
                      <label style={{ fontWeight: 700, marginBottom: '8px' }}>¿Cómo quieres que se descuente el inventario?</label>
                      <div style={{ display: 'grid', gap: '10px' }}>
                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 14px', border: '1px solid var(--line)', borderRadius: '8px', cursor: 'pointer', background: inventoryRecipeDraft.deductMode === 'auto_on_sale' ? 'var(--green-soft)' : 'var(--paper)' }}>
                          <input
                            type="radio"
                            name="deductMode"
                            value="auto_on_sale"
                            checked={inventoryRecipeDraft.deductMode === 'auto_on_sale'}
                            onChange={() => setInventoryRecipeDraft((c) => ({ ...c, deductMode: 'auto_on_sale' }))}
                            style={{ width: 'auto', minHeight: 'auto', marginTop: '3px' }}
                          />
                          <div>
                            <strong>⚡ Descuento automático al vender en POS (Sub-receta)</strong>
                            <p style={{ margin: '2px 0 0', color: 'var(--muted)', fontSize: '12px' }}>
                              Al vender cualquier producto que use {recipeStock.ingredient.name}, el sistema descuenta automáticamente sus insumos primarios del inventario. No requiere preparar existencias con anticipación.
                            </p>
                          </div>
                        </label>

                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 14px', border: '1px solid var(--line)', borderRadius: '8px', cursor: 'pointer', background: inventoryRecipeDraft.deductMode === 'hybrid' ? 'var(--green-soft)' : 'var(--paper)' }}>
                          <input
                            type="radio"
                            name="deductMode"
                            value="hybrid"
                            checked={inventoryRecipeDraft.deductMode === 'hybrid'}
                            onChange={() => setInventoryRecipeDraft((c) => ({ ...c, deductMode: 'hybrid' }))}
                            style={{ width: 'auto', minHeight: 'auto', marginTop: '3px' }}
                          />
                          <div>
                            <strong>🔄 Híbrido / Inteligente</strong>
                            <p style={{ margin: '2px 0 0', color: 'var(--muted)', fontSize: '12px' }}>
                              Si tienes {recipeStock.ingredient.name} en existencia, consume ese stock primero. Si no alcanza o está en 0, descuenta automáticamente los insumos primarios de su receta en la venta.
                            </p>
                          </div>
                        </label>

                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '10px 14px', border: '1px solid var(--line)', borderRadius: '8px', cursor: 'pointer', background: inventoryRecipeDraft.deductMode === 'manual_prep' ? 'var(--green-soft)' : 'var(--paper)' }}>
                          <input
                            type="radio"
                            name="deductMode"
                            value="manual_prep"
                            checked={inventoryRecipeDraft.deductMode === 'manual_prep'}
                            onChange={() => setInventoryRecipeDraft((c) => ({ ...c, deductMode: 'manual_prep' }))}
                            style={{ width: 'auto', minHeight: 'auto', marginTop: '3px' }}
                          />
                          <div>
                            <strong>👨‍🍳 Preparación manual</strong>
                            <p style={{ margin: '2px 0 0', color: 'var(--muted)', fontSize: '12px' }}>
                              Solo descuenta insumos cuando pulses el botón &quot;Preparar&quot; para registrar piezas elaboradas que se suman a la existencia.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="form-row">
                      <label>
                        Nombre descriptivo (opcional)
                        <input
                          value={inventoryRecipeDraft.name}
                          onChange={(event) => setInventoryRecipeDraft((c) => ({ ...c, name: event.target.value }))}
                          placeholder={`Receta de ${recipeStock.ingredient.name}`}
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Cantidad de {recipeStock.ingredient.name} que rinde esta proporción
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={inventoryRecipeDraft.outputQuantity}
                          onChange={(event) => setInventoryRecipeDraft((c) => ({ ...c, outputQuantity: event.target.value }))}
                          required
                        />
                      </label>
                    </div>

                    <fieldset>
                      <legend>Insumos necesarios para producir {inventoryRecipeDraft.outputQuantity} {recipeStock.ingredient.unit} de {recipeStock.ingredient.name}</legend>
                      {inventoryRecipeRows.map((row, index) => (
                        <div className="builder-row" key={index}>
                          <select
                            value={row.ingredientId}
                            onChange={(event) => setInventoryRecipeRows((rows) => rows.map((item, i) => i === index ? { ...item, ingredientId: event.target.value } : item))}
                            required
                          >
                            <option value="">Selecciona ingrediente de consumo</option>
                            {stocks
                              .filter((s) => s.ingredient.id !== recipeStock.ingredient.id)
                              .map((s) => (
                                <option key={s.ingredient.id} value={s.ingredient.id}>
                                  {s.ingredient.name} ({s.ingredient.unit})
                                </option>
                              ))}
                          </select>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            placeholder="Cantidad consumida"
                            value={row.quantity}
                            onChange={(event) => setInventoryRecipeRows((rows) => rows.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))}
                            required
                          />
                          <button
                            type="button"
                            disabled={inventoryRecipeRows.length === 1}
                            onClick={() => setInventoryRecipeRows((rows) => rows.filter((_, i) => i !== index))}
                            title="Quitar insumo"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="coffee-link"
                        onClick={() => setInventoryRecipeRows((rows) => [...rows, { ingredientId: '', quantity: '1' }])}
                      >
                        + Añadir otro insumo a la receta
                      </button>
                    </fieldset>

                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '10px' }}>
                      <button className="coffee-primary" disabled={busy}>
                        {editingInventoryRecipeId ? 'Guardar cambios de la receta' : `Guardar receta de ${recipeStock.ingredient.name}`}
                      </button>
                      {editingInventoryRecipeId && (
                        <button
                          type="button"
                          className="delete-product-button"
                          disabled={busy}
                          onClick={() => {
                            const rec = inventoryRecipes.find((r) => r.id === editingInventoryRecipeId);
                            if (rec) deleteInventoryRecipe(rec);
                          }}
                        >
                          Eliminar receta
                        </button>
                      )}
                      <button type="button" className="coffee-link" onClick={() => resetInventoryRecipeEditor()}>
                        Cancelar
                      </button>
                    </div>
                  </form>
                </div>
              )}
                </>
              )}
            </div>
          )}

          {view === 'inventory' && branchId && inventorySubView === 'stocks' && (
            <div className="page-stack">
              <div className="panel table-panel">
                <div className="panel-title"><h3>Historial de movimientos</h3><span>{inventoryMovements.length} recientes</span></div>
                {inventoryMovements.length === 0 ? <p>No hay movimientos registrados todavía.</p> : <div className="recent-sales-list">{inventoryMovements.map((movement) => <article className="recent-sale" key={movement.id}><div><strong>{movement.stock.ingredient.name} · {movement.type}</strong><small>{new Date(movement.createdAt).toLocaleString('es-MX')} · {movement.reason || movement.note || 'Sin motivo'} · Costo: {money(movement.unitCost ?? 0)}</small></div><b className={Number(movement.quantity) < 0 ? 'negative' : ''}>{Number(movement.quantity) > 0 ? '+' : ''}{Number(movement.quantity).toLocaleString('es-MX')} {movement.stock.ingredient.unit}</b><span>{movement.actor ? `${movement.actor.firstName} ${movement.actor.lastName}` : 'Sistema'}</span></article>)}</div>}
              </div>
              <form className="panel coffee-form" onSubmit={(event) => {
                event.preventDefault();
                const formElement = event.currentTarget;
                const form = new FormData(formElement);
                const stock = stocks.find((item) => item.id === String(form.get('stockId')));
                if (!stock) return;
                void run(async () => {
                  await apiRequest(`/inventory/stocks/${stock.id}/movements`, { method: 'POST', body: JSON.stringify({ type: form.get('type'), quantity: Number(form.get('quantity')), unitCost: Number(form.get('unitCost') || 0), reason: form.get('reason') }) });
                  formElement.reset();
                  await Promise.all([loadStocks(), loadInventoryMovements()]);
                }, 'Movimiento registrado.');
              }}>
                <h3>Registrar movimiento</h3>
                <div className="form-row"><label>Ingrediente<select name="stockId" required><option value="">Selecciona</option>{stocks.map((stock) => <option key={stock.id} value={stock.id}>{stock.ingredient.name}</option>)}</select></label><label>Tipo<select name="type" defaultValue="salida"><option value="entrada">Entrada</option><option value="salida">Salida</option><option value="ajuste">Ajuste positivo</option><option value="merma">Merma</option></select></label></div>
                <div className="form-row"><label>Cantidad<input name="quantity" type="number" min="0.0001" step="any" required /></label><label>Costo unitario<input name="unitCost" type="number" min="0" step="any" defaultValue="0" /></label></div>
                <label>Motivo<input name="reason" maxLength={250} placeholder="Ej. desperdicio, reposición..." /></label>
                <button className="coffee-primary compact" disabled={busy || stocks.length === 0}>Guardar movimiento</button>
              </form>
            </div>
          )}

          {view === 'catalog' && branchId && (
            <div className="page-stack">
              <div className="intro"><div><small>MENÚ CONFIGURABLE</small><h2>Categorías, productos, recetas y extras</h2><p>El precio y el consumo de inventario se guardan en el producto. Los extras pueden sumar precio y descontar otro ingrediente.</p></div></div>
              <div className="catalog-layout">
                {/* ── GESTOR VISUAL Y REORDENAMIENTO DE CATEGORÍAS ── */}
                <div className="panel catalog-top-panel">
                  <div className="panel-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <small>ORDEN Y CATEGORÍAS DEL MENÚ</small>
                      <h3>🏷️ Gestor de Categorías ({catalog.length})</h3>
                    </div>
                    <form onSubmit={submitCategory} style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input name="name" placeholder="Nueva categoría..." style={{ minWidth: '170px', padding: '6px 10px', fontSize: '12px' }} required />
                      <input name="color" type="color" defaultValue="#C87B45" style={{ width: '36px', height: '32px', padding: '2px', border: '1px solid var(--line)', borderRadius: '6px', cursor: 'pointer' }} title="Color de la categoría" />
                      <button className="coffee-primary compact" disabled={busy}>+ Crear</button>
                    </form>
                  </div>
                  <p className="field-help" style={{ margin: '-4px 0 6px' }}>
                    Usa las flechas ◀ y ▶ para cambiar el orden en que se mostrarán las pestañas en el Punto de Venta (POS).
                  </p>
                  <div className="category-manager-grid">
                    {catalog.map((cat, idx) => (
                      <div className="category-chip-item" key={cat.id}>
                        <div className="category-chip-info">
                          <i style={{ background: cat.color }} />
                          <strong>{cat.name}</strong>
                          <span>({cat.products.length})</span>
                        </div>
                        <div className="category-chip-actions">
                          <button
                            type="button"
                            title="Mover a la izquierda / antes"
                            disabled={idx === 0 || busy}
                            onClick={() => handleMoveCategory(cat.id, 'prev')}
                          >
                            ◀
                          </button>
                          <button
                            type="button"
                            title="Mover a la derecha / después"
                            disabled={idx === catalog.length - 1 || busy}
                            onClick={() => handleMoveCategory(cat.id, 'next')}
                          >
                            ▶
                          </button>
                          <button
                            type="button"
                            title="Editar nombre y color"
                            disabled={busy}
                            onClick={() => setEditingCategory(cat)}
                          >
                            ✏️
                          </button>
                          <button
                            type="button"
                            title="Eliminar categoría"
                            disabled={busy}
                            onClick={() => setCategoryToDelete(cat)}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))}
                    {catalog.length === 0 && <p className="field-help">No hay categorías registradas todavía.</p>}
                  </div>
                </div>

                {/* ── MODO 1: CATÁLOGO ORDENADO EN CUADRÍCULA CON BÚSQUEDA Y FILTROS ── */}
                {catalogViewMode === 'list' && (
                  <div className="panel">
                    <div className="catalog-filter-bar">
                      <div className="catalog-search-box">
                        <span style={{ fontSize: '14px', color: 'var(--muted)' }}>🔍</span>
                        <input
                          type="text"
                          placeholder="Buscar productos por nombre o descripción..."
                          value={catalogSearch}
                          onChange={(e) => setCatalogSearch(e.target.value)}
                        />
                        {catalogSearch && (
                          <button
                            type="button"
                            onClick={() => setCatalogSearch('')}
                            style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 0 }}
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        className="coffee-primary"
                        onClick={() => {
                          resetProductEditor(catalogCategoryFilter || (catalog[0]?.id ?? ''));
                          setCatalogViewMode('builder');
                        }}
                        disabled={catalog.length === 0}
                      >
                        + Nuevo Producto
                      </button>
                    </div>

                    <div className="catalog-category-pills">
                      <button
                        type="button"
                        className={!catalogCategoryFilter ? 'active' : ''}
                        onClick={() => setCatalogCategoryFilter('')}
                      >
                        Todas ({catalog.reduce((acc, c) => acc + c.products.length, 0)})
                      </button>
                      {catalog.map((cat) => (
                        <button
                          type="button"
                          key={cat.id}
                          className={catalogCategoryFilter === cat.id ? 'active' : ''}
                          onClick={() => setCatalogCategoryFilter(cat.id)}
                        >
                          <i style={{ width: '8px', height: '8px', borderRadius: '50%', background: cat.color, display: 'inline-block' }} />
                          {cat.name} ({cat.products.length})
                        </button>
                      ))}
                    </div>

                    <div className="panel-title" style={{ marginTop: '14px', borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                      <div>
                        <small>CATÁLOGO DE PRODUCTOS</small>
                        <h3>Productos Registrados ({filteredCatalogProducts.length})</h3>
                      </div>
                      <span>{filteredCatalogProducts.length} producto(s)</span>
                    </div>

                    <div className="catalog-products-grid" style={{ marginTop: '14px' }}>
                      {filteredCatalogProducts.map((product) => (
                        <article className="catalog-product-card" key={product.id}>
                          <div className="catalog-product-card-head">
                            <div>
                              <span className="catalog-product-category-tag">
                                <i style={{ background: product.categoryColor }} />
                                {product.categoryName}
                              </span>
                              <strong style={{ display: 'block', marginTop: '4px' }}>{product.name}</strong>
                            </div>
                            <span className="price-badge">{money(product.price)}</span>
                          </div>

                          {product.description && (
                            <p className="catalog-product-desc">{product.description}</p>
                          )}

                          <div className="catalog-product-meta">
                            <span className="catalog-product-meta-pill">
                              📦 {product.ingredients.length} {product.ingredients.length === 1 ? 'insumo' : 'insumos'}
                            </span>
                            <span className="catalog-product-meta-pill">
                              ⚙️ {product.modifierGroups.length} {product.modifierGroups.length === 1 ? 'grupo extra' : 'grupos extras'}
                            </span>
                            {product.modifierGroups.some((g) => g.options.length > 0) && (
                              <span className="catalog-product-meta-pill">
                                ✨ {product.modifierGroups.reduce((acc, g) => acc + g.options.length, 0)} opciones
                              </span>
                            )}
                          </div>

                          <div className="catalog-product-card-actions">
                            <button
                              type="button"
                              className="edit-btn"
                              onClick={() => beginEditProduct(product.categoryId, product)}
                            >
                              ✏️ Modificar
                            </button>
                            <button
                              type="button"
                              className="del-btn"
                              onClick={() => setDeletingProduct(product)}
                            >
                              🗑️ Eliminar
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>

                    {filteredCatalogProducts.length === 0 && (
                      <div className="blank-state" style={{ marginTop: '16px' }}>
                        {catalog.length === 0
                          ? 'Crea una categoría arriba para empezar a registrar productos.'
                          : 'No se encontraron productos con los filtros seleccionados.'}
                      </div>
                    )}
                  </div>
                )}

                {/* ── MODO 2: EDITOR / BUILDER DE PRODUCTOS Y RECETAS ── */}
                {catalogViewMode === 'builder' && (
                  <div>
                    <div style={{ marginBottom: '12px' }}>
                      <button
                        type="button"
                        className="coffee-link"
                        onClick={() => resetProductEditor()}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
                      >
                        ← Volver al Catálogo de Productos
                      </button>
                    </div>
                    <form className="panel coffee-form product-builder" onSubmit={submitProduct}>
                      <div className="panel-title">
                        <div>
                          <small>{editingProduct ? 'EDITAR PRODUCTO' : 'NUEVO PRODUCTO'}</small>
                          <h3>{editingProduct ? `Corrige ${editingProduct.name}` : 'Configura lo que vendes'}</h3>
                        </div>
                        <button type="button" className="coffee-link" onClick={() => resetProductEditor()}>
                          Cancelar y volver
                        </button>
                      </div>
                      <div className="form-row">
                        <label>
                          Categoría
                          <select
                            name="categoryId"
                            value={productDraft.categoryId}
                            onChange={(event) => setProductDraft((current) => ({ ...current, categoryId: event.target.value }))}
                            required
                          >
                            <option value="">Selecciona</option>
                            {catalog.map((category) => (
                              <option key={category.id} value={category.id}>{category.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Precio base
                          <input
                            name="price"
                            type="number"
                            step="0.01"
                            min="0"
                            value={productDraft.price}
                            onChange={(event) => setProductDraft((current) => ({ ...current, price: event.target.value }))}
                            required
                          />
                        </label>
                      </div>
                      <label>
                        Nombre
                        <input
                          name="name"
                          placeholder="Capuchino de la Casa"
                          value={productDraft.name}
                          onChange={(event) => setProductDraft((current) => ({ ...current, name: event.target.value }))}
                          required
                        />
                      </label>
                      <label>
                        Descripción
                        <input
                          name="description"
                          placeholder="Café espresso con leche espumada y jarabe artesanal"
                          value={productDraft.description}
                          onChange={(event) => setProductDraft((current) => ({ ...current, description: event.target.value }))}
                        />
                      </label>
                      <fieldset>
                        <legend>Receta base que se descuenta por unidad</legend>
                        {recipeRows.map((row, index) => (
                          <div className="builder-row" key={index}>
                            <select
                              value={row.ingredientId}
                              onChange={(event) => updateRecipe(index, 'ingredientId', event.target.value)}
                            >
                              <option value="">Ingrediente</option>
                              {stocks.map((stock) => (
                                <option key={stock.ingredient.id} value={stock.ingredient.id}>
                                  {stock.ingredient.name} ({stock.ingredient.unit})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={row.quantity}
                              onChange={(event) => updateRecipe(index, 'quantity', Number(event.target.value))}
                            />
                            <button
                              type="button"
                              onClick={() => setRecipeRows((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="coffee-link"
                          onClick={() => setRecipeRows((rows) => [...rows, { ingredientId: '', quantity: 1 }])}
                        >
                          + Añadir ingrediente a la receta
                        </button>
                      </fieldset>
                      <fieldset>
                        <legend>Opciones y extras</legend>
                        <p className="field-help">Cada opción puede sumar precio y consumir un ingrediente. El máximo indica cuántas opciones puede elegir el cliente.</p>
                        {modifierGroups.map((group, groupIndex) => (
                          <div className="modifier-builder" key={groupIndex}>
                            <div className="builder-row group-head">
                              <input
                                placeholder="Grupo: Tipo de leche, tamaño, jarabe…"
                                value={group.name}
                                onChange={(event) => updateGroup(groupIndex, 'name', event.target.value)}
                              />
                              <label className="check-label">
                                <input
                                  type="checkbox"
                                  checked={group.required}
                                  onChange={(event) => updateGroup(groupIndex, 'required', event.target.checked)}
                                />
                                Obligatorio
                              </label>
                              <input
                                aria-label="Máximo"
                                title="Cantidad máxima que puede elegir el cliente"
                                type="number"
                                min="1"
                                value={group.maxSelections}
                                onChange={(event) => updateGroup(groupIndex, 'maxSelections', Number(event.target.value))}
                              />
                              <button
                                type="button"
                                title="Eliminar grupo"
                                onClick={() => setModifierGroups((groups) => groups.filter((_, index) => index !== groupIndex))}
                              >
                                ×
                              </button>
                            </div>
                            {group.options.map((option, optionIndex) => (
                              <div className="option-row" key={option.id ?? optionIndex}>
                                <input
                                  placeholder="Opción: Leche de almendra, shot extra…"
                                  value={option.name}
                                  onChange={(event) => updateOption(groupIndex, optionIndex, 'name', event.target.value)}
                                />
                                <input
                                  aria-label="Precio extra"
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  placeholder="+ precio"
                                  value={option.priceDelta}
                                  onChange={(event) => updateOption(groupIndex, optionIndex, 'priceDelta', Number(event.target.value))}
                                />
                                <select
                                  value={option.ingredientId}
                                  onChange={(event) => updateOption(groupIndex, optionIndex, 'ingredientId', event.target.value)}
                                >
                                  <option value="">Sin consumo extra</option>
                                  {stocks.map((stock) => (
                                    <option key={stock.ingredient.id} value={stock.ingredient.id}>
                                      {stock.ingredient.name} ({stock.ingredient.unit})
                                    </option>
                                  ))}
                                </select>
                                <input
                                  aria-label="Consumo"
                                  title="Cantidad que se descontará del inventario"
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={option.quantity}
                                  onChange={(event) => updateOption(groupIndex, optionIndex, 'quantity', Number(event.target.value))}
                                />
                                <button
                                  type="button"
                                  className="remove-option"
                                  title={`Eliminar opción ${option.name || ''}`}
                                  onClick={() => removeOption(groupIndex, optionIndex)}
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              className="coffee-link"
                              onClick={() => setModifierGroups((groups) => groups.map((item, index) => index === groupIndex ? { ...item, options: [...item.options, { name: '', priceDelta: 0, ingredientId: '', quantity: 0 }] } : item))}
                            >
                              + Añadir opción
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="coffee-link"
                          onClick={() => setModifierGroups((groups) => [...groups, blankModifierGroup()])}
                        >
                          + Añadir grupo de opciones
                        </button>
                      </fieldset>
                      <div className="product-actions">
                        <button className="coffee-primary" disabled={busy || catalog.length === 0}>
                          {editingProduct ? 'Guardar cambios de producto y receta' : 'Guardar producto'}
                        </button>
                        {editingProduct && (
                          <button
                            type="button"
                            className="delete-product-button"
                            disabled={busy}
                            onClick={() => setDeletingProduct(editingProduct)}
                          >
                            Eliminar producto
                          </button>
                        )}
                        <button
                          type="button"
                          className="coffee-link"
                          onClick={() => resetProductEditor()}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          )}

          {view === 'cash' && terminalId && (
            <div className="page-stack">
              <div className="intro"><div><small>CONTROL DE EFECTIVO</small><h2>{cashSession ? 'Caja abierta' : 'Abre tu caja para comenzar'}</h2><p>El cierre compara el efectivo esperado con el contado y muestra las existencias que debes reponer.</p></div></div>
              {!cashSession ? (
                <form className="panel coffee-form cash-card" onSubmit={openCash}>
                  <div className="cash-symbol">$</div><h3>Fondo inicial</h3><p>Escribe cuánto efectivo hay en caja antes de la primera venta.</p>
                  <label>Efectivo inicial<input name="openingAmount" type="number" step="0.01" min="0" defaultValue="0" required /></label>
                  <button className="coffee-primary" disabled={busy}>Abrir caja y comenzar</button>
                </form>
              ) : (
                <>
                  <div className="cash-columns">
                    <div className="panel cash-status-card">
                      <small>TURNO ACTUAL · {cashSession.terminal.name}</small>
                      <h3>Efectivo esperado en caja</h3>
                      <strong>{money(cashSession.expectedCashNow ?? cashSession.openingAmount)}</strong>
                      <div className="cash-breakdown-list">
                        <div><span>Fondo inicial</span><b>{money(cashSession.openingAmount)}</b></div>
                        <div><span>(+) Ventas efectivo</span><b>{money(cashSession.cashSalesTotal ?? 0)}</b></div>
                        <div><span>(+) Entradas caja chica</span><b style={{ color: 'var(--green)' }}>+{money(cashSession.cashInTotal ?? 0)}</b></div>
                        <div><span>(−) Retiros / Gastos</span><b style={{ color: 'var(--danger)' }}>−{money(cashSession.cashOutTotal ?? 0)}</b></div>
                        <div><span>Propinas del turno</span><b>{money(cashSession.tipsTotal ?? 0)}</b></div>
                      </div>
                      <p>Abierta {new Date(cashSession.openedAt).toLocaleString('es-MX')}</p>
                      <button className="coffee-primary compact" onClick={() => setView('pos')}>Ir a vender</button>
                    </div>

                    <form className="panel coffee-form" onSubmit={submitCashMovement}>
                      <small>CAJA CHICA</small>
                      <h3>Entradas y Retiros de Efectivo</h3>
                      <p>Registra gastos (hielo, leche, proveedor) o ingresos de cambio para que tu Corte Z cuadre exacto.</p>
                      <div className="table-quick-chips">
                        <button
                          type="button"
                          className={`table-quick-chip${cashMovementType === 'out' ? ' selected' : ''}`}
                          onClick={() => setCashMovementType('out')}
                        >
                          ➖ Retiro / Gasto
                        </button>
                        <button
                          type="button"
                          className={`table-quick-chip${cashMovementType === 'in' ? ' selected' : ''}`}
                          onClick={() => setCashMovementType('in')}
                        >
                          ➕ Entrada de Efectivo
                        </button>
                      </div>
                      <div className="form-row">
                        <label>
                          Monto ($)
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={cashMovementAmount}
                            onChange={(e) => setCashMovementAmount(e.target.value)}
                            placeholder="$0.00"
                            required
                          />
                        </label>
                        <label>
                          Motivo *
                          <input
                            type="text"
                            minLength={2}
                            maxLength={200}
                            value={cashMovementReason}
                            onChange={(e) => setCashMovementReason(e.target.value)}
                            placeholder={cashMovementType === 'out' ? 'Ej. Compra de hielo, proveedor...' : 'Ej. Cambio en caja...'}
                            required
                          />
                        </label>
                      </div>
                      <div className="table-quick-chips">
                        {(cashMovementType === 'out'
                          ? ['Compra de hielo', 'Compra de leche', 'Pago a proveedor', 'Insumos urgentes']
                          : ['Fondo extra / cambio', 'Devolución de gasto']
                        ).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            className="table-quick-chip"
                            onClick={() => setCashMovementReason(preset)}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <button className="coffee-primary" disabled={busy}>
                        {cashMovementType === 'out' ? '➖ Registrar Retiro / Gasto' : '➕ Registrar Entrada'}
                      </button>
                    </form>

                    <form className="panel coffee-form" onSubmit={closeCash}>
                      <small>CIERRE DE TURNO</small>
                      <h3>Finalizar día</h3>
                      <p>Cuenta todo el efectivo físico antes de cerrar.</p>
                      <label>Efectivo contado<input name="countedCash" type="number" min="0" step="0.01" required /></label>
                      <button className="danger-button" disabled={busy}>Cerrar caja y ver resumen</button>
                    </form>
                  </div>

                  {cashSession.movements && cashSession.movements.length > 0 && (
                    <div className="panel table-panel">
                      <div className="panel-title">
                        <h3>Movimientos de Caja Chica del turno</h3>
                        <span>{cashSession.movements.length} movimiento(s)</span>
                      </div>
                      <div className="recent-sales-list">
                        {cashSession.movements.map((mov) => (
                          <article className="recent-sale" key={mov.id}>
                            <div>
                              <strong>{mov.type === 'out' ? '➖ Retiro / Gasto' : '➕ Entrada'} · {mov.reason}</strong>
                              <small>{new Date(mov.createdAt).toLocaleString('es-MX')} · {mov.actorName || 'Cajero'}</small>
                            </div>
                            <b className={mov.type === 'out' ? 'negative' : ''} style={{ color: mov.type === 'in' ? 'var(--green)' : undefined }}>
                              {mov.type === 'out' ? `−${money(mov.amount)}` : `+${money(mov.amount)}`}
                            </b>
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
              {closeSummary && (
                <div className="panel close-summary">
                  <div className="panel-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3>Resumen del cierre de turno</h3>
                    <button
                      type="button"
                      className="coffee-primary compact"
                      onClick={() =>
                        setPrintCorteZ({
                          id: 'cierre-actual',
                          openingAmount: '0',
                          status: 'closed',
                          openedAt: new Date().toISOString(),
                          closedAt: new Date().toISOString(),
                          branch: branches.find((b) => b.id === branchId) || { id: branchId, name: 'Sucursal', companyId: '' },
                          terminal: terminals.find((t) => t.id === terminalId) || { id: terminalId, name: 'Terminal', branchId },
                          expectedCash: closeSummary.expectedCash,
                          countedCash: closeSummary.countedCash,
                          difference: closeSummary.difference,
                          salesTotal: closeSummary.salesTotal,
                          tipsTotal: closeSummary.tipsTotal ?? '0',
                          cashInTotal: closeSummary.cashInTotal ?? '0',
                          cashOutTotal: closeSummary.cashOutTotal ?? '0',
                          saleCount: closeSummary.saleCount,
                        })
                      }
                    >
                      🖨️ Imprimir Corte Z
                    </button>
                  </div>
                  <div>
                    <span><small>Ventas</small><b>{closeSummary.saleCount}</b></span>
                    <span><small>Total vendido</small><b>{money(closeSummary.salesTotal)}</b></span>
                    <span><small>Efectivo</small><b>{money(closeSummary.cashSalesTotal)}</b></span>
                    <span><small>Tarjeta</small><b>{money(closeSummary.cardSalesTotal)}</b></span>
                    <span><small>Transferencia</small><b>{money(closeSummary.transferSalesTotal)}</b></span>
                    <span><small>Propinas</small><b>{money(closeSummary.tipsTotal ?? 0)}</b></span>
                    <span><small>(+) Entradas caja chica</small><b>+{money(closeSummary.cashInTotal ?? 0)}</b></span>
                    <span><small>(−) Retiros / Gastos</small><b className="negative">−{money(closeSummary.cashOutTotal ?? 0)}</b></span>
                    <span><small>Efectivo esperado</small><b>{money(closeSummary.expectedCash)}</b></span>
                    <span><small>Diferencia</small><b className={Number(closeSummary.difference) < 0 ? 'negative' : ''}>{money(closeSummary.difference)}</b></span>
                  </div>
                  <h4>Necesitas reponer</h4>
                  {closeSummary.lowStock.length ? (
                    closeSummary.lowStock.map((stock) => (
                      <p key={stock.id}>{stock.ingredient.name}: quedan {Number(stock.quantity)} {stock.ingredient.unit}</p>
                    ))
                  ) : (
                    <p>Todo el inventario está por encima de sus mínimos.</p>
                  )}
                </div>
              )}
              {salesSummary && (
                <div className="panel close-summary">
                  <h3>Resumen de ventas</h3>
                  <div>
                    <span><small>Ventas</small><b>{salesSummary.saleCount}</b></span>
                    <span><small>Total general</small><b>{money(salesSummary.total)}</b></span>
                    <span><small>Costo</small><b>{money(salesSummary.costTotal)}</b></span>
                    <span><small>Utilidad bruta</small><b>{money(salesSummary.grossProfit)}</b></span>
                    <span><small>Margen</small><b>{Number(salesSummary.grossMargin).toFixed(2)}%</b></span>
                    <span><small>Efectivo</small><b>{money(salesSummary.cash)}</b></span>
                    <span><small>Tarjeta</small><b>{money(salesSummary.card)}</b></span>
                    <span><small>Transferencia</small><b>{money(salesSummary.transfer)}</b></span>
                  </div>
                  <h3>Ventas recientes</h3>
                  {recentSales.length === 0 ? (
                    <p>Todavía no hay ventas en esta caja.</p>
                  ) : (
                    recentSales.map((sale) => (
                      <article className="recent-sale" key={sale.id}>
                        <div>
                          <strong>Venta #{sale.folio}</strong>
                          <small>
                            {new Date(sale.createdAt).toLocaleString('es-MX')} · {sale.items.reduce((sum, item) => sum + item.quantity, 0)} producto(s) · utilidad {money(sale.grossProfit)} ({Number(sale.grossMargin).toFixed(2)}%)
                          </small>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <b>{money(sale.total)}</b>
                          <span>{paymentLabel(sale.paymentMethod)}</span>
                          <button
                            type="button"
                            className="coffee-link compact"
                            onClick={() => setReceipt(sale)}
                          >
                            🖨️ Ver Ticket
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {view === 'reports' && (
            <div className="page-stack reports-page">
              <div className="intro">
                <div><small>REGISTRO PERMANENTE DE VENTAS</small><h2>Ventas por Día, Semana y Mes</h2><p>Todas tus ventas quedan guardadas de forma permanente. Consulta cualquier periodo o reimprime tickets pasados.</p></div>
                <form className="report-filters" onSubmit={(event) => { event.preventDefault(); setReportPreset('custom'); void run(() => loadReports(), 'Reporte actualizado.'); }}>
                  <label>Desde<input type="date" value={reportFrom} onChange={(event) => { setReportFrom(event.target.value); setReportPreset('custom'); }} /></label>
                  <label>Hasta<input type="date" value={reportTo} onChange={(event) => { setReportTo(event.target.value); setReportPreset('custom'); }} /></label>
                  <button className="coffee-primary compact" disabled={busy}>Actualizar</button>
                  <button type="button" className="coffee-link" disabled={!reports} onClick={exportReportCsv}>Exportar CSV</button>
                  <button type="button" className="coffee-link" disabled={!reports} onClick={() => window.print()}>Imprimir / PDF</button>
                </form>
              </div>
              <div className="report-presets">
                {[
                  ['today', 'Hoy'],
                  ['week', 'Esta semana'],
                  ['month', 'Este mes'],
                  ['prevMonth', 'Mes anterior'],
                  ['90d', 'Últimos 90 días'],
                  ['year', 'Este año'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`table-quick-chip${reportPreset === key ? ' selected' : ''}`}
                    disabled={busy}
                    onClick={() => selectReportPreset(key as 'today' | 'week' | 'month' | 'prevMonth' | '90d' | 'year')}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {!reports ? <div className="panel empty-banner">Selecciona un periodo y actualiza para cargar el reporte.</div> : <>
                <div className="report-kpis">
                  <div className="panel"><small>Ventas</small><strong>{reports!.sales.count}</strong><span>{reports!.sales.units} productos vendidos</span></div>
                  <div className="panel"><small>Ingresos</small><strong>{money(reports!.sales.revenue)}</strong><span>Ticket promedio {money(reports!.sales.averageTicket)}</span></div>
                  <div className="panel"><small>Costo</small><strong>{money(reports!.sales.cost)}</strong><span>Inventario actual {money(reports!.inventory.value)}</span></div>
                  <div className="panel"><small>Utilidad bruta</small><strong>{money(reports!.sales.profit)}</strong><span>Margen {Number(reports!.sales.margin).toFixed(2)}%</span></div>
                </div>
                <section className="panel report-table">
                  <div className="panel-title">
                    <h3>Registro Histórico Permanente</h3>
                    <div className="report-period-tabs">
                      <button type="button" className={`table-quick-chip${reportPeriodTab === 'daily' ? ' selected' : ''}`} onClick={() => setReportPeriodTab('daily')}>📅 Por Día ({reports!.daily.length})</button>
                      <button type="button" className={`table-quick-chip${reportPeriodTab === 'weekly' ? ' selected' : ''}`} onClick={() => setReportPeriodTab('weekly')}>📆 Por Semana ({reports!.weekly?.length ?? 0})</button>
                      <button type="button" className={`table-quick-chip${reportPeriodTab === 'monthly' ? ' selected' : ''}`} onClick={() => setReportPeriodTab('monthly')}>🗓️ Por Mes ({reports!.monthly?.length ?? 0})</button>
                      <button type="button" className={`table-quick-chip${reportPeriodTab === 'tickets' ? ' selected' : ''}`} onClick={() => setReportPeriodTab('tickets')}>🧾 Tickets ({reportSalesHistory.length})</button>
                    </div>
                  </div>
                  {reportPeriodTab === 'daily' && (
                    reports!.daily.length === 0 ? <p>No hay ventas en este periodo.</p> : (
                      <div className="report-list">
                        {reports!.daily.map((day) => (
                          <article key={day.date}>
                            <div>
                              <strong>{new Date(`${day.date}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</strong>
                              <small>{day.count ?? 0} ticket(s) · {day.units} productos vendidos</small>
                            </div>
                            <span><b>{money(day.revenue)}</b><small>Utilidad {money(day.profit)} ({Number(day.margin).toFixed(1)}%)</small></span>
                          </article>
                        ))}
                      </div>
                    )
                  )}
                  {reportPeriodTab === 'weekly' && (
                    (!reports!.weekly || reports!.weekly.length === 0) ? <p>No hay ventas semanales en este periodo.</p> : (
                      <div className="report-list">
                        {reports!.weekly.map((week) => {
                          const start = new Date(`${week.weekStart}T12:00:00`);
                          const end = new Date(start);
                          end.setDate(start.getDate() + 6);
                          return (
                            <article key={week.weekStart}>
                              <div>
                                <strong>Semana del {start.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })} al {end.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}</strong>
                                <small>{week.count ?? 0} ticket(s) · {week.units} productos vendidos</small>
                              </div>
                              <span><b>{money(week.revenue)}</b><small>Utilidad {money(week.profit)} ({Number(week.margin).toFixed(1)}%)</small></span>
                            </article>
                          );
                        })}
                      </div>
                    )
                  )}
                  {reportPeriodTab === 'monthly' && (
                    (!reports!.monthly || reports!.monthly.length === 0) ? <p>No hay ventas mensuales en este periodo.</p> : (
                      <div className="report-list">
                        {reports!.monthly.map((m) => (
                          <article key={m.month}>
                            <div>
                              <strong style={{ textTransform: 'capitalize' }}>{new Date(`${m.month}-15T12:00:00`).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</strong>
                              <small>{m.count ?? 0} ticket(s) · {m.units} productos vendidos</small>
                            </div>
                            <span><b>{money(m.revenue)}</b><small>Utilidad {money(m.profit)} ({Number(m.margin).toFixed(1)}%)</small></span>
                          </article>
                        ))}
                      </div>
                    )
                  )}
                  {reportPeriodTab === 'tickets' && (() => {
                    const q = ticketSearch.trim().toLowerCase();
                    const filteredTickets = reportSalesHistory.filter((sale) => {
                      if (!q) return true;
                      const serial = formatTicketSerial(sale.folio, sale.createdAt, sale.id).toLowerCase();
                      const folioStr = String(sale.folio);
                      const itemsStr = sale.items.map((i) => i.productName.toLowerCase()).join(' ');
                      const payStr = paymentLabel(sale.paymentMethod).toLowerCase();
                      return (
                        serial.includes(q) ||
                        folioStr.includes(q.replace('#', '')) ||
                        itemsStr.includes(q) ||
                        payStr.includes(q) ||
                        sale.branch.name.toLowerCase().includes(q)
                      );
                    });
                    return (
                      <>
                        <div className="ticket-search-bar">
                          <input
                            type="text"
                            className="pos-search-input"
                            placeholder="🔍 Buscar ticket por número (#14), N° de serie (TCK-...), producto o método de pago..."
                            value={ticketSearch}
                            onChange={(e) => setTicketSearch(e.target.value)}
                          />
                          {ticketSearch && (
                            <button type="button" className="coffee-link compact" onClick={() => setTicketSearch('')}>Limpiar</button>
                          )}
                        </div>
                        {filteredTickets.length === 0 ? (
                          <p>No se encontraron tickets{ticketSearch ? ` para “${ticketSearch}”` : ' en este periodo'}.</p>
                        ) : (
                          <div className="report-list">
                            {filteredTickets.map((sale) => {
                              const serial = formatTicketSerial(sale.folio, sale.createdAt, sale.id);
                              return (
                                <article key={sale.id}>
                                  <div>
                                    <strong>Ticket #{sale.folio} · <span className="ticket-serial-pill">{serial}</span></strong>
                                    <small>
                                      {new Date(sale.createdAt).toLocaleString('es-MX')} · {sale.branch.name} ({sale.terminal.name}) · {sale.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                                    </small>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <span className={`payment-badge ${sale.paymentMethod}`}>{paymentLabel(sale.paymentMethod)}</span>
                                    <b>{money(sale.total)}</b>
                                    <button type="button" className="coffee-primary compact" onClick={() => setReceipt(sale)}>🖨️ Ver ticket</button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </section>
                <section className="panel report-table"><div className="panel-title"><h3>Comparación con el periodo anterior</h3><span>Periodo equivalente</span></div><div className="comparison-grid">{[['Ventas', reports!.comparison.revenue, money], ['Costo', reports!.comparison.cost, money], ['Utilidad', reports!.comparison.profit, money], ['Margen', reports!.comparison.margin, (value: string) => `${Number(value).toFixed(2)}%`], ['Unidades', reports!.comparison.units, (value: string) => Number(value).toFixed(0)]].map(([label, metric, formatter]) => { const data = metric as { current: string; previous: string; difference: string; trend: string }; const format = formatter as (value: string) => string; return <article key={String(label)}><div><strong>{String(label)}</strong><small>Actual {format(data.current)} · Anterior {format(data.previous)}</small></div><span className={data.trend === 'down' ? 'negative' : ''}><b>{data.trend === 'stable' ? 'Sin cambio' : data.trend === 'up' ? 'Subió' : 'Bajó'}</b><small>{format(data.difference)}</small></span></article>; })}</div></section>
                <section className="panel report-table"><div className="panel-title"><h3>Alertas de información</h3><span>Revisa antes de tomar decisiones</span></div><div className="alert-summary"><span className={reports!.alerts.lowMarginProducts ? 'warning' : ''}>Margen bajo: <b>{reports!.alerts.lowMarginProducts}</b></span><span className={reports!.alerts.lowStockIngredients ? 'warning' : ''}>Bajo mínimo: <b>{reports!.alerts.lowStockIngredients}</b></span><span className={reports!.alerts.salesWithoutCost ? 'warning' : ''}>Ventas sin costo: <b>{reports!.alerts.salesWithoutCost}</b></span><span className={reports!.alerts.productsWithoutRecipe ? 'warning' : ''}>Sin receta: <b>{reports!.alerts.productsWithoutRecipe}</b></span></div></section>
                <div className="report-columns">
                  <section className="panel report-table"><div className="panel-title"><h3>Productos más rentables</h3><span>{reports!.topProducts.length} productos</span></div>{reports!.topProducts.length === 0 ? <p>No hay ventas en este periodo.</p> : <div className="report-list">{reports!.topProducts.map((product) => <article key={product.productId}><div><strong>{product.name}</strong><small>{product.category} · {product.units} vendidos</small></div><span><b>{money(product.profit)}</b><small>{Number(product.margin).toFixed(2)}% margen</small></span></article>)}</div>}</section>
                  <section className="panel report-table"><div className="panel-title"><h3>Por categoría</h3><span>{reports!.categories.length} categorías</span></div>{reports!.categories.length === 0 ? <p>No hay categorías con ventas.</p> : <div className="report-list">{reports!.categories.map((category) => <article key={category.name}><div><strong>{category.name}</strong><small>{category.units} productos vendidos</small></div><span><b>{money(category.profit)}</b><small>{Number(category.margin).toFixed(2)}% margen</small></span></article>)}</div>}</section>
                </div>
                <div className="report-columns">
                  <section className="panel report-table"><div className="panel-title"><h3>Productos con margen bajo</h3><span>Menos de 30%</span></div>{reports!.lowMarginProducts.length === 0 ? <p>No se detectaron productos con margen bajo.</p> : <div className="report-list">{reports!.lowMarginProducts.map((product) => <article key={product.productId}><div><strong>{product.name}</strong><small>{product.category} · costo {money(product.cost)}</small></div><span className="negative"><b>{Number(product.margin).toFixed(2)}%</b><small>{money(product.profit)} utilidad</small></span></article>)}</div>}</section>
                  <section className="panel report-table"><div className="panel-title"><h3>Inventario y avisos</h3><span>{reports!.inventory.trackedIngredients} ingredientes</span></div>{reports!.inventory.lowStock.length === 0 ? <p>No hay ingredientes por debajo del mínimo.</p> : <div className="report-list">{reports!.inventory.lowStock.map((stock) => <article key={stock.ingredientId}><div><strong>{stock.name}</strong><small>Quedan {stock.quantity} {stock.unit} · mínimo {stock.minQuantity}</small></div><span><b>{money(stock.averageUnitCost)}</b><small>Costo unitario</small></span></article>)}</div>}</section>
                </div>
              </>}
            </div>
          )}

          {view === 'cash' && terminalId && cashHistory.length > 0 && (
            <div className="panel close-summary">
              <h3>Historial de cortes</h3>
              {cashHistory.map((closed) => (
                <article className="recent-sale" key={closed.id}>
                  <div>
                    <strong>{closed.terminal.name}</strong>
                    <small>{new Date(closed.closedAt).toLocaleString('es-MX')} · {closed.saleCount ?? 0} venta(s)</small>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <b>{money(closed.salesTotal ?? 0)}</b>
                    <span>Diferencia {money(closed.difference ?? 0)}</span>
                    <button
                      type="button"
                      className="coffee-link compact"
                      onClick={() => setPrintCorteZ(closed)}
                    >
                      🖨️ Imprimir Corte Z
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {view === 'pos' && branchId && terminalId && (
            <>
              {/* ── SELECTOR DE MODO ─────────────────────── */}
              <div className="pos-mode-selector">
                <button
                  className={`pos-mode-btn${posMode === 'counter' ? ' active' : ''}`}
                  onClick={() => setPosMode('counter')}
                >
                  🛒 Mostrador / Venta Directa
                </button>
                <button
                  className={`pos-mode-btn${posMode === 'tables' ? ' active' : ''}`}
                  onClick={() => setPosMode('tables')}
                >
                  📋 Comandas y Mesas
                  {orders.length > 0 && <span className="orders-count-badge">{orders.length}</span>}
                </button>
              </div>

              {/* ── VISTA COMANDAS Y MESAS ───────────────── */}
              {posMode === 'tables' && (
                <div className="orders-view-layout">
                  <div className="orders-topbar">
                    <h2>📋 Mesas / Comandas abiertas</h2>
                    <button
                      type="button"
                      className="coffee-primary compact"
                      onClick={() => { setPosMode('counter'); setActiveOrder(null); setCart([]); }}
                    >
                      + Nueva venta directa
                    </button>
                  </div>
                  {orders.length === 0 ? (
                    <div className="blank-state large">
                      <h3>No hay comandas abiertas</h3>
                      <p>Agrega productos en Mostrador y guárdalos como mesa o comanda.</p>
                    </div>
                  ) : (
                    <div className="orders-grid">
                      {orders.map((order) => (
                        <div key={order.id} className={`order-card${order.status === 'printed' ? ' printed' : ''}`}>
                          <div className="order-card-header">
                            <span className="order-table-name">{order.tableName}</span>
                            <span className={`order-status-badge ${order.status}`}>
                              {order.status === 'printed' ? '🖨️ Pre-Ticket' : '🟢 Abierta'}
                            </span>
                          </div>
                          <small className="order-folio">Folio #{order.folio}</small>
                          {order.customerName && <small className="order-customer">Cliente: {order.customerName}</small>}
                          <div className="order-items-preview">
                            {order.items.slice(0, 3).map((item) => (
                              <span key={item.id}>• {item.quantity}× {item.productName}</span>
                            ))}
                            {order.items.length > 3 && <span>…y {order.items.length - 3} más</span>}
                          </div>
                          <div className="order-total-badge">{money(Number(order.total))}</div>
                          <div className="order-card-actions">
                            <button
                              type="button"
                              className="order-btn-open"
                              onClick={() => handleOpenOrder(order)}
                            >
                              ✏️ Abrir/Editar
                            </button>
                            <button
                              type="button"
                              className="order-btn-print"
                              onClick={() => handlePrintPreTicket(order)}
                            >
                              🖨️ Pre-Ticket
                            </button>
                            <button
                              type="button"
                              className="order-btn-charge"
                              onClick={() => handleChargeOrder(order)}
                            >
                              💳 Cobrar
                            </button>
                            {order.items.length > 1 && (
                              <button
                                type="button"
                                className="order-btn-print"
                                onClick={() => handleBeginSplitOrder(order)}
                              >
                                ✂️ Dividir
                              </button>
                            )}
                            <button
                              type="button"
                              className="order-btn-cancel"
                              onClick={() => handleCancelOrder(order)}
                            >
                              🗑️
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ── VENTA DIRECTA / MOSTRADOR ───────────── */}
              {posMode === 'counter' && (
            <div className="pos-layout">
              <section className="product-area">
                <div className="pos-top-actions">
                  <div className="pos-search-box">
                    <span className="search-icon">🔍</span>
                    <input
                      type="text"
                      className="pos-search-input"

                      placeholder="Buscar producto por nombre o descripción..."
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                    />
                    {posSearch && (
                      <button
                        type="button"
                        className="search-clear-btn"
                        onClick={() => setPosSearch('')}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="pos-quick-buttons">
                    <button
                      type="button"
                      className="pos-action-btn highlight"
                      onClick={() => setShowDailySales(true)}
                    >
                      📋 Ventas de hoy <b>({recentSales.length})</b> · <span>{money(salesSummary?.total ?? 0)}</span>
                    </button>
                    <button
                      type="button"
                      className="pos-action-btn"
                      disabled={recentSales.length === 0}
                      onClick={() => {
                        if (recentSales[0]) setReceipt(recentSales[0]);
                      }}
                    >
                      🖨️ Último ticket {recentSales[0] ? `(#${recentSales[0].folio})` : ''}
                    </button>
                  </div>
                </div>

                <div className="category-tabs">
                  <button
                    className={!categoryFilter ? 'active' : ''}
                    onClick={() => setCategoryFilter('')}
                  >
                    Todos ({catalog.reduce((s, c) => s + c.products.length, 0)})
                  </button>
                  {catalog.map((category) => (
                    <button
                      key={category.id}
                      className={categoryFilter === category.id ? 'active' : ''}
                      onClick={() => setCategoryFilter(category.id)}
                    >
                      <i style={{ background: category.color }} />
                      {category.name} ({category.products.length})
                    </button>
                  ))}
                </div>

                {!cashSession && (
                  <div className="pos-warning">
                    <strong>La caja está cerrada.</strong>
                    <span>Abre la caja antes de cobrar para registrar el turno correctamente.</span>
                    <button onClick={() => setView('cash')}>Abrir caja</button>
                  </div>
                )}

                <div className="product-grid">
                  {visibleProducts.map((product) => {
                    const category = catalog.find((c) =>
                      c.products.some((p) => p.id === product.id),
                    );
                    return (
                      <button
                        className="product-card touch-card"
                        key={product.id}
                        onClick={() => beginAddProduct(product)}
                      >
                        <div
                          className="product-card-top-strip"
                          style={{ background: category?.color || '#c87b45' }}
                        />
                        <div className="product-card-body">
                          <strong>{product.name}</strong>
                          <small>{product.description || 'Producto disponible'}</small>
                          <div className="product-card-footer">
                            <b className="product-price-tag">{money(product.price)}</b>
                            {product.modifierGroups.length > 0 && (
                              <span className="customizable-badge">✨ Personalizable</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {visibleProducts.length === 0 && (
                    <div className="blank-state large">
                      <h3>{posSearch ? `No hay productos que coincidan con “${posSearch}”` : 'Tu menú todavía está vacío'}</h3>
                      <p>{posSearch ? 'Intenta con otro término o limpia el buscador.' : 'Agrega inventario, categorías y productos para comenzar.'}</p>
                      {posSearch ? (
                        <button className="coffee-link compact" onClick={() => setPosSearch('')}>Borrar búsqueda</button>
                      ) : (
                        <button className="coffee-primary compact" onClick={() => setView('catalog')}>Configurar menú</button>
                      )}
                    </div>
                  )}
                </div>
              </section>

              <aside className="cart-panel modern-cart">
                <div className="cart-title">
                  <div>
                    <small>{activeOrder ? `COMANDA: ${activeOrder.tableName.toUpperCase()}` : 'ORDEN ACTUAL'}</small>
                    <h2>Carrito ({cart.reduce((s, i) => s + i.quantity, 0)})</h2>
                  </div>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      className="cart-clear-btn"
                      onClick={() => { setCart([]); if (activeOrder) { setActiveOrder(null); } }}
                    >
                      Vaciar
                    </button>
                  )}
                </div>
                {activeOrder && (
                  <div className="active-order-banner">
                    <div className="active-order-info">
                      <span>📋 Mesa: <strong>{activeOrder.tableName}</strong></span>
                      <span className="order-folio-small">Folio #{activeOrder.folio}</span>
                    </div>
                    <button
                      type="button"
                      className="coffee-link compact"
                      onClick={() => { setActiveOrder(null); setCart([]); }}
                    >
                      ✕ Salir
                    </button>
                  </div>
                )}

                <div className="cart-lines">
                  {cart.map((line) => {
                    const basePrice = Number(line.product.price);
                    const extras = line.options.reduce((sum, opt) => sum + Number(opt.priceDelta), 0);
                    const unitPrice = basePrice + extras;
                    const lineSubtotal = line.isCourtesy ? 0 : unitPrice * line.quantity;
                    return (
                      <article key={line.key} className={`cart-item-row${line.isCourtesy ? ' is-courtesy' : ''}`}>
                        <div className="cart-item-info">
                          <div className="cart-item-header">
                            <strong>
                              {line.product.name}
                              {line.isCourtesy && <span className="courtesy-badge">🎁 Regalo</span>}
                            </strong>
                            <button
                              type="button"
                              className="cart-item-remove-btn"
                              title="Quitar producto"
                              onClick={() => setCart((lines) => lines.filter((i) => i.key !== line.key))}
                            >
                              ×
                            </button>
                          </div>
                          {line.options.length > 0 && (
                            <small className="cart-item-modifiers">
                              {line.options.map((option) => option.name).join(', ')}
                            </small>
                          )}
                          <div className="cart-item-pricing">
                            <span>
                              {line.isCourtesy ? (
                                <>Cortesía sin costo</>
                              ) : extras > 0 ? (
                                <>Base {money(basePrice)} + Ext. {money(extras)} ({money(unitPrice)} c/u)</>
                              ) : (
                                <>{money(unitPrice)} c/u</>
                              )}
                            </span>
                            <b>{money(lineSubtotal)}</b>
                          </div>
                        </div>
                        <div className="quantity-control">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((lines) =>
                                lines.flatMap((item) =>
                                  item.key === line.key
                                    ? item.quantity === 1
                                      ? []
                                      : [{ ...item, quantity: item.quantity - 1 }]
                                    : [item],
                                ),
                              )
                            }
                          >
                            −
                          </button>
                          <b>{line.quantity}</b>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((lines) =>
                                lines.map((item) =>
                                  item.key === line.key
                                    ? { ...item, quantity: item.quantity + 1 }
                                    : item,
                                ),
                              )
                            }
                          >
                            +
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {cart.length === 0 && (
                    <div className="blank-state">
                      <p>El carrito está vacío.</p>
                      <small>Toca cualquier producto del menú para comenzar la venta.</small>
                    </div>
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="cart-promo-bar">
                    <button
                      type="button"
                      className={`table-quick-chip${cartDiscountAmount > 0 ? ' selected' : ''}`}
                      onClick={() => setShowDiscountModal(true)}
                    >
                      🏷️ {cartDiscountAmount > 0
                        ? `Desc. −${money(cartDiscountAmount)}`
                        : 'Descuento'}
                    </button>
                    <button
                      type="button"
                      className={`table-quick-chip${cart.some((l) => l.isCourtesy) ? ' selected' : ''}`}
                      onClick={() => setShowCourtesyModal(true)}
                    >
                      🎁 {cart.some((l) => l.isCourtesy)
                        ? `Regalo (${cart.filter((l) => l.isCourtesy).length})`
                        : 'Regalo / Cortesía'}
                    </button>
                  </div>
                )}

                <div className="cart-summary-box">
                  <div className="cart-subtotal-row">
                    <span>{activeTaxRate > 0 ? 'Subtotal (sin IVA)' : 'Subtotal'}</span>
                    <b>{money(cartSubtotalBeforeTax)}</b>
                  </div>
                  {cartDiscountAmount > 0 && (
                    <div className="cart-subtotal-row discount">
                      <span>Descuento{discountType === 'percent' ? ` (${numericDiscountInput}%)` : ''}</span>
                      <b>−{money(cartDiscountAmount)}</b>
                    </div>
                  )}
                  {activeTaxRate > 0 && (
                    <div className="cart-subtotal-row">
                      <span>IVA ({activeTaxRate}%)</span>
                      <b>{money(cartTaxAmount)}</b>
                    </div>
                  )}
                  <div className="cart-total-banner">
                    <span>TOTAL A PAGAR</span>
                    <strong>{money(cartTotal)}</strong>
                  </div>
                </div>

                <div className="cart-actions-stack">
                  <button
                    type="button"
                    className="coffee-secondary save-order-btn"
                    disabled={busy || cart.length === 0}
                    onClick={handleSaveOrder}
                  >
                    💾 {activeOrder ? 'Actualizar Comanda' : 'Guardar como Mesa / Comanda'}
                  </button>
                  {activeOrder && (
                    <button
                      type="button"
                      className="coffee-secondary"
                      disabled={busy}
                      onClick={() => handlePrintPreTicket(activeOrder)}
                    >
                      🖨️ Pre-Ticket
                    </button>
                  )}
                  <button
                    className="coffee-primary charge-button touch-charge"
                    disabled={busy || cart.length === 0 || !cashSession}
                    onClick={activeOrder ? () => handleChargeOrder(activeOrder) : beginPayment}
                  >
                    💳 {activeOrder ? `COBRAR MESA (${money(cartTotal)})` : `COBRAR ${money(cartTotal)}`}
                  </button>
                </div>
              </aside>
            </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* ── MODAL EDITAR CATEGORÍA ── */}
      {editingCategory && (
        <div className="modal-backdrop">
          <form className="modifier-modal coffee-form" onSubmit={handleSaveCategoryEdit}>
            <button type="button" className="modal-close" onClick={() => setEditingCategory(null)}>×</button>
            <small>EDITAR CATEGORÍA</small>
            <h2>{editingCategory.name}</h2>
            <p>Modifica el nombre o color con el que se identificará esta categoría en el POS.</p>
            <label>
              Nombre de la categoría
              <input name="name" defaultValue={editingCategory.name} required />
            </label>
            <label>
              Color distintivo
              <input name="color" type="color" defaultValue={editingCategory.color || '#C87B45'} style={{ width: '60px', height: '40px', padding: '2px', cursor: 'pointer' }} />
            </label>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button className="coffee-primary" disabled={busy}>Guardar cambios</button>
              <button type="button" className="coffee-link" onClick={() => setEditingCategory(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL CONFIRMAR ELIMINACIÓN DE CATEGORÍA ── */}
      {categoryToDelete && (
        <div className="modal-backdrop">
          <div className="confirmation-modal">
            <small>ELIMINAR CATEGORÍA</small>
            <h2>¿Eliminar categoría “{categoryToDelete.name}”?</h2>
            {categoryToDelete.products.length > 0 ? (
              <p style={{ color: 'var(--danger)' }}>
                ⚠️ Esta categoría tiene <strong>{categoryToDelete.products.length} producto(s)</strong> activos. Debes reasignar o eliminar sus productos antes de poder borrar la categoría.
              </p>
            ) : (
              <p>La categoría se eliminará del menú y ya no aparecerá en el punto de venta.</p>
            )}
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button type="button" className="coffee-link" disabled={busy} onClick={() => setCategoryToDelete(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={busy || categoryToDelete.products.length > 0}
                onClick={() => handleDeleteCategory(categoryToDelete)}
              >
                {busy ? 'Eliminando…' : 'Aceptar y eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL ENTRADA RÁPIDA DE STOCK (REABASTECIMIENTO) ── */}
      {quickRestockStock && (
        <div className="modal-backdrop">
          <form className="modifier-modal coffee-form" onSubmit={handleQuickRestock}>
            <button type="button" className="modal-close" onClick={() => setQuickRestockStock(null)}>×</button>
            <small>ENTRADA DE INVENTARIO / COMPRA</small>
            <h2>📥 {quickRestockStock.ingredient.name}</h2>
            <p>
              Existencia actual: <strong>{Number(quickRestockStock.quantity).toLocaleString('es-MX')} {quickRestockStock.ingredient.unit}</strong>
            </p>
            <label>
              Cantidad a ingresar ({quickRestockStock.ingredient.unit})
              <input
                type="number"
                step="any"
                min="0.0001"
                placeholder={`Ej. 10 (${quickRestockStock.ingredient.unit})`}
                value={quickRestockAmount}
                onChange={(e) => setQuickRestockAmount(e.target.value)}
                autoFocus
                required
              />
            </label>
            <label>
              Costo unitario de esta compra ($ por {quickRestockStock.ingredient.unit})
              <input
                type="number"
                step="any"
                min="0"
                placeholder={money(quickRestockStock.averageUnitCost || 0)}
                value={quickRestockCost}
                onChange={(e) => setQuickRestockCost(e.target.value)}
                required
              />
              <small>El costo promedio ponderado se actualizará automáticamente según la cantidad adquirida.</small>
            </label>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button className="coffee-primary" disabled={busy || !quickRestockAmount}>
                {busy ? 'Guardando…' : 'Registrar entrada'}
              </button>
              <button type="button" className="coffee-link" onClick={() => setQuickRestockStock(null)}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingProduct && <div className="modal-backdrop"><div className="confirmation-modal"><small>CONFIRMAR ELIMINACIÓN</small><h2>¿Quieres eliminar “{deletingProduct.name}”?</h2><p>El producto desaparecerá del menú y del punto de venta. Las ventas y tickets anteriores se conservarán.</p><div><button type="button" className="coffee-link" disabled={busy} onClick={() => setDeletingProduct(null)}>Cancelar</button><button type="button" className="danger-button" disabled={busy} onClick={confirmDeleteProduct}>{busy ? 'Eliminando…' : 'Aceptar y eliminar'}</button></div></div></div>}

      {editingStock && <div className="modal-backdrop"><form className="modifier-modal coffee-form" onSubmit={submitIngredientEdit}><button type="button" className="modal-close" onClick={() => setEditingStock(null)}>×</button><small>EDITAR INVENTARIO</small><h2>{editingStock.ingredient.name}</h2><p>Puedes corregir el nombre, la unidad, la existencia actual y el nivel de aviso.</p><label>Nombre<input name="name" defaultValue={editingStock.ingredient.name} required /></label><label>Unidad<select name="unit" defaultValue={editingStock.ingredient.unit}><option value="pieza">pieza</option><option value="g">gramos (g)</option><option value="kg">kilogramos (kg)</option><option value="ml">mililitros (ml)</option><option value="l">litros (l)</option></select></label><div className="form-row"><label>Existencia actual<input name="quantity" type="number" step="any" min="0" defaultValue={Number(editingStock.quantity)} required /></label><label>Avisar al llegar a<input name="minQuantity" type="number" step="any" min="0" defaultValue={Number(editingStock.minQuantity)} required /></label></div><button className="coffee-primary" disabled={busy}>Guardar cambios del ingrediente</button></form></div>}

      {selectedProduct && <div className="modal-backdrop"><div className="modifier-modal"><button className="modal-close" onClick={() => setSelectedProduct(null)}>×</button><small>PERSONALIZA EL PRODUCTO</small><h2>{selectedProduct.name}</h2><p>Precio base: {money(selectedProduct.price)}</p>{selectedProduct.modifierGroups.map((group) => <fieldset key={group.id}><legend>{group.name} {group.required && <b>Obligatorio</b>}<small>Elige hasta {group.maxSelections}</small></legend>{group.options.map((option) => <label className={`option-card ${selectedOptions.includes(option.id) ? 'selected' : ''}`} key={option.id}><input type="checkbox" checked={selectedOptions.includes(option.id)} onChange={() => toggleOption(group, option.id)} /><span><strong>{option.name}</strong><small>{Number(option.priceDelta) ? `+ ${money(option.priceDelta)}` : 'Incluido'}</small></span></label>)}</fieldset>)}<div className="modal-footer"><div className="quantity-control"><button onClick={() => setSelectedQuantity((value) => Math.max(1, value - 1))}>−</button><b>{selectedQuantity}</b><button onClick={() => setSelectedQuantity((value) => value + 1)}>+</button></div><button className="coffee-primary" onClick={() => {
        const invalid = selectedProduct.modifierGroups.some((group) => {
          const count = group.options.filter((option) => selectedOptions.includes(option.id)).length;
          return count < group.minSelections || count > group.maxSelections;
        });
        if (invalid) {
          setNotice({ type: 'error', text: 'Completa las opciones obligatorias antes de agregar el producto.' });
          return;
        }
        addToCart(selectedProduct, selectedOptions, selectedQuantity);
      }}>Agregar a la venta</button></div></div></div>}

      {paymentOpen && (
        <div className="modal-backdrop">
          <div className="modifier-modal payment-modal" style={{ maxWidth: '500px' }}>
            <button className="modal-close" disabled={busy} onClick={() => { setPaymentOpen(false); setOrderToCharge(null); }}>×</button>
            <small>
              {orderToCharge
                ? splitSelectedIds.length > 0 && splitOrderTarget?.id === orderToCharge.id
                  ? `COBRAR PARTE DE MESA — ${orderToCharge.tableName}`
                  : `COBRAR COMANDA — ${orderToCharge.tableName}`
                : 'FINALIZAR VENTA'}
            </small>
            <h2>Pagar {money(paymentGrandTotal)}</h2>
            {orderToCharge && <p>Mesa: <strong>{orderToCharge.tableName}</strong> · Folio #{orderToCharge.folio}</p>}
            {!orderToCharge && <p>Selecciona propina, división o método de pago.</p>}

            <div className="payment-extras-grid">
              <div>
                <small style={{ display: 'block', marginBottom: '4px', color: 'var(--muted)' }}>Propina (opcional):</small>
                <div className="table-quick-chips">
                  {[
                    ['0', 'Sin propina'],
                    ['10', '10%'],
                    ['15', '15%'],
                    ['20', '20%'],
                    ['custom', 'Otra $'],
                  ].map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`table-quick-chip${tipPercent === val ? ' selected' : ''}`}
                      onClick={() => setTipPercent(val as '0' | '10' | '15' | '20' | 'custom')}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {tipPercent === 'custom' && (
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={customTip}
                    onChange={(e) => setCustomTip(e.target.value)}
                    placeholder="Monto de propina ($)"
                    style={{ marginTop: '6px', width: '100%', padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--line)', background: 'var(--paper)', color: 'var(--ink)' }}
                  />
                )}
              </div>

              <div>
                <small style={{ display: 'block', marginBottom: '4px', color: 'var(--muted)' }}>Dividir cuenta entre personas:</small>
                <div className="table-quick-chips" style={{ alignItems: 'center' }}>
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`table-quick-chip${splitPeople === n ? ' selected' : ''}`}
                      onClick={() => setSplitPeople(n)}
                    >
                      {n === 1 ? 'Completa' : `÷ ${n}`}
                    </button>
                  ))}
                  {splitPeople > 1 && (
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--green)', marginLeft: '6px' }}>
                      {money(paymentGrandTotal / splitPeople)} c/u
                    </span>
                  )}
                </div>
              </div>
            </div>

            <fieldset className="payment-methods">
              <legend>Método de pago</legend>
              <div>
                <label><input type="radio" name="paymentMethod" checked={paymentMethod === 'cash'} onChange={() => setPaymentMethod('cash')} /> Efectivo</label>
                <label><input type="radio" name="paymentMethod" checked={paymentMethod === 'card'} onChange={() => setPaymentMethod('card')} /> Tarjeta</label>
                <label><input type="radio" name="paymentMethod" checked={paymentMethod === 'transfer'} onChange={() => setPaymentMethod('transfer')} /> Transferencia</label>
                <label><input type="radio" name="paymentMethod" checked={paymentMethod === 'mixed'} onChange={() => setPaymentMethod('mixed')} /> 🔀 Mixto</label>
              </div>
            </fieldset>

            {paymentMethod === 'cash' && (
              <>
                <label className="cash-input">
                  Efectivo recibido
                  <input autoFocus type="number" min="0" step="0.01" value={cashReceived} onChange={(event) => setCashReceived(event.target.value)} placeholder="$0.00" />
                </label>
                <div className="change-preview">
                  <span>Cambio</span>
                  <b>{money(Math.max(0, Number(cashReceived || 0) - paymentGrandTotal))}</b>
                </div>
              </>
            )}

            {paymentMethod === 'mixed' && (
              <div className="mixed-payment-box">
                <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  <label>
                    Efectivo ($)
                    <input type="number" min="0" step="0.01" value={mixedCash} onChange={(e) => setMixedCash(e.target.value)} placeholder="0.00" />
                  </label>
                  <label>
                    Tarjeta ($)
                    <input type="number" min="0" step="0.01" value={mixedCard} onChange={(e) => setMixedCard(e.target.value)} placeholder="0.00" />
                  </label>
                  <label>
                    Transf. ($)
                    <input type="number" min="0" step="0.01" value={mixedTransfer} onChange={(e) => setMixedTransfer(e.target.value)} placeholder="0.00" />
                  </label>
                </div>
                <div className="change-preview">
                  <span>{mixedSum < paymentGrandTotal ? 'Falta por cubrir' : 'Cubierto / Cambio'}</span>
                  <b style={{ color: mixedSum < paymentGrandTotal ? 'var(--danger)' : 'var(--green)' }}>
                    {mixedSum < paymentGrandTotal
                      ? money(paymentGrandTotal - mixedSum)
                      : `✓ ${money(mixedSum - paymentGrandTotal)}`}
                  </b>
                </div>
              </div>
            )}

            <div className="payment-actions">
              <button type="button" className="coffee-link" disabled={busy} onClick={() => { setPaymentOpen(false); setOrderToCharge(null); }}>Cancelar</button>
              <button
                type="button"
                className="coffee-primary"
                disabled={
                  busy ||
                  (paymentMethod === 'cash' && Number(cashReceived) < paymentGrandTotal) ||
                  (paymentMethod === 'mixed' && mixedSum < paymentGrandTotal)
                }
                onClick={charge}
              >
                {busy ? 'Procesando…' : `Confirmar (${money(paymentGrandTotal)})`}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ── TICKET DUAL FORMATO ─────────────────────────────── */}
      {receipt && (
        <div className="modal-backdrop">
          <div className="receipt-modal">
            <div className="receipt-format-tabs">
              <button className={ticketFormat === 'thermal' ? 'active' : ''} onClick={() => setTicketFormat('thermal')}>📠 Rollo Térmico (80mm)</button>
              <button className={ticketFormat === 'sheet' ? 'active' : ''} onClick={() => setTicketFormat('sheet')}>📄 Hoja Normal (Carta)</button>
            </div>
            <div id="print-ticket" className={ticketFormat === 'sheet' ? 'ticket-sheet-wrap' : ''}>
              {ticketFormat === 'sheet' && <div className="sheet-cut-guide">✂ — — — — — — — — — — — — — — ✂</div>}
              <div className={`ticket-inner ${ticketFormat}`}>
                <TicketLogoHeader settings={ticketSettings} size={ticketFormat === 'thermal' ? 28 : 40} />
                <div className="ticket-brand">{ticketSettings.businessName || 'CoffeeOS'}</div>
                {ticketSettings.address && <p className="ticket-meta">{ticketSettings.address}</p>}
                {(ticketSettings.phone || ticketSettings.rfc) && (
                  <p className="ticket-meta">
                    {ticketSettings.phone && `Tel: ${ticketSettings.phone}`}
                    {ticketSettings.phone && ticketSettings.rfc && ' · '}
                    {ticketSettings.rfc && `RFC: ${ticketSettings.rfc}`}
                  </p>
                )}
                <hr />
                <div className="ticket-line"><span>Folio #{receipt.folio}</span><span>{new Date(receipt.createdAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span></div>
                <div className="ticket-line ticket-meta-small"><span>Serie: <b>{formatTicketSerial(receipt.folio, receipt.createdAt, receipt.id)}</b></span></div>
                <div className="ticket-line ticket-meta-small"><span>{receipt.branch.name}</span><span>{receipt.terminal.name}</span></div>
                {receipt.cashierName && (
                  <div className="ticket-line ticket-meta-small"><span>Atendió: <b>{receipt.cashierName}</b></span></div>
                )}
                <div className="ticket-meta" style={{ textAlign: 'center', fontSize: '9px' }}>{new Date(receipt.createdAt).toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
                <hr />
                {receipt.items.map((item) => (
                  <div className="ticket-item-block" key={item.id}>
                    <div className="ticket-line">
                      <span>
                        <strong>{item.quantity} × {item.productName}</strong>
                        {item.isCourtesy && ' [CORTESÍA]'}
                      </span>
                      <b>{item.isCourtesy ? '$0.00' : money(item.subtotal)}</b>
                    </div>
                    {item.modifiers.length > 0 && (
                      <div className="ticket-modifiers">{item.modifiers.map((m) => m.name).join(', ')}</div>
                    )}
                    {item.quantity > 1 && !item.isCourtesy && (
                      <div className="ticket-unit-price">c/u {money(Number(item.subtotal) / item.quantity)}</div>
                    )}
                  </div>
                ))}
                <hr />
                {(() => {
                  const storedRate = Number(receipt.taxRate ?? 0);
                  const displayRate = storedRate > 0 ? storedRate : activeTaxRate;
                  const totalNum = Number(receipt.total);
                  const displaySubtotal =
                    storedRate > 0
                      ? Number(receipt.subtotal)
                      : displayRate > 0
                        ? Number((totalNum / (1 + displayRate / 100)).toFixed(2))
                        : Number(receipt.subtotal);
                  const displayTax =
                    storedRate > 0
                      ? Number(receipt.taxAmount ?? 0)
                      : displayRate > 0
                        ? Number((totalNum - displaySubtotal).toFixed(2))
                        : 0;
                  return (
                    <>
                      <div className="ticket-line">
                        <span>{displayRate > 0 ? 'Subtotal (sin IVA)' : 'Subtotal'}</span>
                        <b>{money(displaySubtotal)}</b>
                      </div>
                      {Number(receipt.discountAmount ?? 0) > 0 && (
                        <div className="ticket-line">
                          <span>Descuento{receipt.discountReason ? ` (${receipt.discountReason})` : ''}</span>
                          <b>−{money(receipt.discountAmount!)}</b>
                        </div>
                      )}
                      {displayRate > 0 && (
                        <div className="ticket-line">
                          <span>IVA ({displayRate.toFixed(0)}%)</span>
                          <b>{money(displayTax)}</b>
                        </div>
                      )}
                      <div className="ticket-total"><span>TOTAL</span><b>{money(receipt.total)}</b></div>
                    </>
                  );
                })()}
                {Number(receipt.tipAmount ?? 0) > 0 && (
                  <>
                    <div className="ticket-line"><span>Propina</span><b>{money(receipt.tipAmount!)}</b></div>
                    <div className="ticket-line"><span><b>Total con propina</b></span><b>{money(Number(receipt.total) + Number(receipt.tipAmount))}</b></div>
                  </>
                )}
                <div className="ticket-line"><span>Método de pago</span><b>{paymentLabel(receipt.paymentMethod)}</b></div>
                {receipt.paymentMethod === 'mixed' && (
                  <>
                    {Number(receipt.cashAmount ?? 0) > 0 && <div className="ticket-line ticket-meta-small"><span>· Efectivo</span><b>{money(receipt.cashAmount!)}</b></div>}
                    {Number(receipt.cardAmount ?? 0) > 0 && <div className="ticket-line ticket-meta-small"><span>· Tarjeta</span><b>{money(receipt.cardAmount!)}</b></div>}
                    {Number(receipt.transferAmount ?? 0) > 0 && <div className="ticket-line ticket-meta-small"><span>· Transferencia</span><b>{money(receipt.transferAmount!)}</b></div>}
                  </>
                )}
                {receipt.paymentMethod === 'cash' && (
                  <>
                    <div className="ticket-line"><span>Efectivo recibido</span><b>{money(receipt.cashReceived)}</b></div>
                    <div className="ticket-line ticket-change"><span>CAMBIO</span><b>{money(receipt.changeAmount)}</b></div>
                  </>
                )}
                <BarcodeSVG value={receipt.folio} />
                <p className="ticket-thanks">{ticketSettings.footerMessage || '¡Gracias por tu preferencia!'}</p>
              </div>
              {ticketFormat === 'sheet' && <div className="sheet-cut-guide">✂ — — — — — — — — — — — — — — ✂</div>}
            </div>
            <div className="receipt-actions">
              <button className="coffee-primary" onClick={() => window.print()}>🖨️ Imprimir ticket</button>
              <button className="coffee-link" onClick={() => setReceipt(null)}>Nueva venta</button>
            </div>
          </div>
        </div>
      )}

      {/* ── VENTAS DEL DÍA ─────────────────────────────────── */}
      {showDailySales && (
        <div className="modal-backdrop">
          <div className="modifier-modal daily-sales-modal">
            <button className="modal-close" onClick={() => setShowDailySales(false)}>×</button>
            <small>VENTAS DEL TURNO</small>
            <h2>Ventas de hoy</h2>
            <div className="report-kpis" style={{ marginBottom: '16px' }}>
              <div className="panel">
                <small>TOTAL COBRADO</small>
                <strong>{money(salesSummary?.total ?? 0)}</strong>
              </div>
              <div className="panel">
                <small>No. DE TICKETS</small>
                <strong>{recentSales.length}</strong>
              </div>
              <div className="panel">
                <small>TICKET PROMEDIO</small>
                <strong>{recentSales.length > 0 ? money(Number(salesSummary?.total ?? 0) / recentSales.length) : money(0)}</strong>
              </div>
            </div>
            <div className="ticket-search-bar" style={{ marginBottom: '12px' }}>
              <input
                type="text"
                className="pos-search-input"
                placeholder="🔍 Buscar ticket por número, serie o producto..."
                value={dailySalesSearch}
                onChange={(e) => setDailySalesSearch(e.target.value)}
              />
            </div>
            <div className="recent-sales-list">
              {(() => {
                const q = dailySalesSearch.trim().toLowerCase();
                const filteredDaily = recentSales.filter((sale) => {
                  if (!q) return true;
                  const serial = formatTicketSerial(sale.folio, sale.createdAt, sale.id).toLowerCase();
                  return (
                    serial.includes(q) ||
                    String(sale.folio).includes(q.replace('#', '')) ||
                    sale.items.some((i) => i.productName.toLowerCase().includes(q)) ||
                    paymentLabel(sale.paymentMethod).toLowerCase().includes(q)
                  );
                });
                if (filteredDaily.length === 0) {
                  return <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '20px 0' }}>{dailySalesSearch ? 'No hay tickets que coincidan con tu búsqueda.' : 'No hay ventas registradas en este turno.'}</p>;
                }
                return filteredDaily.map((sale) => {
                  const serial = formatTicketSerial(sale.folio, sale.createdAt, sale.id);
                  return (
                    <article className="recent-sale" key={sale.id}>
                      <div>
                        <strong>Ticket #{sale.folio} · <span className="ticket-serial-pill">{serial}</span></strong>
                        <small style={{ display: 'block', color: 'var(--muted)', fontSize: '11px', marginTop: '2px' }}>
                          {new Date(sale.createdAt).toLocaleString('es-MX')} · {sale.items.reduce((s, i) => s + i.quantity, 0)} producto(s)
                        </small>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className={`payment-badge ${sale.paymentMethod}`}>{paymentLabel(sale.paymentMethod)}</span>
                        <b>{money(sale.total)}</b>
                        <button
                          type="button"
                          className="coffee-primary compact"
                          onClick={() => { setReceipt(sale); setShowDailySales(false); }}
                        >
                          🖨️ Ver ticket
                        </button>
                      </div>
                    </article>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── CORTE Z ────────────────────────────────────────── */}
      {printCorteZ && (
        <div className="modal-backdrop">
          <div className="receipt-modal corte-z-modal">
            <div id="print-corte-z">
              <TicketLogoHeader settings={ticketSettings} size={32} />
              <div className="ticket-brand">{ticketSettings.businessName || 'CoffeeOS'}</div>
              {ticketSettings.address && <p className="ticket-meta">{ticketSettings.address} · Tel: {ticketSettings.phone}</p>}
              <h2 style={{ textAlign: 'center', margin: '12px 0 4px', fontSize: '14px', letterSpacing: '.5px' }}>CORTE DE CAJA (CIERRE Z)</h2>
              <p className="ticket-meta">{printCorteZ.terminal.name} · {printCorteZ.branch.name}</p>
              <p className="ticket-meta">{new Date(printCorteZ.closedAt).toLocaleString('es-MX')}</p>
              <hr />
              <div className="ticket-line"><span>Ventas realizadas</span><b>{printCorteZ.saleCount ?? 0}</b></div>
              <div className="ticket-line"><span>Total de ventas</span><b>{money(printCorteZ.salesTotal ?? 0)}</b></div>
              {Number(printCorteZ.tipsTotal ?? 0) > 0 && (
                <div className="ticket-line"><span>Propinas del turno</span><b>{money(printCorteZ.tipsTotal ?? 0)}</b></div>
              )}
              {Number(printCorteZ.cashInTotal ?? 0) > 0 && (
                <div className="ticket-line"><span>(+) Entradas caja chica</span><b>+{money(printCorteZ.cashInTotal ?? 0)}</b></div>
              )}
              {Number(printCorteZ.cashOutTotal ?? 0) > 0 && (
                <div className="ticket-line"><span>(−) Retiros / Gastos</span><b>−{money(printCorteZ.cashOutTotal ?? 0)}</b></div>
              )}
              <div className="ticket-line"><span>Efectivo esperado</span><b>{money(printCorteZ.expectedCash ?? 0)}</b></div>
              <div className="ticket-line"><span>Efectivo contado</span><b>{money(printCorteZ.countedCash ?? 0)}</b></div>
              <div className="ticket-total" style={{ background: Number(printCorteZ.difference ?? 0) < 0 ? '#fee2e2' : '#dcfce7' }}>
                <span>DIFERENCIA</span>
                <b className={Number(printCorteZ.difference ?? 0) < 0 ? 'text-danger' : ''}>{money(printCorteZ.difference ?? 0)}</b>
              </div>
              <hr />
              <div className="report-signature-block" style={{ marginTop: '20px' }}>
                <div className="signature-box">
                  <div className="sig-line"></div>
                  <strong>Cajero/a</strong>
                </div>
                <div className="signature-box">
                  <div className="sig-line"></div>
                  <strong>Supervisor/a</strong>
                </div>
              </div>
            </div>
            <div className="receipt-actions">
              <button className="coffee-primary" onClick={() => window.print()}>🖨️ Imprimir Corte Z</button>
              <button className="coffee-link" onClick={() => setPrintCorteZ(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: NUEVA COMANDA / MESA ─────────────────────── */}
      {showNewOrderModal && (
        <div className="modal-backdrop">
          <div className="modifier-modal coffee-form new-order-modal">
            <button type="button" className="modal-close" onClick={() => setShowNewOrderModal(false)}>×</button>
            <small>GUARDAR COMANDA</small>
            <h2>¿A qué mesa o etiqueta?</h2>
            <p>Elige rápido o escribe el nombre de la mesa / comanda.</p>
            <div className="table-quick-chips">
              {['Mesa 1','Mesa 2','Mesa 3','Mesa 4','Mesa 5','Barra','Terraza','Para Llevar'].map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`table-quick-chip${newOrderTableName === name ? ' selected' : ''}`}
                  onClick={() => setNewOrderTableName(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <label>
              Nombre de mesa / etiqueta *
              <input
                type="text"
                value={newOrderTableName}
                onChange={(e) => setNewOrderTableName(e.target.value)}
                placeholder="Ej: Mesa 6, Terraza 2..."
                required
              />
            </label>
            <label>
              Cliente (opcional)
              <input
                type="text"
                value={newOrderCustomerName}
                onChange={(e) => setNewOrderCustomerName(e.target.value)}
                placeholder="Nombre del cliente..."
              />
            </label>
            <label>
              Notas (opcional)
              <input
                type="text"
                value={newOrderNotes}
                onChange={(e) => setNewOrderNotes(e.target.value)}
                placeholder="Sin cebolla, alérgico a nueces..."
              />
            </label>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button type="button" className="coffee-link" onClick={() => setShowNewOrderModal(false)}>Cancelar</button>
              <button
                type="button"
                className="coffee-primary"
                disabled={busy || !newOrderTableName.trim()}
                onClick={handleConfirmNewOrder}
              >
                {busy ? 'Guardando…' : '💾 Guardar Comanda'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: PRE-TICKET ───────────────────────────────── */}
      {preTicketOrder && (
        <div className="modal-backdrop">
          <div className="receipt-modal">
            <div className="receipt-format-tabs">
              <button className={ticketFormat === 'thermal' ? 'active' : ''} onClick={() => setTicketFormat('thermal')}>📠 Rollo Térmico (80mm)</button>
              <button className={ticketFormat === 'sheet' ? 'active' : ''} onClick={() => setTicketFormat('sheet')}>📄 Hoja Normal (Carta)</button>
            </div>
            <div id="print-pre-ticket" className={ticketFormat === 'sheet' ? 'ticket-sheet-wrap' : ''}>
              {ticketFormat === 'sheet' && <div className="sheet-cut-guide">✂ — — — — — — — — — — — — — — ✂</div>}
              <div className={`ticket-inner ${ticketFormat}`}>
                <div className="pre-ticket-header-tag">PRE-TICKET / CONSUMO</div>
                <TicketLogoHeader settings={ticketSettings} size={ticketFormat === 'thermal' ? 28 : 40} />
                <div className="ticket-brand">{ticketSettings.businessName || 'CoffeeOS'}</div>
                {ticketSettings.address && <p className="ticket-meta">{ticketSettings.address}</p>}
                <hr />
                <div className="ticket-line"><span>Mesa</span><b>{preTicketOrder.tableName}</b></div>
                <div className="ticket-line"><span>Folio</span><b>#{preTicketOrder.folio}</b></div>
                <div className="ticket-line ticket-meta-small"><span>Serie: <b>{formatTicketSerial(preTicketOrder.folio, preTicketOrder.createdAt, preTicketOrder.id, 'PRE')}</b></span></div>
                {preTicketOrder.customerName && <div className="ticket-line"><span>Cliente</span><b>{preTicketOrder.customerName}</b></div>}
                <div className="ticket-line ticket-meta-small"><span>{new Date(preTicketOrder.createdAt).toLocaleString('es-MX')}</span></div>
                <hr />
                <div className="ticket-items">
                  {preTicketOrder.items.map((item) => (
                    <div key={item.id} className="ticket-item-block">
                      <div className="ticket-line">
                        <span><strong>{item.quantity} × {item.productName}</strong></span>
                        <b>{money(Number(item.subtotal))}</b>
                      </div>
                      {item.modifiers.length > 0 && (
                        <div className="ticket-modifiers">{item.modifiers.map((m) => m.name).join(', ')}</div>
                      )}
                    </div>
                  ))}
                </div>
                <hr />
                {(() => {
                  const preTotal = Number(preTicketOrder.total);
                  const preSub = activeTaxRate > 0 ? Number((preTotal / (1 + activeTaxRate / 100)).toFixed(2)) : preTotal;
                  const preTax = activeTaxRate > 0 ? Number((preTotal - preSub).toFixed(2)) : 0;
                  return (
                    <>
                      <div className="ticket-line"><span>{activeTaxRate > 0 ? 'Subtotal (sin IVA)' : 'Subtotal'}</span><b>{money(preSub)}</b></div>
                      {activeTaxRate > 0 && (
                        <div className="ticket-line"><span>IVA ({activeTaxRate.toFixed(0)}%)</span><b>{money(preTax)}</b></div>
                      )}
                      <div className="ticket-total"><span>TOTAL</span><b>{money(preTotal)}</b></div>
                    </>
                  );
                })()}
                <hr />
                <p className="ticket-meta" style={{ textAlign: 'center', marginTop: '8px' }}>Precio sujeto a cambio hasta el cobro final</p>
                <p className="ticket-meta" style={{ textAlign: 'center' }}>¡Gracias por su preferencia!</p>
              </div>
              {ticketFormat === 'sheet' && <div className="sheet-cut-guide">✂ — — — — — — — — — — — — — — ✂</div>}
            </div>
            <div className="receipt-actions">
              <button className="coffee-primary" onClick={() => window.print()}>🖨️ Imprimir Pre-Ticket</button>
              <button
                type="button"
                className="coffee-secondary"
                onClick={() => {
                  const target = preTicketOrder;
                  setPreTicketOrder(null);
                  handleChargeOrder(target);
                }}
              >
                💳 Cobrar Cuenta
              </button>
              <button className="coffee-link" onClick={() => setPreTicketOrder(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
      {/* ── MODAL: DESCUENTO ────────────────────────────────── */}
      {showDiscountModal && (
        <div className="modal-backdrop">
          <div className="modifier-modal coffee-form" style={{ maxWidth: '420px' }}>
            <button type="button" className="modal-close" onClick={() => setShowDiscountModal(false)}>×</button>
            <small>APLICAR DESCUENTO</small>
            <h2>Descuento a la venta</h2>
            <p>Elige un porcentaje rápido o ingresa un monto específico.</p>
            <div className="table-quick-chips" style={{ marginBottom: '10px' }}>
              {[5, 10, 15, 20, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`table-quick-chip${discountType === 'percent' && Number(discountValue) === pct ? ' selected' : ''}`}
                  onClick={() => {
                    setDiscountType('percent');
                    setDiscountValue(String(pct));
                  }}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <div className="form-row">
              <label>
                Tipo
                <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}>
                  <option value="percent">Porcentaje (%)</option>
                  <option value="amount">Monto fijo ($)</option>
                </select>
              </label>
              <label>
                Valor
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder={discountType === 'percent' ? 'Ej. 10' : 'Ej. 25.00'}
                />
              </label>
            </div>
            <label>
              Motivo (opcional)
              <input
                type="text"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="Ej. Cliente frecuente, Promoción..."
              />
            </label>
            <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
              <button
                type="button"
                className="coffee-link"
                onClick={() => {
                  setDiscountValue('');
                  setDiscountReason('');
                  setShowDiscountModal(false);
                }}
              >
                Quitar descuento
              </button>
              <button
                type="button"
                className="coffee-primary"
                onClick={() => setShowDiscountModal(false)}
              >
                Aplicar ({cartDiscountAmount > 0 ? `−${money(cartDiscountAmount)}` : '$0.00'})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REGALO / CORTESÍA ────────────────────────── */}
      {showCourtesyModal && (
        <div className="modal-backdrop">
          <div className="modifier-modal coffee-form" style={{ maxWidth: '460px' }}>
            <button type="button" className="modal-close" onClick={() => setShowCourtesyModal(false)}>×</button>
            <small>REGALOS Y CORTESÍAS</small>
            <h2>Marcar producto sin cobro ($0.00)</h2>
            <p>Los productos marcados como regalo no se cobran en el ticket, pero sí descuentan inventario.</p>
            <div className="report-list" style={{ margin: '10px 0 14px', maxHeight: '260px', overflowY: 'auto' }}>
              {cart.map((line) => (
                <article key={line.key} style={{ cursor: 'pointer' }} onClick={() =>
                  setCart((lines) =>
                    lines.map((i) => i.key === line.key ? { ...i, isCourtesy: !i.isCourtesy } : i),
                  )
                }>
                  <div>
                    <strong>{line.quantity} × {line.product.name}</strong>
                    <small>{line.isCourtesy ? '🎁 Marcado como regalo ($0.00)' : `Precio normal: ${money((Number(line.product.price) + line.options.reduce((s, o) => s + Number(o.priceDelta), 0)) * line.quantity)}`}</small>
                  </div>
                  <button
                    type="button"
                    className={`table-quick-chip${line.isCourtesy ? ' selected' : ''}`}
                  >
                    {line.isCourtesy ? '✓ Regalo' : 'Hacer regalo'}
                  </button>
                </article>
              ))}
            </div>
            <button type="button" className="coffee-primary" onClick={() => setShowCourtesyModal(false)}>
              Listo
            </button>
          </div>
        </div>
      )}

      {/* ── MODAL: CAMBIO RÁPIDO POR LLAVE / PIN ────────────── */}
      {showPinSwitchModal && (
        <div className="modal-backdrop">
          <form className="modifier-modal coffee-form" style={{ maxWidth: '360px' }} onSubmit={handlePinSwitchSubmit}>
            <button type="button" className="modal-close" onClick={() => setShowPinSwitchModal(false)}>×</button>
            <small>LLAVE PERSONAL</small>
            <h2>Cambiar de Cajero / Empleado</h2>
            <p>Ingresa tu PIN personal de 4 a 6 dígitos para tomar el turno.</p>
            <label>
              PIN / Llave
              <input
                autoFocus
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4,6}"
                maxLength={6}
                value={pinSwitchInput}
                onChange={(e) => setPinSwitchInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                style={{ textAlign: 'center', fontSize: '22px', letterSpacing: '8px' }}
                required
              />
            </label>
            <div className="pin-keypad">
              {['1','2','3','4','5','6','7','8','9','⌫','0','✓'].map((k) => (
                <button
                  key={k}
                  type={k === '✓' ? 'submit' : 'button'}
                  className={`table-quick-chip${k === '✓' ? ' selected' : ''}`}
                  style={{ padding: '12px', fontSize: '16px' }}
                  onClick={() => {
                    if (k === '⌫') setPinSwitchInput((p) => p.slice(0, -1));
                    else if (k !== '✓' && pinSwitchInput.length < 6) setPinSwitchInput((p) => p + k);
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: DIVIDIR CUENTA POR PRODUCTOS ─────────────── */}
      {splitOrderTarget && !paymentOpen && (
        <div className="modal-backdrop">
          <div className="modifier-modal coffee-form" style={{ maxWidth: '480px' }}>
            <button type="button" className="modal-close" onClick={() => { setSplitOrderTarget(null); setSplitSelectedIds([]); }}>×</button>
            <small>DIVIDIR CUENTA · {splitOrderTarget.tableName}</small>
            <h2>Selecciona los productos a cobrar</h2>
            <p>Los productos seleccionados se cobrarán ahora y los demás seguirán abiertos en la mesa.</p>
            <div className="report-list" style={{ margin: '10px 0 14px', maxHeight: '260px', overflowY: 'auto' }}>
              {splitOrderTarget.items.map((item) => {
                const selected = splitSelectedIds.includes(item.id);
                return (
                  <article
                    key={item.id}
                    style={{ cursor: 'pointer', borderLeft: selected ? '3px solid var(--green)' : undefined }}
                    onClick={() =>
                      setSplitSelectedIds((ids) =>
                        ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id],
                      )
                    }
                  >
                    <div>
                      <strong>{item.quantity} × {item.productName}</strong>
                      <small>{item.modifiers.map((m) => m.name).join(', ') || 'Sin extras'}</small>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <b>{money(item.subtotal)}</b>
                      <span className={`table-quick-chip${selected ? ' selected' : ''}`}>
                        {selected ? '✓' : 'Elegir'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="coffee-link" onClick={() => { setSplitOrderTarget(null); setSplitSelectedIds([]); }}>Cancelar</button>
              <button
                type="button"
                className="coffee-primary"
                disabled={splitSelectedIds.length === 0}
                onClick={() => {
                  setOrderToCharge(splitOrderTarget);
                  resetPaymentModalState();
                  setPaymentOpen(true);
                }}
              >
                💳 Cobrar seleccionados ({money(
                  splitOrderTarget.items
                    .filter((i) => splitSelectedIds.includes(i.id))
                    .reduce((s, i) => s + Number(i.subtotal), 0),
                )})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REGISTRAR MERMA ──────────────────────────── */}
      {mermaStock && (
        <div className="modal-backdrop">
          <form className="modifier-modal coffee-form" style={{ maxWidth: '460px' }} onSubmit={submitMerma}>
            <button type="button" className="modal-close" onClick={() => setMermaStock(null)}>×</button>
            <small>CONTROL DE MERMAS</small>
            <h2>Registrar baja / pérdida de insumo</h2>
            <p>Descuenta existencias echadas a perder o caducadas sin revolverlas con ventas.</p>
            <label>
              Insumo
              <select
                value={mermaStock.id}
                onChange={(e) => {
                  const found = stocks.find((s) => s.id === e.target.value);
                  if (found) setMermaStock(found);
                }}
              >
                {stocks.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ingredient.name} (Stock: {Number(s.quantity)} {s.ingredient.unit})
                  </option>
                ))}
              </select>
            </label>
            <div className="form-row">
              <label>
                Cantidad perdida ({mermaStock.ingredient.unit}) *
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={mermaQuantity}
                  onChange={(e) => setMermaQuantity(e.target.value)}
                  placeholder="Ej. 0.5"
                  required
                />
              </label>
              <label>
                Costo estimado de merma
                <input
                  type="text"
                  readOnly
                  value={money((Number(mermaQuantity) || 0) * Number(mermaStock.averageUnitCost || 0))}
                />
              </label>
            </div>
            <div>
              <small style={{ display: 'block', marginBottom: '6px', color: 'var(--muted)' }}>Motivo de la merma:</small>
              <div className="table-quick-chips" style={{ marginBottom: '8px' }}>
                {['Caducidad', 'Error de preparación', 'Derrame / Dañado', 'Calidad / Mal estado'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`table-quick-chip${mermaReason === r ? ' selected' : ''}`}
                    onClick={() => setMermaReason(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={mermaReason}
                onChange={(e) => setMermaReason(e.target.value)}
                placeholder="Motivo..."
                required
              />
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '14px' }}>
              <button type="button" className="coffee-link" onClick={() => setMermaStock(null)}>Cancelar</button>
              <button type="submit" className="danger-button" disabled={busy}>⚠️ Registrar Merma</button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: EDITAR EMPLEADO Y LLAVE PIN ──────────────── */}
      {editingEmployee && (
        <div className="modal-backdrop">
          <form className="modifier-modal coffee-form" style={{ maxWidth: '460px' }} onSubmit={handleSaveEmployeeEdit}>
            <button type="button" className="modal-close" onClick={() => setEditingEmployee(null)}>×</button>
            <small>EDITAR EMPLEADO</small>
            <h2>{editingEmployee.firstName} {editingEmployee.lastName}</h2>
            <p>{editingEmployee.email}</p>
            <div className="form-row">
              <label>Nombre<input name="firstName" defaultValue={editingEmployee.firstName} required /></label>
              <label>Apellido<input name="lastName" defaultValue={editingEmployee.lastName} required /></label>
            </div>
            <div className="form-row">
              <label>
                Rol
                <select name="roleId" defaultValue={editingEmployee.role?.id || ''} required>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Estado
                <select name="status" defaultValue={editingEmployee.status === 'blocked' ? 'blocked' : 'active'}>
                  <option value="active">🟢 Activo</option>
                  <option value="blocked">🔴 Bloqueado</option>
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                Nueva Llave / PIN (4–6 dígitos)
                <input name="pin" type="password" inputMode="numeric" pattern="^$|^[0-9]{4,6}$" maxLength={6} placeholder={editingEmployee.hasPin ? 'Dejar vacío para quitar o escribir nuevo' : 'Ej. 1234'} />
              </label>
              <label>
                Nueva Contraseña (opcional)
                <input name="password" type="password" minLength={6} placeholder="Dejar vacío para mantener" />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
              <button type="button" className="coffee-link" onClick={() => setEditingEmployee(null)}>Cancelar</button>
              <button type="submit" className="coffee-primary" disabled={busy}>Guardar cambios</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
