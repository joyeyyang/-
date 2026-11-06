export type UserRole = 'admin' | 'leader';

export interface UserProfile {
  /** staff.id（本機示範模式則為固定字串） */
  id: string;
  /** Supabase auth.users.id（本機示範模式為 undefined） */
  authUserId?: string;
  /** 登入用的 Google 帳號 */
  email?: string;
  name: string;
  role: UserRole;
  title: string;
  /** 例如「1號結帳窗口」 */
  windowNo?: string;
  avatarColor: string;
  /** 停用的帳號不可登入 */
  isActive?: boolean;
}

export type ProductCategory = 'bowl' | 'addon' | 'beverage' | 'other';

export interface ProductItem {
  id: string;
  name: string;
  price: number;
  category: ProductCategory;
  description?: string;
  isAvailable: boolean;
  popular?: boolean;
}

export interface CartItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  category: ProductCategory;
  note?: string;
}

export type PaymentMethod = 'cash' | 'voucher' | 'linepay';

export interface TransactionItem {
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface Transaction {
  id: string;
  orderNumber: string;
  timestamp: number;
  leaderId: string;
  leaderName: string;
  items: TransactionItem[];
  totalAmount: number;
  cashReceived: number;
  changeGiven: number;
  paymentMethod: PaymentMethod;
  note?: string;
  status: 'completed' | 'voided';
  voidReason?: string;
  updatedAt?: number;
  updatedBy?: string;
}

export type ExpenseCategory = 'fruits' | 'packaging' | 'ice_condiments' | 'deco_misc';

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  recordedBy: string;
  date: string;
  note?: string;
}

export interface FinancialSummary {
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  totalOrders: number;
  voidedOrders: number;
  totalBowlsSold: number;
  leaderStats: Record<string, { name: string; count: number; revenue: number }>;
  productStats: Record<string, { name: string; count: number; revenue: number }>;
}

