/**
 * 101水果碗 園遊會結帳系統 - 資料庫介面與存取服務 (Repository / Service Adapter)
 * 
 * 依使用者需求：
 * 1. 資料庫街口保留於後端代碼層 (IStoreService)，前端不展示街口頁面。
 * 2. 初始狀態完全清空，不包含任何預設餐點與交易紀錄 (純淨空白資料庫)。
 */

import {
  ProductItem,
  Transaction,
  ExpenseItem,
  FinancialSummary,
  UserProfile,
} from '../types';

export interface IStoreService {
  // 商品品項操作
  getProducts(): Promise<ProductItem[]>;
  saveProduct(product: Omit<ProductItem, 'id'> & { id?: string }): Promise<ProductItem>;
  deleteProduct(id: string): Promise<void>;

  // 交易紀錄操作 (組長唯讀，管理員可審計更正)
  getTransactions(): Promise<Transaction[]>;
  addTransaction(tx: Omit<Transaction, 'id' | 'orderNumber' | 'timestamp'>): Promise<Transaction>;
  updateTransaction(id: string, updates: Partial<Transaction>, actor: UserProfile): Promise<Transaction>;
  voidTransaction(id: string, reason: string, actor: UserProfile): Promise<Transaction>;

  // 支出與花費操作 (管理員專用)
  getExpenses(): Promise<ExpenseItem[]>;
  addExpense(expense: Omit<ExpenseItem, 'id'>): Promise<ExpenseItem>;
  deleteExpense(id: string): Promise<void>;

  // 財務即時統計
  getFinancialSummary(): Promise<FinancialSummary>;

  // 清空與重設 (供管理員隨時歸零)
  resetAllData(): Promise<void>;

  // 載入水果碗範本建議菜單 (可選輔助)
  loadSampleMenu(): Promise<ProductItem[]>;

  // 響應式事件訂閱
  subscribe(callback: () => void): () => void;
}

// 建議水果碗範本菜單 (僅於管理員主動點選一鍵帶入時載入，預設絕不自動載入)
export const SAMPLE_MENU: Omit<ProductItem, 'id'>[] = [
  {
    name: '招牌任選水果碗 (大碗)',
    price: 80,
    category: 'bowl',
    description: '任選5種鮮切時令水果，附贈特製甜醬',
    isAvailable: true,
    popular: true,
  },
  {
    name: '招牌任選水果碗 (中碗)',
    price: 60,
    category: 'bowl',
    description: '任選3種時令水果，超值暢銷款',
    isAvailable: true,
    popular: true,
  },
  {
    name: '霸氣巨無霸水果爽 (含冰淇淋)',
    price: 100,
    category: 'bowl',
    description: '全品項大滿貫 + 冰淇淋球 + 煉乳',
    isAvailable: true,
    popular: true,
  },
  {
    name: '輕巧水果隨手杯',
    price: 45,
    category: 'bowl',
    description: '逛攤好拿好拍隨手杯',
    isAvailable: true,
  },
  {
    name: '加料：香濃飛燕煉乳',
    price: 10,
    category: 'addon',
    description: '濃醇香甜水果絕配',
    isAvailable: true,
  },
  {
    name: '加料：特選優格淋醬',
    price: 15,
    category: 'addon',
    description: '酸甜清爽無負擔',
    isAvailable: true,
  },
  {
    name: '加料：香脆堅果燕麥脆片',
    price: 15,
    category: 'addon',
    description: '酥脆咀嚼口感',
    isAvailable: true,
  },
  {
    name: '沁涼百香果鮮果冰茶',
    price: 35,
    category: 'beverage',
    description: '現挖新鮮百香果粒與冰鎮綠茶',
    isAvailable: true,
    popular: true,
  },
];

class LocalStorageStoreService implements IStoreService {
  private subscribers: Set<() => void> = new Set();
  // 使用 clean_v2 key 確保覆蓋先前測試的預載資料，啟動時完全乾淨空白！
  private storageKeys = {
    products: '101_fruit_bowl_clean_products_v2',
    transactions: '101_fruit_bowl_clean_transactions_v2',
    expenses: '101_fruit_bowl_clean_expenses_v2',
    orderSeq: '101_fruit_bowl_clean_seq_v2',
    initialized: '101_fruit_bowl_initialized_v2',
  };

  constructor() {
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
    const orderNumber = `#101-${currentSeq.toString().padStart(4, '0')}`;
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

    let totalRevenue = 0;
    let completedOrders = 0;
    let voidedOrders = 0;
    let totalBowlsSold = 0;
    const leaderStats: Record<string, { name: string; count: number; revenue: number }> = {};
    const productStats: Record<string, { name: string; count: number; revenue: number }> = {};

    transactions.forEach((tx) => {
      if (tx.status === 'completed') {
        totalRevenue += tx.totalAmount;
        completedOrders += 1;

        if (!leaderStats[tx.leaderId]) {
          leaderStats[tx.leaderId] = { name: tx.leaderName, count: 0, revenue: 0 };
        }
        leaderStats[tx.leaderId].count += 1;
        leaderStats[tx.leaderId].revenue += tx.totalAmount;

        tx.items.forEach((item) => {
          totalBowlsSold += item.quantity;
          if (!productStats[item.productId]) {
            productStats[item.productId] = { name: item.productName, count: 0, revenue: 0 };
          }
          productStats[item.productId].count += item.quantity;
          productStats[item.productId].revenue += item.subtotal;
        });
      } else {
        voidedOrders += 1;
      }
    });

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = totalRevenue - totalExpenses;

    return {
      totalRevenue,
      totalExpenses,
      netProfit,
      totalOrders: completedOrders,
      voidedOrders,
      totalBowlsSold,
      leaderStats,
      productStats,
    };
  }

  // 匯出 CSV
  public exportCSV(transactions: Transaction[]): string {
    const headers = [
      '訂單編號',
      '時間',
      '負責組長',
      '品項明細',
      '訂單總金額',
      '實收現金/付款',
      '找零',
      '付款方式',
      '狀態',
      '備註/作廢原因',
    ];

    const rows = transactions.map((tx) => {
      const itemsStr = tx.items.map((i) => `${i.productName}x${i.quantity}`).join('; ');
      const timeStr = new Date(tx.timestamp).toLocaleString('zh-TW');
      const payMethodStr =
        tx.paymentMethod === 'cash' ? '現金' : tx.paymentMethod === 'voucher' ? '園遊券' : 'LinePay';
      const statusStr = tx.status === 'completed' ? '已完成' : `已作廢(${tx.voidReason || '退款'})`;

      return [
        tx.orderNumber,
        `"${timeStr}"`,
        `"${tx.leaderName}"`,
        `"${itemsStr}"`,
        tx.totalAmount,
        tx.cashReceived,
        tx.changeGiven,
        payMethodStr,
        `"${statusStr}"`,
        `"${tx.note || ''}"`,
      ].join(',');
    });

    return '\uFEFF' + [headers.join(','), ...rows].join('\n');
  }
}

export const storeService = new LocalStorageStoreService();
