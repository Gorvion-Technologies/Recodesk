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

export interface User extends AuthUser {
  supervisorId: string | null;
  createdAt: string;
}

export interface CustomerSummary {
  id: string;
  customerName: string;
  mobileNumber: string;
  address: string;
  loanAccountNumber: string;
  originalLoanAmount: string;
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

export type DashboardRange = 'today' | 'week' | 'month' | 'all';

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
