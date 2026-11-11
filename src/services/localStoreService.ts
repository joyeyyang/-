/**
 * localStorage 版資料存取服務。
 *
 * 用途：未設定 Supabase 環境變數時的離線／本機開發備援。
 * 資料僅存在於單一瀏覽器，不會跨裝置同步。
 */

import {
  ProductItem,
  Transaction,
  ExpenseItem,
  FinancialSummary,
  UserProfile,
} from '../types';
import { SYSTEM_USERS } from '../data/users';
import {
  IStoreService,
  SAMPLE_MENU,
  StaffInput,
  StaffUpdate,
  computeFinancialSummary,
  exportTransactionsCSV,
} from './storeShared';

export class LocalStorageStoreService implements IStoreService {
  private subscribers: Set<() => void> = new Set();
  // 使用 clean_v2 key 確保覆蓋先前測試的預載資料，啟動時完全乾淨空白！
  // 多店家：101 維持原 key（保留舊本機資料），其他店加代號前綴。
  private storageKeys;

  constructor(
    private readonly shopSlug: string = '101',
    private readonly orderPrefix: string = '#101-'
  ) {
    const prefix = shopSlug === '101' ? '101_fruit_bowl' : `shop_${shopSlug}`;
    this.storageKeys = {
      products: `${prefix}_clean_products_v2`,
      transactions: `${prefix}_clean_transactions_v2`,
      expenses: `${prefix}_clean_expenses_v2`,
      orderSeq: `${prefix}_clean_seq_v2`,
      initialized: `${prefix}_initialized_v2`,
      staff: `${prefix}_staff_v1`,
    };
    this.initDefaultData();
  }

  private initDefaultData() {
    if (!localStorage.getItem(this.storageKeys.initialized)) {
      // 依使用者指示：初始完全空白，不含任何預設餐點與交易紀錄！
      localStorage.setItem(this.storageKeys.products, JSON.stringify([]));
      localStorage.setItem(this.storageKeys.transactions, JSON.stringify([]));
      localStorage.setItem(this.storageKeys.expenses, JSON.stringify([]));
      localStorage.setItem(this.storageKeys.orderSeq, '1');
      localStorage.setItem(this.storageKeys.initialized, 'true');
    }
  }

  private notify() {
    this.subscribers.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error('Subscription callback error:', err);
      }
    });
  }

  public subscribe(callback: () => void): () => void {
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  // 商品操作
  public async getProducts(): Promise<ProductItem[]> {
    const raw = localStorage.getItem(this.storageKeys.products);
    return raw ? JSON.parse(raw) : [];
  }

  public async saveProduct(product: Omit<ProductItem, 'id'> & { id?: string }): Promise<ProductItem> {
    const products = await this.getProducts();
    let savedItem: ProductItem;

    if (product.id) {
      const idx = products.findIndex((p) => p.id === product.id);
      if (idx !== -1) {
        savedItem = { ...products[idx], ...product } as ProductItem;
        products[idx] = savedItem;
      } else {
        savedItem = { ...product, id: product.id } as ProductItem;
        products.push(savedItem);
      }
    } else {
      savedItem = {
        ...product,
        id: 'prod-' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
      };
      products.push(savedItem);
    }

    localStorage.setItem(this.storageKeys.products, JSON.stringify(products));
    this.notify();
    return savedItem;
  }

  public async deleteProduct(id: string): Promise<void> {
    const products = await this.getProducts();
    const filtered = products.filter((p) => p.id !== id);
    localStorage.setItem(this.storageKeys.products, JSON.stringify(filtered));
    this.notify();
  }

  public async loadSampleMenu(): Promise<ProductItem[]> {
    const createdItems: ProductItem[] = SAMPLE_MENU.map((m, idx) => ({
      ...m,
      id: 'sample-' + Date.now().toString(36) + idx,
    }));
    localStorage.setItem(this.storageKeys.products, JSON.stringify(createdItems));
    this.notify();
    return createdItems;
  }

  // 交易操作
  public async getTransactions(): Promise<Transaction[]> {
    const raw = localStorage.getItem(this.storageKeys.transactions);
    const list: Transaction[] = raw ? JSON.parse(raw) : [];
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }

  public async addTransaction(
    tx: Omit<Transaction, 'id' | 'orderNumber' | 'timestamp'>
  ): Promise<Transaction> {
    const transactions = await this.getTransactions();
    const currentSeq = parseInt(localStorage.getItem(this.storageKeys.orderSeq) || '1', 10);
    const orderNumber = `${this.orderPrefix}${currentSeq.toString().padStart(4, '0')}`;
    localStorage.setItem(this.storageKeys.orderSeq, (currentSeq + 1).toString());

    const newTx: Transaction = {
      ...tx,
      id: 'tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 6),
      orderNumber,
      timestamp: Date.now(),
      status: 'completed',
    };

    transactions.unshift(newTx);
    localStorage.setItem(this.storageKeys.transactions, JSON.stringify(transactions));
    this.notify();
    return newTx;
  }

  public async updateTransaction(
    id: string,
    updates: Partial<Transaction>,
    actor: UserProfile
  ): Promise<Transaction> {
    const transactions = await this.getTransactions();
    const idx = transactions.findIndex((t) => t.id === id);
    if (idx === -1) {
      throw new Error('找不到該筆交易紀錄');
    }

    const updated: Transaction = {
      ...transactions[idx],
      ...updates,
      updatedAt: Date.now(),
      updatedBy: actor.name,
    };

    transactions[idx] = updated;
    localStorage.setItem(this.storageKeys.transactions, JSON.stringify(transactions));
    this.notify();
    return updated;
  }

  public async voidTransaction(
    id: string,
    reason: string,
    actor: UserProfile
  ): Promise<Transaction> {
    const transactions = await this.getTransactions();
    const idx = transactions.findIndex((t) => t.id === id);
    if (idx === -1) {
      throw new Error('找不到該筆交易紀錄');
    }

    const voided: Transaction = {
      ...transactions[idx],
      status: 'voided',
      voidReason: reason || '管理員作廢退款',
      updatedAt: Date.now(),
      updatedBy: actor.name,
    };

    transactions[idx] = voided;
    localStorage.setItem(this.storageKeys.transactions, JSON.stringify(transactions));
    this.notify();
    return voided;
  }

  public async deleteTransaction(id: string): Promise<void> {
    const transactions = await this.getTransactions();
    const filtered = transactions.filter((t) => t.id !== id);
    if (filtered.length === transactions.length) {
      throw new Error('找不到該筆交易紀錄');
    }
    localStorage.setItem(this.storageKeys.transactions, JSON.stringify(filtered));
    this.notify();
  }

  // 支出花費操作
  public async getExpenses(): Promise<ExpenseItem[]> {
    const raw = localStorage.getItem(this.storageKeys.expenses);
    return raw ? JSON.parse(raw) : [];
  }

  public async addExpense(expense: Omit<ExpenseItem, 'id'>): Promise<ExpenseItem> {
    const expenses = await this.getExpenses();
    const newExp: ExpenseItem = {
      ...expense,
      id: 'exp-' + Date.now().toString(36),
    };
    expenses.unshift(newExp);
    localStorage.setItem(this.storageKeys.expenses, JSON.stringify(expenses));
    this.notify();
    return newExp;
  }

  public async deleteExpense(id: string): Promise<void> {
    const expenses = await this.getExpenses();
    const filtered = expenses.filter((e) => e.id !== id);
    localStorage.setItem(this.storageKeys.expenses, JSON.stringify(filtered));
    this.notify();
  }

  // 全部歸零重設
  public async resetAllData(): Promise<void> {
    localStorage.setItem(this.storageKeys.products, JSON.stringify([]));
    localStorage.setItem(this.storageKeys.transactions, JSON.stringify([]));
    localStorage.setItem(this.storageKeys.expenses, JSON.stringify([]));
    localStorage.setItem(this.storageKeys.orderSeq, '1');
    this.notify();
  }

  // 財務統計
  public async getFinancialSummary(): Promise<FinancialSummary> {
    const [transactions, expenses] = await Promise.all([
      this.getTransactions(),
      this.getExpenses(),
    ]);
    return computeFinancialSummary(transactions, expenses);
  }

  // 人員與權限（本機示範模式：資料存在 localStorage，不會建立真實登入帳號）
  public async getStaff(): Promise<UserProfile[]> {
    const raw = localStorage.getItem(this.storageKeys.staff);
    if (!raw) {
      localStorage.setItem(this.storageKeys.staff, JSON.stringify(SYSTEM_USERS));
      return [...SYSTEM_USERS];
    }
    return JSON.parse(raw);
  }

  public async addStaff(input: StaffInput): Promise<UserProfile> {
    const staff = await this.getStaff();
    const email = input.email.trim().toLowerCase();
    if (staff.some((s) => s.email?.toLowerCase() === email)) {
      throw new Error('這個 Google 帳號已在名單中');
    }

    const created: UserProfile = {
      id: 'staff-' + Date.now().toString(36),
      email,
      name: input.name.trim(),
      role: input.role,
      title: input.title?.trim() || (input.role === 'admin' ? '管理員' : '組長'),
      windowNo: input.windowNo?.trim() || undefined,
      avatarColor: input.role === 'admin' ? 'bg-zinc-900 text-white' : 'bg-zinc-800 text-white',
      isActive: true,
    };

    staff.push(created);
    localStorage.setItem(this.storageKeys.staff, JSON.stringify(staff));
    this.notify();
    return created;
  }

  public async updateStaff(id: string, updates: StaffUpdate): Promise<UserProfile> {
    const staff = await this.getStaff();
    const idx = staff.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('找不到該人員');

    const next: UserProfile = { ...staff[idx], ...updates };
    const remainingAdmins = staff.filter(
      (s) => s.id !== id && s.role === 'admin' && s.isActive !== false
    ).length;
    if (
      staff[idx].role === 'admin' &&
      staff[idx].isActive !== false &&
      (next.role !== 'admin' || next.isActive === false) &&
      remainingAdmins === 0
    ) {
      throw new Error('不可降級或停用最後一位管理員');
    }

    staff[idx] = next;
    localStorage.setItem(this.storageKeys.staff, JSON.stringify(staff));
    this.notify();
    return next;
  }

  public async deleteStaff(id: string): Promise<void> {
    const staff = await this.getStaff();
    const target = staff.find((s) => s.id === id);
    if (!target) return;

    const remainingAdmins = staff.filter(
      (s) => s.id !== id && s.role === 'admin' && s.isActive !== false
    ).length;
    if (target.role === 'admin' && target.isActive !== false && remainingAdmins === 0) {
      throw new Error('不可刪除最後一位管理員');
    }

    localStorage.setItem(
      this.storageKeys.staff,
      JSON.stringify(staff.filter((s) => s.id !== id))
    );
    this.notify();
  }

  // 匯出 CSV
  public exportCSV(transactions: Transaction[]): string {
    return exportTransactionsCSV(transactions);
  }
}
