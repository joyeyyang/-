/**
 * Supabase 版資料存取服務。
 *
 * 對應資料表（見 supabase/migrations/20261030094355_init_store_schema.sql）：
 *   public.products / public.transactions / public.expenses
 * 訂單編號由 RPC public.next_order_number() 產生，避免多裝置撞號。
 * 並透過 Realtime (postgres_changes) 讓各裝置即時同步。
 */

import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ProductItem,
  ProductCategory,
  PaymentMethod,
  Transaction,
  TransactionItem,
  ExpenseItem,
  ExpenseCategory,
  FinancialSummary,
  UserProfile,
} from '../types';
import { requireSupabase } from '../lib/supabase';
import { mapStaffRow, type StaffRow } from './authService';
import {
  IStoreService,
  SAMPLE_MENU,
  StaffInput,
  StaffUpdate,
  computeFinancialSummary,
  exportTransactionsCSV,
} from './storeShared';

interface ProductRow {
  id: string;
  name: string;
  price: number;
  category: ProductCategory;
  description: string | null;
  is_available: boolean;
  popular: boolean;
  created_at: string;
}

interface TransactionRow {
  id: string;
  order_number: string;
  created_at: string;
  leader_id: string;
  leader_name: string;
  items: TransactionItem[];
  total_amount: number;
  cash_received: number;
  change_given: number;
  payment_method: PaymentMethod;
  note: string | null;
  status: 'completed' | 'voided';
  void_reason: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

interface ExpenseRow {
  id: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  recorded_by: string;
  spent_on: string;
  note: string | null;
  created_at: string;
}

const toProduct = (row: ProductRow): ProductItem => ({
  id: row.id,
  name: row.name,
  price: row.price,
  category: row.category,
  description: row.description ?? undefined,
  isAvailable: row.is_available,
  popular: row.popular,
});

const toTransaction = (row: TransactionRow): Transaction => ({
  id: row.id,
  orderNumber: row.order_number,
  timestamp: new Date(row.created_at).getTime(),
  leaderId: row.leader_id,
  leaderName: row.leader_name,
  items: Array.isArray(row.items) ? row.items : [],
  totalAmount: row.total_amount,
  cashReceived: row.cash_received,
  changeGiven: row.change_given,
  paymentMethod: row.payment_method,
  note: row.note ?? undefined,
  status: row.status,
  voidReason: row.void_reason ?? undefined,
  updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : undefined,
  updatedBy: row.updated_by ?? undefined,
});

const toExpense = (row: ExpenseRow): ExpenseItem => ({
  id: row.id,
  title: row.title,
  amount: row.amount,
  category: row.category,
  recordedBy: row.recorded_by,
  date: row.spent_on,
  note: row.note ?? undefined,
});

/** 將 Partial<Transaction> 轉為資料表欄位，僅包含有帶入的欄位 */
function toTransactionPatch(updates: Partial<Transaction>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  if (updates.orderNumber !== undefined) patch.order_number = updates.orderNumber;
  if (updates.leaderId !== undefined) patch.leader_id = updates.leaderId;
  if (updates.leaderName !== undefined) patch.leader_name = updates.leaderName;
  if (updates.items !== undefined) patch.items = updates.items;
  if (updates.totalAmount !== undefined) patch.total_amount = updates.totalAmount;
  if (updates.cashReceived !== undefined) patch.cash_received = updates.cashReceived;
  if (updates.changeGiven !== undefined) patch.change_given = updates.changeGiven;
  if (updates.paymentMethod !== undefined) patch.payment_method = updates.paymentMethod;
  if (updates.note !== undefined) patch.note = updates.note ?? null;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.voidReason !== undefined) patch.void_reason = updates.voidReason ?? null;
  if (updates.updatedBy !== undefined) patch.updated_by = updates.updatedBy ?? null;

  return patch;
}

const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;

export class SupabaseStoreService implements IStoreService {
  private subscribers: Set<() => void> = new Set();
  private channel: RealtimeChannel | null = null;

  /** 此服務只作用在這一家店的資料（多店家隔離） */
  constructor(private readonly shopId: string) {}

  private notify() {
    this.subscribers.forEach((cb) => {
      try {
        cb();
      } catch (err) {
        console.error('Subscription callback error:', err);
      }
    });
  }

  /** 第一次有人訂閱時才建立 Realtime 連線 */
  private ensureRealtime() {
    if (this.channel) return;

    const client = requireSupabase();
    const shopFilter = `shop_id=eq.${this.shopId}`;
    this.channel = client
      .channel(`store-sync-${this.shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products', filter: shopFilter },
        () => this.notify()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions', filter: shopFilter },
        () => this.notify()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: shopFilter },
        () => this.notify()
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('[Supabase Realtime] 連線異常，狀態：', status);
        }
      });
  }

  public subscribe(callback: () => void): () => void {
    this.ensureRealtime();
    this.subscribers.add(callback);
    return () => {
      this.subscribers.delete(callback);
    };
  }

  // 商品操作
  public async getProducts(): Promise<ProductItem[]> {
    const { data, error } = await requireSupabase()
      .from('products')
      .select('*')
      .eq('shop_id', this.shopId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(`讀取商品失敗：${error.message}`);
    return (data as ProductRow[]).map(toProduct);
  }

  public async saveProduct(
    product: Omit<ProductItem, 'id'> & { id?: string }
  ): Promise<ProductItem> {
    const row = {
      id: product.id || newId('prod'),
      shop_id: this.shopId,
      name: product.name,
      price: product.price,
      category: product.category,
      description: product.description ?? null,
      is_available: product.isAvailable,
      popular: product.popular ?? false,
    };

    const { data, error } = await requireSupabase()
      .from('products')
      .upsert(row, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw new Error(`儲存商品失敗：${error.message}`);
    return toProduct(data as ProductRow);
  }

  public async deleteProduct(id: string): Promise<void> {
    const { error } = await requireSupabase().from('products').delete().eq('id', id);
    if (error) throw new Error(`刪除商品失敗：${error.message}`);
  }

  public async loadSampleMenu(): Promise<ProductItem[]> {
    const client = requireSupabase();

    // 與原本行為一致：載入範本菜單會取代目前品項
    const { error: deleteError } = await client
      .from('products')
      .delete()
      .eq('shop_id', this.shopId);
    if (deleteError) throw new Error(`清除舊品項失敗：${deleteError.message}`);

    const rows = SAMPLE_MENU.map((m, idx) => ({
      id: `sample-${Date.now().toString(36)}${idx}`,
      shop_id: this.shopId,
      name: m.name,
      price: m.price,
      category: m.category,
      description: m.description ?? null,
      is_available: m.isAvailable,
      popular: m.popular ?? false,
    }));

    const { data, error } = await client.from('products').insert(rows).select();
    if (error) throw new Error(`載入範本菜單失敗：${error.message}`);
    return (data as ProductRow[]).map(toProduct);
  }

  // 交易操作
  public async getTransactions(): Promise<Transaction[]> {
    const { data, error } = await requireSupabase()
      .from('transactions')
      .select('*')
      .eq('shop_id', this.shopId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`讀取交易紀錄失敗：${error.message}`);
    return (data as TransactionRow[]).map(toTransaction);
  }

  public async addTransaction(
    tx: Omit<Transaction, 'id' | 'orderNumber' | 'timestamp'>
  ): Promise<Transaction> {
    const client = requireSupabase();

    // 由資料庫 sequence 配發單號，多台裝置同時結帳也不會重複
    const { data: orderNumber, error: seqError } = await client.rpc('next_order_number_v2', {
      p_shop_id: this.shopId,
    });
    if (seqError) throw new Error(`取得訂單編號失敗：${seqError.message}`);

    const row = {
      id: newId('tx'),
      shop_id: this.shopId,
      order_number: orderNumber as string,
      leader_id: tx.leaderId,
      leader_name: tx.leaderName,
      items: tx.items,
      total_amount: tx.totalAmount,
      cash_received: tx.cashReceived,
      change_given: tx.changeGiven,
      payment_method: tx.paymentMethod,
      note: tx.note ?? null,
      status: tx.status ?? 'completed',
    };

    const { data, error } = await client.from('transactions').insert(row).select().single();
    if (error) throw new Error(`建立交易失敗：${error.message}`);
    return toTransaction(data as TransactionRow);
  }

  public async updateTransaction(
    id: string,
    updates: Partial<Transaction>,
    actor: UserProfile
  ): Promise<Transaction> {
    const patch = {
      ...toTransactionPatch(updates),
      updated_at: new Date().toISOString(),
      updated_by: actor.name,
    };

    const { data, error } = await requireSupabase()
      .from('transactions')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`更新交易失敗：${error.message}`);
    if (!data) throw new Error('找不到該筆交易紀錄');
    return toTransaction(data as TransactionRow);
  }

  public async voidTransaction(
    id: string,
    reason: string,
    actor: UserProfile
  ): Promise<Transaction> {
    const { data, error } = await requireSupabase()
      .from('transactions')
      .update({
        status: 'voided',
        void_reason: reason || '管理員作廢退款',
        updated_at: new Date().toISOString(),
        updated_by: actor.name,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`作廢交易失敗：${error.message}`);
    if (!data) throw new Error('找不到該筆交易紀錄');
    return toTransaction(data as TransactionRow);
  }

  /**
   * 永久刪除交易（管理員專用）。
   * 走資料庫 RPC delete_transaction：先刪參照此交易的自助點單、再刪交易，
   * 整個函式在同一個資料庫交易中執行，失敗會整體 rollback，不留半套。
   */
  public async deleteTransaction(id: string): Promise<void> {
    const { error } = await requireSupabase().rpc('delete_transaction', {
      p_transaction_id: id,
    });
    if (error) {
      if (error.code === 'PGRST202') {
        throw new Error('正式站尚未套用刪除訂單所需的資料庫更新（migration），請先套用後再試');
      }
      throw new Error(`刪除交易失敗：${error.message}`);
    }
  }

  // 支出花費操作
  public async getExpenses(): Promise<ExpenseItem[]> {
    const { data, error } = await requireSupabase()
      .from('expenses')
      .select('*')
      .eq('shop_id', this.shopId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(`讀取支出紀錄失敗：${error.message}`);
    return (data as ExpenseRow[]).map(toExpense);
  }

  public async addExpense(expense: Omit<ExpenseItem, 'id'>): Promise<ExpenseItem> {
    const row = {
      id: newId('exp'),
      shop_id: this.shopId,
      title: expense.title,
      amount: expense.amount,
      category: expense.category,
      recorded_by: expense.recordedBy,
      spent_on: expense.date,
      note: expense.note ?? null,
    };

    const { data, error } = await requireSupabase()
      .from('expenses')
      .insert(row)
      .select()
      .single();

    if (error) throw new Error(`新增支出失敗：${error.message}`);
    return toExpense(data as ExpenseRow);
  }

  public async deleteExpense(id: string): Promise<void> {
    const { error } = await requireSupabase().from('expenses').delete().eq('id', id);
    if (error) throw new Error(`刪除支出失敗：${error.message}`);
  }

  // 全部歸零重設（資料庫端 RPC：清空三張表並將單號歸 1）
  public async resetAllData(): Promise<void> {
    const { error } = await requireSupabase().rpc('reset_all_data_v2', {
      p_shop_id: this.shopId,
    });
    if (error) throw new Error(`重設資料失敗：${error.message}`);
  }

  // 財務統計
  public async getFinancialSummary(): Promise<FinancialSummary> {
    const [transactions, expenses] = await Promise.all([
      this.getTransactions(),
      this.getExpenses(),
    ]);
    return computeFinancialSummary(transactions, expenses);
  }

  // 人員與權限（管理員專用）
  public async getStaff(): Promise<UserProfile[]> {
    const { data, error } = await requireSupabase()
      .from('staff')
      .select('*')
      .eq('shop_id', this.shopId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(`讀取人員名單失敗：${error.message}`);
    return (data as StaffRow[]).map(mapStaffRow);
  }

  public async addStaff(input: StaffInput): Promise<UserProfile> {
    const email = input.email.trim().toLowerCase();
    const row = {
      email,
      shop_id: this.shopId,
      name: input.name.trim(),
      role: input.role,
      title: input.title?.trim() || (input.role === 'admin' ? '管理員' : '組長'),
      window_no: input.windowNo?.trim() || null,
      avatar_color:
        input.role === 'admin' ? 'bg-zinc-900 text-white' : 'bg-zinc-800 text-white',
    };

    const { data, error } = await requireSupabase()
      .from('staff')
      .insert(row)
      .select()
      .single();

    if (error) {
      if (error.code === '23505') throw new Error('這個 Google 帳號已在名單中');
      throw new Error(`新增人員失敗：${error.message}`);
    }
    return mapStaffRow(data as StaffRow);
  }

  public async updateStaff(id: string, updates: StaffUpdate): Promise<UserProfile> {
    const patch: Record<string, unknown> = {};
    if (updates.name !== undefined) patch.name = updates.name.trim();
    if (updates.role !== undefined) patch.role = updates.role;
    if (updates.title !== undefined) patch.title = updates.title;
    if (updates.windowNo !== undefined) patch.window_no = updates.windowNo || null;
    if (updates.avatarColor !== undefined) patch.avatar_color = updates.avatarColor;
    if (updates.isActive !== undefined) patch.is_active = updates.isActive;

    const { data, error } = await requireSupabase()
      .from('staff')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.message.includes('最後一位管理員')) {
        throw new Error('不可降級或停用最後一位管理員');
      }
      throw new Error(`更新人員失敗：${error.message}`);
    }
    return mapStaffRow(data as StaffRow);
  }

  public async deleteStaff(id: string): Promise<void> {
    const { error } = await requireSupabase().from('staff').delete().eq('id', id);

    if (error) {
      if (error.message.includes('最後一位管理員')) {
        throw new Error('不可刪除最後一位管理員');
      }
      if (error.code === '23503') {
        throw new Error('此人已有交易紀錄，請改用「停用」');
      }
      throw new Error(`刪除人員失敗：${error.message}`);
    }
  }

  // 匯出 CSV
  public exportCSV(transactions: Transaction[]): string {
    return exportTransactionsCSV(transactions);
  }
}
