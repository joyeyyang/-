/**
 * 101水果碗任你吃啊 園遊會結帳系統 - 資料存取層共用定義
 *
 * 這裡只放「與儲存後端無關」的東西：
 * 1. IStoreService 介面
 * 2. 範本菜單常數
 * 3. 財務統計與 CSV 匯出等純函式
 * 讓 localStorage 版與 Supabase 版共用同一份商業邏輯。
 */

import {
  ProductItem,
  Transaction,
  ExpenseItem,
  FinancialSummary,
  UserProfile,
  UserRole,
} from '../types';

/** 新增人員（以 Google 帳號 email 加入白名單） */
export interface StaffInput {
  email: string;
  name: string;
  role: UserRole;
  title?: string;
  windowNo?: string;
}

export type StaffUpdate = Partial<
  Pick<UserProfile, 'name' | 'role' | 'title' | 'windowNo' | 'avatarColor' | 'isActive'>
>;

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
  /** 永久刪除交易（管理員專用；關聯的自助點單條碼紀錄會一併刪除，不可復原） */
  deleteTransaction(id: string): Promise<void>;

  // 支出與花費操作 (管理員專用)
  getExpenses(): Promise<ExpenseItem[]>;
  addExpense(expense: Omit<ExpenseItem, 'id'>): Promise<ExpenseItem>;
  deleteExpense(id: string): Promise<void>;

  // 財務即時統計
  getFinancialSummary(): Promise<FinancialSummary>;

  // 清空與重設 (供管理員隨時歸零)
  resetAllData(): Promise<void>;

  // 人員與權限 (管理員專用；以 Google 帳號 email 加入白名單)
  getStaff(): Promise<UserProfile[]>;
  addStaff(input: StaffInput): Promise<UserProfile>;
  updateStaff(id: string, updates: StaffUpdate): Promise<UserProfile>;
  deleteStaff(id: string): Promise<void>;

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

/** 由交易與支出紀錄計算全場財務統計（兩種後端共用） */
export function computeFinancialSummary(
  transactions: Transaction[],
  expenses: ExpenseItem[]
): FinancialSummary {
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

/** 匯出全場流水帳 CSV（含 BOM，Excel 開啟中文不亂碼） */
export function exportTransactionsCSV(transactions: Transaction[]): string {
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

