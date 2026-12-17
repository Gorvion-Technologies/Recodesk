export type Role = 'ADMIN' | 'SUPERVISOR' | 'COLLECTOR';
export type PaymentMode = 'CASH' | 'UPI';
export type Product = 'HDFC' | 'HERO' | 'CWC' | 'OTHERS';
export type CollectionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const PRODUCTS: Product[] = ['HDFC', 'HERO', 'CWC', 'OTHERS'];

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: Role;
}

// Who a user reports to: a Collector reports to their Supervisor, a Supervisor
// reports to the Admin by default, and the Admin reports to no one (null).
export interface ReportsTo {
  id: string;
  fullName: string;
  role: Role;
}

export interface User extends AuthUser {
  supervisorId: string | null;
  reportsTo: ReportsTo | null;
  createdAt: string;
}

export interface CustomerSummary {
  id: string;
  customerName: string;
  mobileNumber: string;
  address: string;
  loanAccountNumber: string;
  originalLoanAmount: string;
  installmentAmount: string;
  tenureMonths: number | null;
  totalCollected: string;
  pendingAmount: string;
  pendingApproval: string;
  product: Product;
  location: string | null;
  remarks: string | null;
  supervisorId: string | null;
  collectorId: string | null;
  supervisor: { id: string; fullName: string } | null;
  collector: { id: string; fullName: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionRecord {
  id: string;
  customerId: string;
  collectedById: string;
  amount: string;
  paymentMode: PaymentMode;
  screenshotUrl: string | null;
  remarks: string | null;
  status: CollectionStatus;
  reviewedAt: string | null;
  reviewerNote: string | null;
  collectedAt: string;
  createdAt: string;
  collectedBy: { id: string; fullName: string; role: Role };
  customer: {
    id: string;
    customerName: string;
    loanAccountNumber: string;
    product?: Product;
    location?: string | null;
    supervisor?: { id: string; fullName: string } | null;
  };
}

export type DashboardRange = 'today' | 'week' | 'month' | 'all' | 'custom';

export interface DashboardParams {
  range: DashboardRange;
  from?: string; // YYYY-MM-DD, only for range === 'custom'
  to?: string; // YYYY-MM-DD, only for range === 'custom'
}

export interface AdminDashboard {
  range: DashboardRange;
  totalCustomers: number;
  totalOutstanding: string;
  todaysCollection: string;
  rangeCollection: string;
  pendingApprovalsCount: number;
  recentCollections: CollectionRecord[];
}

export interface SupervisorDashboard {
  range: DashboardRange;
  assignedCustomers: number;
  todaysCollection: string;
  rangeCollection: string;
  teamCollectionsTotal: string;
  pendingRecovery: string;
}

export interface CollectorDashboard {
  range: DashboardRange;
  assignedCustomers: number;
  todaysCollection: string;
  rangeCollection: string;
  totalRecovery: string;
  pendingRecovery: string;
}

export interface MonthlySeries {
  months: number;
  series: { month: string; amount: string }[];
}

// ---- Monthly targets & collector performance (feature 1) ----

export type NonPaymentReason =
  | 'NOT_AVAILABLE'
  | 'REFUSED'
  | 'FINANCIAL_DIFFICULTY'
  | 'PARTIAL_PROMISE'
  | 'DISPUTE'
  | 'RELOCATED'
  | 'OTHER';

export const NON_PAYMENT_REASONS: { value: NonPaymentReason; label: string }[] = [
  { value: 'NOT_AVAILABLE', label: 'Not available / not reachable' },
  { value: 'FINANCIAL_DIFFICULTY', label: 'Financial difficulty' },
  { value: 'PARTIAL_PROMISE', label: 'Promised to pay later' },
  { value: 'REFUSED', label: 'Refused to pay' },
  { value: 'DISPUTE', label: 'Disputes the amount' },
  { value: 'RELOCATED', label: 'Relocated / moved away' },
  { value: 'OTHER', label: 'Other' },
];

export function nonPaymentReasonLabel(reason: NonPaymentReason | null): string {
  if (!reason) return '';
  return NON_PAYMENT_REASONS.find((r) => r.value === reason)?.label ?? reason;
}

export interface PerformanceRow {
  collectorId: string;
  collectorName: string;
  username: string;
  supervisorName: string | null;
  hasTarget: boolean;
  target: string;
  collected: string;
  shortfall: string;
  surplus: string;
  achievementPct: number | null;
  assignedCustomers: number;
  paidCustomers: number;
  unpaidCustomers: number;
  nonPaymentLogged: number;
}

export interface PerformanceResponse {
  year: number;
  month: number;
  label: string;
  rows: PerformanceRow[];
  totals: {
    target: string;
    collected: string;
    shortfall: string;
    assignedCustomers: number;
    paidCustomers: number;
    unpaidCustomers: number;
  };
}

export interface BreakdownCustomer {
  id: string;
  customerName: string;
  loanAccountNumber: string;
  product: Product;
  location: string | null;
  mobileNumber: string;
  pendingAmount: string;
  installmentAmount: string; // base monthly EMI
  expectedAmount: string; // expected this month (override ?? installment)
  hasOverride: boolean; // a per-month adjustment is set
  dueNote: string | null;
  paidThisMonth: boolean;
  amountPaidThisMonth: string;
  lastPaymentAt: string | null;
  reason: NonPaymentReason | null;
  reasonNote: string | null;
  promisedToPayAt: string | null;
}

export interface BreakdownResponse {
  year: number;
  month: number;
  label: string;
  collector: {
    id: string;
    fullName: string;
    username: string;
    supervisor: { fullName: string } | null;
  };
  target: string | null;
  totalExpected: string;
  collected: string;
  assignedCustomers: number;
  paidCustomers: number;
  unpaidCustomers: number;
  customers: BreakdownCustomer[];
}

// ---- Cash handovers / salary-advance ledger (feature 2) ----

export type RemittanceStatus = 'PENDING' | 'RECOVERED';

export interface Remittance {
  id: string;
  collectorId: string;
  year: number;
  month: number;
  collectedAmount: string;
  handedOverAmount: string;
  retainedAmount: string;
  note: string | null;
  status: RemittanceStatus;
  recoveredAt: string | null;
  recoveredNote: string | null;
  remittedAt: string;
  collector: {
    id: string;
    fullName: string;
    username: string;
    supervisor: { fullName: string } | null;
  };
}

export interface RemittanceSummaryRow {
  collectorId: string;
  collectorName: string;
  supervisorName: string | null;
  collected: string;
  handedOver: string;
  retained: string;
  outstanding: string;
  recovered: string;
  count: number;
}

export interface RemittanceSummary {
  rows: RemittanceSummaryRow[];
  totals: {
    collected: string;
    handedOver: string;
    retained: string;
    outstanding: string;
    recovered: string;
  };
}

// Shared month/date filter shape used by the new modules.
export interface MonthFilter {
  year: number;
  month: number;
}
