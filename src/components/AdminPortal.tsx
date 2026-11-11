import { DEFAULT_CATEGORIES, categoryLabel } from '../lib/categories';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { getShopDisplayName } from '../lib/shop';
import {
  ProductItem,
  Transaction,
  ExpenseItem,
  FinancialSummary,
  UserProfile,
  UserRole,
  ExpenseCategory,
  ProductCategory,
} from '../types';
import { storeService, isSupabaseConfigured } from '../services/storeService';
import {
  listAllCustomerOrders,
  deleteCustomerOrder,
  subscribeCustomerOrders,
  type CustomerOrder,
} from '../services/customerOrderService';
import { DeleteCustomerOrderModal } from './DeleteCustomerOrderModal';
import {
  Plus,
  Edit2,
  Trash2,
  DollarSign,
  TrendingUp,
  Receipt,
  Download,
  Filter,
  Package,
  Layers,
  ArrowDownLeft,
  ArrowUpRight,
  PieChart,
  ShoppingBag,
  Clock,
  Search,
  RotateCcw,
  Sparkle,
  Check,
  Users,
  ShieldCheck,
  UserRound,
  MailPlus,
  Ban,
  CircleCheck,
  Hourglass,
  QrCode,
} from 'lucide-react';

interface AdminPortalProps {
  products: ProductItem[];
  transactions: Transaction[];
  expenses: ExpenseItem[];
  summary: FinancialSummary;
  currentUser: UserProfile;
  onRefresh: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onVoidTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onViewReceipt: (tx: Transaction) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  products,
  transactions,
  expenses,
  summary,
  currentUser,
  onRefresh,
  onEditTransaction,
  onVoidTransaction,
  onDeleteTransaction,
  onViewReceipt,
}) => {
  const [activeTab, setActiveTab] = useState<
    'cashflow' | 'sales_breakdown' | 'products' | 'expenses' | 'settlement' | 'staff' | 'barcodes'
  >('cashflow');

  // Product Form State
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [productForm, setProductForm] = useState<{
    name: string;
    price: number;
    category: ProductCategory;
    description: string;
    isAvailable: boolean;
    popular: boolean;
  }>({
    name: '',
    price: 60,
    category: 'bowl',
    description: '',
    isAvailable: true,
    popular: false,
  });

  // Expense Form State
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseForm, setExpenseForm] = useState<{
    title: string;
    amount: number;
    category: ExpenseCategory;
    note: string;
  }>({
    title: '',
    amount: 100,
    category: 'fruits',
    note: '',
  });

  // Filter state for Ledger & Cashflow
  const [selectedLeaderFilter, setSelectedLeaderFilter] = useState<string>('all');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Toast
  const [feedback, setFeedback] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  // ==================== 人員與權限 ====================
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [staffBusy, setStaffBusy] = useState(false);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [staffForm, setStaffForm] = useState<{
    email: string;
    name: string;
    role: UserRole;
    windowNo: string;
  }>({ email: '', name: '', role: 'leader', windowNo: '' });

  const loadStaff = useCallback(async () => {
    try {
      setStaffList(await storeService.getStaff());
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '讀取人員名單失敗');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'staff') loadStaff();
  }, [activeTab, loadStaff]);

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.email.trim() || !staffForm.name.trim()) return;

    setStaffBusy(true);
    try {
      await storeService.addStaff({
        email: staffForm.email.trim().toLowerCase(),
        name: staffForm.name.trim(),
        role: staffForm.role,
        windowNo: staffForm.windowNo.trim() || undefined,
      });
      setShowStaffModal(false);
      setStaffForm({ email: '', name: '', role: 'leader', windowNo: '' });
      showNotice('已加入人員，對方用該 Google 帳號登入即可使用');
      await loadStaff();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '新增人員失敗');
    } finally {
      setStaffBusy(false);
    }
  };

  const handleChangeRole = async (staff: UserProfile, role: UserRole) => {
    try {
      await storeService.updateStaff(staff.id, { role });
      showNotice(`${staff.name} 已設為${role === 'admin' ? '管理員' : '組長'}`);
      await loadStaff();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '更新角色失敗');
    }
  };

  const handleToggleStaffActive = async (staff: UserProfile) => {
    const nextActive = staff.isActive === false;
    try {
      await storeService.updateStaff(staff.id, { isActive: nextActive });
      showNotice(nextActive ? `${staff.name} 已重新啟用` : `${staff.name} 已停用`);
      await loadStaff();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '更新狀態失敗');
    }
  };

  const handleDeleteStaff = async (staff: UserProfile) => {
    if (!window.confirm(`確定要將「${staff.name}」從人員名單移除嗎？`)) return;
    try {
      await storeService.deleteStaff(staff.id);
      showNotice('已移除人員');
      await loadStaff();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '移除人員失敗');
    }
  };

  // ==================== 自助點單條碼紀錄 ====================
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [ordersBusy, setOrdersBusy] = useState(false);
  const [deletingOrder, setDeletingOrder] = useState<CustomerOrder | null>(null);

  const loadCustomerOrders = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setOrdersBusy(true);
    try {
      setCustomerOrders(await listAllCustomerOrders());
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '讀取條碼紀錄失敗');
    } finally {
      setOrdersBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab !== 'barcodes' || !isSupabaseConfigured) return;
    void loadCustomerOrders();
    const unsubscribe = subscribeCustomerOrders(() => {
      void loadCustomerOrders();
    });
    return () => unsubscribe();
  }, [activeTab, loadCustomerOrders]);

  const handleConfirmDeleteOrder = async (id: string) => {
    await deleteCustomerOrder(id);
    showNotice('已刪除條碼紀錄');
    await loadCustomerOrders();
  };

  // 1. Compute itemized sales detail (總共銷售出了什麼的明細)
  const itemizedSales = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        category: ProductCategory;
        unitPrice: number;
        totalQuantity: number;
        totalRevenue: number;
        leaderCounts: Record<string, number>;
      }
    >();

    // Seed all known products
    products.forEach((p) => {
      map.set(p.id, {
        id: p.id,
        name: p.name,
        category: p.category,
        unitPrice: p.price,
        totalQuantity: 0,
        totalRevenue: 0,
        leaderCounts: {},
      });
    });

    // Aggregate from completed transactions
    transactions.forEach((tx) => {
      if (tx.status === 'completed') {
        tx.items.forEach((item) => {
          let record = map.get(item.productId);
          if (!record) {
            record = {
              id: item.productId,
              name: item.productName,
              category: 'bowl',
              unitPrice: item.price,
              totalQuantity: 0,
              totalRevenue: 0,
              leaderCounts: {},
            };
            map.set(item.productId, record);
          }
          record.totalQuantity += item.quantity;
          record.totalRevenue += item.subtotal;
          record.leaderCounts[tx.leaderName] =
            (record.leaderCounts[tx.leaderName] || 0) + item.quantity;
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  }, [products, transactions]);

  // 2. Compute unified cashflow ledger (有收入也有支出的全場流水對照總表)
  interface CashFlowEntry {
    id: string;
    type: 'income' | 'expense';
    timestamp: number;
    title: string;
    details: string;
    amount: number;
    actor: string;
    paymentOrCategory: string;
    status?: string;
    rawTransaction?: Transaction;
    rawExpense?: ExpenseItem;
  }

  const unifiedCashflow = useMemo(() => {
    const entries: CashFlowEntry[] = [];

    // Income from transactions
    transactions.forEach((tx) => {
      const itemsDesc = tx.items.map((i) => `${i.productName} ×${i.quantity}`).join('、');
      entries.push({
        id: tx.id,
        type: 'income',
        timestamp: tx.timestamp,
        title: `[訂單 ${tx.orderNumber}] 銷售收入`,
        details:
          itemsDesc +
          (tx.note ? ` (備註: ${tx.note})` : '') +
          (tx.status === 'voided' ? ` [已作廢: ${tx.voidReason}]` : ''),
        amount: tx.totalAmount,
        actor: tx.leaderName,
        paymentOrCategory:
          tx.paymentMethod === 'cash'
            ? '現金'
            : tx.paymentMethod === 'voucher'
            ? '園遊券'
            : 'LinePay',
        status: tx.status,
        rawTransaction: tx,
      });
    });

    // Expense entries
    expenses.forEach((exp) => {
      const parsedTime = new Date(exp.date).getTime() || Date.now() - 3600 * 1000;
      entries.push({
        id: exp.id,
        type: 'expense',
        timestamp: parsedTime,
        title: `[進貨支出] ${exp.title}`,
        details: exp.note || '攤位進貨與耗材採購',
        amount: exp.amount,
        actor: exp.recordedBy,
        paymentOrCategory:
          exp.category === 'fruits'
            ? '水果批發'
            : exp.category === 'packaging'
            ? '餐具包裝'
            : exp.category === 'ice_condiments'
            ? '冰塊調料'
            : '攤位雜支',
        status: 'completed',
        rawExpense: exp,
      });
    });

    // Sort descending by timestamp
    entries.sort((a, b) => b.timestamp - a.timestamp);

    // Filter
    return entries.filter((e) => {
      if (selectedTypeFilter !== 'all' && e.type !== selectedTypeFilter) return false;
      if (selectedLeaderFilter !== 'all') {
        if (e.rawTransaction && e.rawTransaction.leaderId !== selectedLeaderFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          e.title.toLowerCase().includes(q) ||
          e.details.toLowerCase().includes(q) ||
          e.actor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, expenses, selectedTypeFilter, selectedLeaderFilter, searchQuery]);

  // Product Handlers
  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      price: 50,
      category: 'bowl',
      description: '',
      isAvailable: true,
      popular: false,
    });
    setShowProductModal(true);
  };

  const handleOpenEditProduct = (prod: ProductItem) => {
    setEditingProduct(prod);
    setProductForm({
      name: prod.name,
      price: prod.price,
      category: prod.category,
      description: prod.description || '',
      isAvailable: prod.isAvailable,
      popular: prod.popular || false,
    });
    setShowProductModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) return;

    try {
      await storeService.saveProduct({
        id: editingProduct ? editingProduct.id : undefined,
        name: productForm.name.trim(),
        price: Number(productForm.price),
        category: productForm.category.startsWith('custom:') ? `custom:${productForm.category.slice(7).trim()}` : productForm.category,
        description: productForm.description.trim() || undefined,
        isAvailable: productForm.isAvailable,
        popular: productForm.popular,
      });
      setShowProductModal(false);
      showNotice(editingProduct ? '已更新品項與售價' : '已成功新增品項');
      onRefresh();
    } catch {
      showNotice('儲存失敗');
    }
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    if (window.confirm(`確定要刪除「${name}」嗎？此動作無法復原。`)) {
      await storeService.deleteProduct(id);
      showNotice(`已刪除「${name}」`);
      onRefresh();
    }
  };

  const handleToggleProductAvailability = async (prod: ProductItem) => {
    await storeService.saveProduct({
      ...prod,
      isAvailable: !prod.isAvailable,
    });
    showNotice(prod.isAvailable ? `已將「${prod.name}」標示為售完` : `已重新開放「${prod.name}」正常供應`);
    onRefresh();
  };

  const handleLoadSampleMenu = async () => {
    if (products.length > 0) {
      if (!window.confirm('目前已有品項，確定要載入水果碗範本建議菜單嗎？')) return;
    }
    await storeService.loadSampleMenu();
    showNotice('已成功載入水果碗範本菜單，可自由增刪修改');
    onRefresh();
  };

  const handleResetAll = async () => {
    if (
      window.confirm('確定要將全部資料歸零重設嗎？這將清空所有商品、交易流水帳與支出紀錄！')
    ) {
      await storeService.resetAllData();
      showNotice('已清空所有紀錄，回復乾淨空白狀態');
      onRefresh();
    }
  };

  // Expense Handlers
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.title.trim()) return;

    try {
      await storeService.addExpense({
        title: expenseForm.title.trim(),
        amount: Number(expenseForm.amount),
        category: expenseForm.category,
        recordedBy: currentUser.name,
        date: new Date().toISOString().split('T')[0],
        note: expenseForm.note.trim() || undefined,
      });
      setShowExpenseModal(false);
      setExpenseForm({ title: '', amount: 100, category: 'fruits', note: '' });
      showNotice('已記錄一筆攤位支出');
      onRefresh();
    } catch {
      showNotice('記錄支出失敗');
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (window.confirm('確定要移除這筆支出記錄嗎？')) {
      await storeService.deleteExpense(id);
      showNotice('已刪除支出項目');
      onRefresh();
    }
  };

  // CSV Export
  const handleExportCSV = () => {
    const csvContent = storeService.exportCSV(transactions);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `${getShopDisplayName()}園遊會收支流水帳_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice('全場流水帳 CSV 已成功下載');
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-16">
      {/* Toast Notice */}
      {feedback && (
        <div className="fixed top-16 left-4 right-4 z-50 bg-zinc-900 text-stone-100 text-xs font-medium px-4 py-3 rounded-2xl shadow-xl flex items-center justify-center gap-2 animate-fade-in border border-stone-700">
          <Check className="w-4 h-4 text-stone-300" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Admin Monitoring Mobile Header Card (Monochrome Minimalist) */}
      <div className="bg-zinc-900 text-stone-100 rounded-3xl p-5 sm:p-6 shadow-sm border border-zinc-800 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-stone-400 text-[11px] font-semibold uppercase tracking-wider mb-0.5">
              <span className="w-2 h-2 rounded-full bg-stone-400"></span>
              管理員監看中心 · 數據總管
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              攤位經營全貌
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={handleResetAll}
              title="歸零所有資料"
              className="px-3 py-1.5 text-xs font-medium text-stone-400 hover:text-white hover:bg-zinc-800 rounded-xl border border-zinc-700 transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>清空重設</span>
            </button>
            <button
              onClick={handleExportCSV}
              className="px-3.5 py-1.5 bg-white hover:bg-stone-100 text-zinc-900 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-zinc-900" />
              <span>匯出 CSV</span>
            </button>
          </div>
        </div>

        {/* Real-time KPI 3-Column / Mobile Grid */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800">
          <div className="bg-zinc-800/80 rounded-2xl p-2.5 text-center sm:text-left border border-zinc-700/60">
            <span className="text-[10px] text-stone-400 block font-medium flex items-center justify-center sm:justify-start gap-0.5">
              <ArrowDownLeft className="w-3 h-3 text-stone-300" />
              總收入
            </span>
            <span className="text-sm sm:text-lg font-bold font-mono text-white tabular-nums">
              NT${summary.totalRevenue}
            </span>
          </div>

          <div className="bg-zinc-800/80 rounded-2xl p-2.5 text-center sm:text-left border border-zinc-700/60">
            <span className="text-[10px] text-stone-400 block font-medium flex items-center justify-center sm:justify-start gap-0.5">
              <ArrowUpRight className="w-3 h-3 text-stone-300" />
              總支出
            </span>
            <span className="text-sm sm:text-lg font-bold font-mono text-stone-300 tabular-nums">
              NT${summary.totalExpenses}
            </span>
          </div>

          <div className="bg-zinc-800/80 rounded-2xl p-2.5 text-center sm:text-left border border-zinc-700/60">
            <span className="text-[10px] text-stone-400 block font-medium">目前淨利</span>
            <span className="text-sm sm:text-lg font-bold font-mono text-white tabular-nums">
              NT${summary.netProfit}
            </span>
          </div>
        </div>
      </div>

      {/* Touch-Friendly Sub-Navigation Tabs (Monochrome Minimalist) */}
      <div className="flex items-center gap-1.5 p-1 bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-x-auto scrollbar-none">
        {[
          { id: 'cashflow', label: '收支流水帳', icon: Layers },
          { id: 'sales_breakdown', label: '品項銷售明細', icon: ShoppingBag },
          { id: 'products', label: '商品與價錢', icon: Package },
          { id: 'expenses', label: '進貨支出', icon: DollarSign },
          { id: 'settlement', label: '損益看板', icon: PieChart },
          { id: 'staff', label: '人員與權限', icon: Users },
          { id: 'barcodes', label: '條碼紀錄', icon: QrCode },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 min-h-[38px] ${
                activeTab === tab.id
                  ? 'bg-zinc-900 text-white font-bold shadow-2xs'
                  : 'text-stone-600 hover:text-zinc-900 hover:bg-stone-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== VIEW 1: UNIFIED CASHFLOW LEDGER ==================== */}
      {activeTab === 'cashflow' && (
        <div className="space-y-3">
          {/* Quick Filters */}
          <div className="bg-white p-3 rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center p-0.5 bg-stone-100 rounded-xl">
              <button
                onClick={() => setSelectedTypeFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold min-h-[32px] ${
                  selectedTypeFilter === 'all' ? 'bg-white text-zinc-900 shadow-2xs font-bold' : 'text-stone-600'
                }`}
              >
                全部
              </button>
              <button
                onClick={() => setSelectedTypeFilter('income')}
                className={`px-2.5 py-1 rounded-lg font-semibold min-h-[32px] ${
                  selectedTypeFilter === 'income' ? 'bg-zinc-900 text-white shadow-2xs font-bold' : 'text-stone-600'
                }`}
              >
                收入
              </button>
              <button
                onClick={() => setSelectedTypeFilter('expense')}
                className={`px-2.5 py-1 rounded-lg font-semibold min-h-[32px] ${
                  selectedTypeFilter === 'expense' ? 'bg-zinc-900 text-white shadow-2xs font-bold' : 'text-stone-600'
                }`}
              >
                支出
              </button>
            </div>

            <div className="relative flex-1 min-w-[140px]">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="搜尋單號/項目..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-none"
              />
            </div>
          </div>

          {/* Cashflow List */}
          <div className="bg-white rounded-3xl p-3 sm:p-5 border border-stone-200 shadow-2xs space-y-2">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100 text-xs">
              <span className="font-bold text-zinc-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-stone-500" />
                全場收支流水帳對照（有收入也有支出）
              </span>
              <span className="text-stone-400 font-mono text-[11px] font-semibold">
                共 {unifiedCashflow.length} 筆
              </span>
            </div>

            {unifiedCashflow.length === 0 ? (
              <div className="text-center py-12 text-stone-400 space-y-1">
                <p className="text-xs">目前尚無收支流水紀錄</p>
                <p className="text-[11px]">組長出單或管理員登錄支出後，即時更新呈現在此。</p>
              </div>
            ) : (
              <div className="space-y-2">
                {unifiedCashflow.map((entry) => {
                  const isIncome = entry.type === 'income';
                  const isVoided = entry.status === 'voided';

                  return (
                    <div
                      key={entry.id}
                      className={`p-3 rounded-2xl border transition-all ${
                        isVoided
                          ? 'bg-stone-50 border-stone-200 opacity-60'
                          : 'bg-stone-50/60 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                isIncome
                                  ? 'bg-zinc-900 text-white'
                                  : 'bg-stone-200 text-stone-700'
                              }`}
                            >
                              {isIncome ? '收入' : '支出'}
                            </span>
                            <span className="font-mono text-[10px] text-stone-400">
                              {new Date(entry.timestamp).toLocaleTimeString('zh-TW', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <span className="text-[10px] text-stone-500 bg-white border border-stone-200 px-1.5 py-0.5 rounded">
                              {entry.paymentOrCategory}
                            </span>
                          </div>

                          <p className="text-xs font-bold text-zinc-900 mt-1 leading-snug">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">{entry.details}</p>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono font-bold text-sm sm:text-base block tabular-nums text-zinc-900 ${
                              isVoided ? 'line-through text-stone-400' : ''
                            }`}
                          >
                            {isIncome ? `+NT$${entry.amount}` : `-NT$${entry.amount}`}
                          </span>
                          <span className="text-[10px] text-stone-400 font-medium">
                            {entry.actor}
                          </span>
                        </div>
                      </div>

                      {/* Admin Controls */}
                      <div className="mt-2 pt-2 border-t border-stone-200 flex items-center justify-end gap-1.5">
                        {isIncome && entry.rawTransaction ? (
                          <>
                            <button
                              onClick={() => onViewReceipt(entry.rawTransaction!)}
                              className="px-2 py-1 text-[11px] font-medium text-stone-600 bg-white border border-stone-200 rounded-lg hover:bg-stone-50"
                            >
                              收據
                            </button>
                            {!isVoided && (
                              <>
                                <button
                                  onClick={() => onEditTransaction(entry.rawTransaction!)}
                                  className="px-2 py-1 text-[11px] font-semibold text-zinc-900 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
                                >
                                  修改
                                </button>
                                <button
                                  onClick={() => onVoidTransaction(entry.rawTransaction!)}
                                  className="px-2 py-1 text-[11px] font-semibold text-stone-600 bg-stone-100 border border-stone-200 rounded-lg hover:bg-stone-200"
                                >
                                  作廢
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => onDeleteTransaction(entry.rawTransaction!)}
                              className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                            >
                              刪除
                            </button>
                          </>
                        ) : !isIncome && entry.rawExpense ? (
                          <button
                            onClick={() => handleDeleteExpense(entry.rawExpense!.id)}
                            className="px-2 py-1 text-[11px] font-semibold text-stone-600 bg-white border border-stone-200 rounded-lg hover:bg-stone-50"
                          >
                            刪除此支出
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== VIEW 2: TOTAL ITEMS SOLD BREAKDOWN ==================== */}
      {activeTab === 'sales_breakdown' && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-stone-200 shadow-2xs space-y-4">
          <div className="border-b border-stone-100 pb-3">
            <h2 className="text-sm sm:text-base font-bold text-zinc-900 flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-stone-700" />
              目前總共銷售出什麼的品項明細清單
            </h2>
            <p className="text-[11px] text-stone-500 mt-0.5">
              彙整全場各品項之「總售出份數」、「累計金額」與「熱銷比重」。
            </p>
          </div>

          {itemizedSales.length === 0 ? (
            <div className="text-center py-12 text-stone-400 space-y-1">
              <p className="text-xs">尚未有商品品項或尚未產生銷售</p>
              <p className="text-[11px]">請先在【商品與價錢】新增品項，組長出單後即時呈現。</p>
            </div>
          ) : (
            <div className="space-y-2">
              {itemizedSales.map((item, index) => {
                const percent =
                  summary.totalRevenue > 0
                    ? Math.round((item.totalRevenue / summary.totalRevenue) * 100)
                    : 0;

                return (
                  <div
                    key={item.id}
                    className="p-3 bg-stone-50/70 rounded-2xl border border-stone-200 flex flex-col gap-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-zinc-900 text-white font-bold font-mono text-[10px] flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <div>
                          <p className="font-bold text-xs sm:text-sm text-zinc-900">
                            {item.name}
                          </p>
                          <span className="text-[10px] text-stone-500 font-mono">
                            單價 NT${item.unitPrice}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-sm text-zinc-900 block tabular-nums">
                          {item.totalQuantity} 份
                        </span>
                        <span className="font-mono font-medium text-xs text-stone-600 block tabular-nums">
                          NT${item.totalRevenue}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-stone-200">
                      <div className="flex-1 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-zinc-900 rounded-full"
                          style={{ width: `${percent}%` }}
                        ></div>
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-stone-600">
                        {percent}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW 3: PRODUCT & PRICING MANAGEMENT ==================== */}
      {activeTab === 'products' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-stone-200">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">商品菜單與售價維護</h2>
              <p className="text-[11px] text-stone-500">
                可新增、修改價格、或切換售完狀態；組長結帳端即時同步。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleLoadSampleMenu}
                className="flex items-center gap-1 px-3 py-2 bg-white hover:bg-stone-50 text-zinc-800 border border-stone-300 rounded-xl text-xs font-semibold transition-colors min-h-[38px]"
              >
                <Sparkle className="w-3.5 h-3.5 text-stone-600" />
                <span>載入範本菜單</span>
              </button>
              <button
                onClick={handleOpenAddProduct}
                className="flex items-center gap-1 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs min-h-[38px]"
              >
                <Plus className="w-4 h-4" />
                <span>新增品項</span>
              </button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-stone-200 text-center space-y-3">
              <p className="text-xs text-stone-500">目前尚無任何商品品項</p>
              <p className="text-[11px] text-stone-400">
                點擊上方【新增品項】自行建立，或點擊【載入範本菜單】一鍵導入參考品項。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {products.map((p) => (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl p-3.5 border transition-all flex flex-col justify-between ${
                    p.isAvailable ? 'border-stone-200 shadow-2xs' : 'border-stone-200 bg-stone-50 opacity-60'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <span className="text-[10px] text-stone-500 font-semibold block">
                          {categoryLabel(p.category)}
                        </span>
                        <h3 className="font-bold text-zinc-900 text-sm">{p.name}</h3>
                      </div>
                      <span className="text-base font-bold font-mono text-zinc-900 tabular-nums">
                        NT${p.price}
                      </span>
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-stone-500 mt-1 line-clamp-1">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-2.5 mt-2.5 border-t border-stone-100 flex items-center justify-between">
                    <button
                      onClick={() => handleToggleProductAvailability(p)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-lg ${
                        p.isAvailable
                          ? 'bg-stone-100 text-zinc-900 border border-stone-200'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {p.isAvailable ? '供應中' : '已售完'}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditProduct(p)}
                        className="p-1.5 text-stone-600 hover:text-zinc-900 rounded-lg hover:bg-stone-100"
                        title="修改"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteProduct(p.id, p.name)}
                        className="p-1.5 text-stone-400 hover:text-zinc-900 rounded-lg hover:bg-stone-100"
                        title="刪除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW 4: EXPENSES & COSTS ==================== */}
      {activeTab === 'expenses' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-stone-200">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">攤位進貨支出成本登錄</h2>
              <p className="text-[11px] text-stone-500">
                記錄水果批發、透明紙碗、冰塊、煉乳優格等各項採購成本。
              </p>
            </div>
            <button
              onClick={() => setShowExpenseModal(true)}
              className="flex items-center gap-1 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs min-h-[38px] self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>登錄支出</span>
            </button>
          </div>

          <div className="bg-white rounded-3xl p-4 border border-stone-200 shadow-2xs space-y-2">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100 text-xs">
              <span className="font-bold text-zinc-900">支出明細列表</span>
              <span className="text-stone-500">
                累計總支出：
                <strong className="font-mono text-zinc-900 font-bold ml-1 tabular-nums">
                  NT${summary.totalExpenses}
                </strong>
              </span>
            </div>

            {expenses.length === 0 ? (
              <div className="text-center py-10 text-stone-400 space-y-1">
                <p className="text-xs">目前尚無任何支出記錄</p>
                <p className="text-[11px]">點擊上方【登錄支出】記錄西瓜芒果批發或餐具耗材。</p>
              </div>
            ) : (
              <div className="space-y-2">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-3 bg-stone-50/70 rounded-2xl border border-stone-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-xs text-zinc-900">{exp.title}</p>
                      <p className="text-[10px] text-stone-500 mt-0.5">
                        {exp.date} · 經手: {exp.recordedBy}
                        {exp.note ? ` · ${exp.note}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-sm text-zinc-900 tabular-nums">
                        NT${exp.amount}
                      </span>
                      <button
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="p-1 text-stone-400 hover:text-zinc-900 rounded-lg hover:bg-stone-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== VIEW 6: STAFF & PERMISSIONS ==================== */}
      {activeTab === 'staff' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-stone-200">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">人員與權限</h2>
              <p className="text-[11px] text-stone-500">
                輸入對方的 <strong>Google 帳號</strong>即可加入；對方首次登入後自動生效。
              </p>
            </div>
            <button
              onClick={() => setShowStaffModal(true)}
              className="flex items-center gap-1 px-3.5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs min-h-[38px] self-start sm:self-auto"
            >
              <MailPlus className="w-4 h-4" />
              <span>新增人員</span>
            </button>
          </div>

          {staffList.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-stone-200 text-center space-y-2">
              <p className="text-xs text-stone-500">尚未建立任何人員</p>
              <p className="text-[11px] text-stone-400">
                點擊【新增人員】輸入組長或管理員的 Google 帳號。
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {staffList.map((staff) => {
                const isBound = Boolean(staff.authUserId);
                const isActive = staff.isActive !== false;
                return (
                  <div
                    key={staff.id}
                    className={`bg-white rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 ${
                      isActive ? 'border-stone-200' : 'border-stone-200 bg-stone-50/60'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isActive ? staff.avatarColor : 'bg-stone-300 text-white'
                      }`}
                    >
                      {staff.role === 'admin' ? (
                        <ShieldCheck className="w-4 h-4" />
                      ) : (
                        <UserRound className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-xs font-bold text-zinc-900">{staff.name}</p>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                            staff.role === 'admin'
                              ? 'bg-zinc-900 text-white'
                              : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {staff.role === 'admin' ? '管理員' : '組長'}
                        </span>
                        {!isActive ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold bg-stone-200 text-stone-600 flex items-center gap-1">
                            <Ban className="w-3 h-3" />
                            已停用
                          </span>
                        ) : isBound ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold bg-emerald-50 text-emerald-700 flex items-center gap-1">
                            <CircleCheck className="w-3 h-3" />
                            已綁定
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md font-semibold bg-amber-50 text-amber-700 flex items-center gap-1">
                            <Hourglass className="w-3 h-3" />
                            待首次登入
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 font-mono break-all mt-0.5">
                        {staff.email}
                      </p>
                      {staff.windowNo && (
                        <p className="text-[10px] text-stone-400 mt-0.5">{staff.windowNo}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <div className="flex items-center p-0.5 bg-stone-100 rounded-xl">
                        <button
                          onClick={() => handleChangeRole(staff, 'leader')}
                          disabled={staff.role === 'leader'}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold min-h-[30px] ${
                            staff.role === 'leader'
                              ? 'bg-white text-zinc-900 shadow-2xs font-bold'
                              : 'text-stone-600'
                          }`}
                        >
                          組長
                        </button>
                        <button
                          onClick={() => handleChangeRole(staff, 'admin')}
                          disabled={staff.role === 'admin'}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold min-h-[30px] ${
                            staff.role === 'admin'
                              ? 'bg-white text-zinc-900 shadow-2xs font-bold'
                              : 'text-stone-600'
                          }`}
                        >
                          管理員
                        </button>
                      </div>

                      <button
                        onClick={() => handleToggleStaffActive(staff)}
                        className="px-2.5 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-lg text-[11px] font-semibold min-h-[30px]"
                      >
                        {isActive ? '停用' : '啟用'}
                      </button>
                      <button
                        onClick={() => handleDeleteStaff(staff)}
                        className="px-2.5 py-1.5 border border-stone-200 hover:bg-stone-50 text-stone-500 rounded-lg min-h-[30px] flex items-center"
                        aria-label={`移除 ${staff.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-stone-400 px-1">
            提示：帳號狀態為「待首次登入」代表對方還沒用該 Google 帳號登入過，登入後會自動綁定並生效。
          </p>
        </div>
      )}

      {/* ==================== VIEW 7: SELF-ORDER BARCODE RECORDS ==================== */}
      {activeTab === 'barcodes' && (
        <div className="bg-white rounded-3xl p-3 sm:p-5 border border-stone-200 shadow-2xs space-y-2">
          <div className="flex justify-between items-center pb-2 border-b border-stone-100 text-xs">
            <span className="font-bold text-zinc-900 flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-stone-500" />
              自助點單條碼紀錄（QR Code / 點單代碼）
            </span>
            <span className="text-stone-400 font-mono text-[11px] font-semibold">
              共 {customerOrders.length} 筆
            </span>
          </div>

          {!isSupabaseConfigured ? (
            <div className="text-center py-12 text-stone-400 space-y-1">
              <p className="text-xs">本機示範模式沒有自助點單條碼紀錄</p>
              <p className="text-[11px]">條碼紀錄存放在雲端資料庫，正式站登入後即可管理。</p>
            </div>
          ) : ordersBusy && customerOrders.length === 0 ? (
            <div className="text-center py-12 text-stone-400 text-xs">讀取中…</div>
          ) : customerOrders.length === 0 ? (
            <div className="text-center py-12 text-stone-400 space-y-1">
              <p className="text-xs">目前尚無自助點單條碼紀錄</p>
              <p className="text-[11px]">消費者於自助點餐頁產生條碼後，會即時出現在這裡。</p>
            </div>
          ) : (
            <div className="space-y-2">
              {customerOrders.map((order) => (
                <div
                  key={order.id}
                  className="p-3 rounded-2xl border bg-stone-50/60 border-stone-200"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-sm tracking-widest text-zinc-900">
                          {order.code}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            order.status === 'pending'
                              ? 'bg-zinc-900 text-white'
                              : order.status === 'done'
                                ? 'bg-stone-200 text-stone-700'
                                : 'bg-stone-100 text-stone-400'
                          }`}
                        >
                          {order.status === 'pending'
                            ? '待處理'
                            : order.status === 'done'
                              ? '已完成'
                              : '已取消'}
                        </span>
                        <span className="font-mono text-[10px] text-stone-400">
                          {new Date(order.createdAt).toLocaleString('zh-TW')}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1">
                        {order.items.map((i) => `${i.productName}×${i.quantity}`).join('、')}
                        {order.note ? `（備註: ${order.note}）` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1.5">
                      <span className="font-mono font-bold text-sm block tabular-nums text-zinc-900">
                        NT${order.totalAmount}
                      </span>
                      <button
                        onClick={() => setDeletingOrder(order)}
                        className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                      >
                        刪除
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== VIEW 5: SETTLEMENT & PROFIT / LOSS ==================== */}
      {activeTab === 'settlement' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-stone-200 shadow-2xs space-y-4">
            <div className="border-b border-stone-100 pb-2">
              <h3 className="font-bold text-zinc-900 text-sm flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-stone-700" />
                園遊會損益結算與窗口排行
              </h3>
            </div>

            <div className="space-y-3">
              {Object.entries(summary.leaderStats).length === 0 ? (
                <p className="text-xs text-stone-400 py-6 text-center">尚無組長出單業績</p>
              ) : (
                Object.entries(summary.leaderStats).map(([leaderId, stat]) => {
                  const percent =
                    summary.totalRevenue > 0
                      ? Math.round((stat.revenue / summary.totalRevenue) * 100)
                      : 0;
                  return (
                    <div key={leaderId} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-zinc-800">
                        <span>{stat.name}</span>
                        <span className="font-mono tabular-nums font-bold">
                          NT${stat.revenue} ({stat.count} 筆 · {percent}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-zinc-900 rounded-full transition-all duration-500"
                          style={{ width: `${percent}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {showProductModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <h3 className="font-bold text-zinc-900 text-base">
              {editingProduct ? '修改品項與售價' : '新增水果碗品項'}
            </h3>

            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">商品名稱</label>
                <input
                  type="text"
                  required
                  placeholder="如：嚴選當季綜合水果碗"
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-zinc-800 mb-1">售價 (NT$)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={productForm.price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl font-bold font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-800 mb-1">分類</label>
                  <select
                    value={DEFAULT_CATEGORIES[productForm.category] ? productForm.category : '__custom__'}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        category: e.target.value === '__custom__' ? 'custom:' : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl"
                  >
                    <option value="bowl">經典水果碗</option>
                    <option value="addon">特選加料</option>
                    <option value="beverage">冷飲良品</option>
                    <option value="other">其他</option>
                    {Array.from(new Set(products.map(p => p.category))).filter(c => !DEFAULT_CATEGORIES[c]).map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
                    <option value="__custom__">自訂分類</option>
                  </select>
                  {!DEFAULT_CATEGORIES[productForm.category] && (
                    <input aria-label="自訂分類名稱" required maxLength={40} placeholder="例如：主餐、甜點"
                      value={productForm.category.replace(/^custom:/, '')}
                      onChange={e => setProductForm({ ...productForm, category: `custom:${e.target.value}` })}
                      className="mt-2 w-full px-3 py-2 border border-stone-200 rounded-xl" />
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-800 mb-1">說明/配料</label>
                <input
                  type="text"
                  placeholder="如：西瓜、愛文芒果、奇異果"
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm({ ...productForm, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl text-stone-600 font-semibold hover:bg-stone-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-bold shadow-2xs"
                >
                  儲存品項
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <h3 className="font-bold text-zinc-900 text-base">登錄進貨支出成本</h3>

            <form onSubmit={handleSaveExpense} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-800 mb-1">支出品名</label>
                <input
                  type="text"
                  required
                  placeholder="如：市場批發西瓜2箱"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-zinc-800 mb-1">金額 (NT$)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={expenseForm.amount}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, amount: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl font-bold font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-800 mb-1">類別</label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) =>
                      setExpenseForm({
                        ...expenseForm,
                        category: e.target.value as ExpenseCategory,
                      })
                    }
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl"
                  >
                    <option value="fruits">水果批發</option>
                    <option value="packaging">紙碗餐具</option>
                    <option value="ice_condiments">冰塊煉乳</option>
                    <option value="deco_misc">攤位雜支</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl text-stone-600 font-semibold hover:bg-stone-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-bold shadow-2xs"
                >
                  確認登錄
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== ADD STAFF MODAL (以 Google 帳號加入) ==================== */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div>
                <h3 className="font-bold text-zinc-900 text-base">新增人員</h3>
                <p className="text-[11px] text-stone-500">
                  輸入對方登入時使用的 Google 帳號即可
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="text-stone-400 hover:text-zinc-900 p-1 rounded-lg transition-colors"
                aria-label="關閉"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="pt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Google 帳號 (Email)
                </label>
                <input
                  type="email"
                  required
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  placeholder="leader.ming@gmail.com"
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  顯示名稱
                </label>
                <input
                  type="text"
                  required
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  placeholder="小明組長"
                  className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">角色</label>
                  <select
                    value={staffForm.role}
                    onChange={(e) =>
                      setStaffForm({ ...staffForm, role: e.target.value as UserRole })
                    }
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-zinc-500"
                  >
                    <option value="leader">組長</option>
                    <option value="admin">管理員</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    窗口（選填）
                  </label>
                  <input
                    type="text"
                    value={staffForm.windowNo}
                    onChange={(e) => setStaffForm({ ...staffForm, windowNo: e.target.value })}
                    placeholder="1號結帳窗口"
                    className="w-full px-3 py-2 border border-stone-200 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <p className="text-[11px] text-stone-500 leading-relaxed bg-stone-50 border border-stone-200 rounded-xl p-2.5">
                加入後對方會顯示「待首次登入」；他用自己的 Google 帳號登入一次後就會自動綁定並取得權限。
              </p>

              <div className="flex gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl text-stone-600 text-xs font-semibold hover:bg-stone-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={staffBusy}
                  className="flex-1 py-2.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-2xs"
                >
                  {staffBusy ? '加入中…' : '確認加入'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Customer Order (Barcode Record) Modal */}
      <DeleteCustomerOrderModal
        order={deletingOrder}
        onClose={() => setDeletingOrder(null)}
        onConfirmDelete={handleConfirmDeleteOrder}
      />
    </div>
  );
};

