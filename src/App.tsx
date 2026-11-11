import { useState, useEffect, useCallback } from 'react';
import {
  ProductItem,
  Transaction,
  ExpenseItem,
  FinancialSummary,
  UserProfile,
} from './types';
import { storeService, isSupabaseConfigured } from './services/storeService';
import { getShopDisplayName, type ShopInfo } from './lib/shop';
import { SYSTEM_USERS } from './data/users';
import { useAuth } from './hooks/useAuth';
import { Header } from './components/Header';
import { LeaderPOS } from './components/LeaderPOS';
import { AdminPortal } from './components/AdminPortal';
import { ReceiptModal } from './components/ReceiptModal';
import { EditTransactionModal } from './components/EditTransactionModal';
import { VoidTransactionModal } from './components/VoidTransactionModal';
import { DeleteTransactionModal } from './components/DeleteTransactionModal';
import { LoginScreen } from './components/LoginScreen';
import { ShieldCheck, ArrowRight, Lock, Loader2 } from 'lucide-react';

/**
 * 入口分流：
 * - 有設定 Supabase → 必須登入（Google）且帳號需在「這家店」的 staff 白名單內
 * - 未設定 Supabase → 本機示範模式（單機 localStorage，可切換身份）
 */
export default function App({ shop }: { shop: ShopInfo }) {
  if (!isSupabaseConfigured) {
    return <LocalDemoApp />;
  }
  return <AuthenticatedApp shop={shop} />;
}

function AuthenticatedApp({ shop }: { shop: ShopInfo }) {
  const auth = useAuth(shop.id);

  if (auth.status === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-stone-50 text-stone-500">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-xs">正在載入…</p>
      </div>
    );
  }

  if (auth.status !== 'ready' || !auth.profile) {
    return (
      <LoginScreen
        status={auth.status}
        pendingEmail={auth.pendingEmail}
        error={auth.error}
        onRefresh={auth.refresh}
        onSignOut={auth.signOut}
      />
    );
  }

  return <BoothApp currentUser={auth.profile} onSignOut={auth.signOut} />;
}

function LocalDemoApp() {
  const [currentUser, setCurrentUser] = useState<UserProfile>(SYSTEM_USERS[1]);

  return (
    <BoothApp currentUser={currentUser} users={SYSTEM_USERS} onSwitchUser={setCurrentUser} />
  );
}

interface BoothAppProps {
  currentUser: UserProfile;
  onSignOut?: () => void;
  users?: UserProfile[];
  onSwitchUser?: (user: UserProfile) => void;
}

function BoothApp({ currentUser, onSignOut, users, onSwitchUser }: BoothAppProps) {
  const [currentView, setCurrentView] = useState<'pos' | 'admin'>('pos');

  // Core Data States
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [summary, setSummary] = useState<FinancialSummary>({
    totalRevenue: 0,
    totalExpenses: 0,
    netProfit: 0,
    totalOrders: 0,
    voidedOrders: 0,
    totalBowlsSold: 0,
    leaderStats: {},
    productStats: {},
  });

  // Modal States
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [voidingTx, setVoidingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  const isAdmin = currentUser.role === 'admin';

  // Reload data from storeService
  const reloadData = useCallback(async () => {
    try {
      const [prods, txs, exps, summ] = await Promise.all([
        storeService.getProducts(),
        storeService.getTransactions(),
        storeService.getExpenses(),
        storeService.getFinancialSummary(),
      ]);
      setProducts(prods);
      setTransactions(txs);
      setExpenses(exps);
      setSummary(summ);
    } catch (err) {
      console.error('Failed to reload store data:', err);
    }
  }, []);

  useEffect(() => {
    reloadData();
    const unsubscribe = storeService.subscribe(() => {
      reloadData();
    });
    return () => unsubscribe();
  }, [reloadData]);

  // 組長不進管理頁
  useEffect(() => {
    if (!isAdmin && currentView === 'admin') {
      setCurrentView('pos');
    }
  }, [isAdmin, currentView]);

  // Transaction Actions
  const handleAddTransaction = async (
    txData: Omit<Transaction, 'id' | 'orderNumber' | 'timestamp'>
  ) => {
    const created = await storeService.addTransaction(txData);
    await reloadData();
    return created;
  };

  const handleSaveTransactionUpdates = async (id: string, updates: Partial<Transaction>) => {
    await storeService.updateTransaction(id, updates, currentUser);
    await reloadData();
  };

  const handleConfirmVoid = async (id: string, reason: string) => {
    await storeService.voidTransaction(id, reason, currentUser);
    await reloadData();
  };

  const handleConfirmDelete = async (id: string) => {
    await storeService.deleteTransaction(id);
    await reloadData();
  };

  const isLeaderViewingAdmin = !isAdmin && currentView === 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 font-sans selection:bg-stone-200">
      {/* 2-View Top Bar: [組長結帳] [管理員監看] + Account menu */}
      <Header
        currentView={currentView}
        onViewChange={(view) => setCurrentView(view)}
        currentUser={currentUser}
        onSwitchUser={onSwitchUser}
        users={users}
        onSignOut={onSignOut}
        canAccessAdmin={isAdmin}
        summary={summary}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
        {isLeaderViewingAdmin ? (
          /* ================= PERMISSION GATE FOR SQUAD LEADER ACCESSING ADMIN ================= */
          <div className="bg-white rounded-3xl p-8 border border-stone-200 text-center max-w-md mx-auto my-12 shadow-2xs space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-700 flex items-center justify-center mx-auto border border-stone-200">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-zinc-900">管理員專用監看頁面</h2>
            <p className="text-xs text-stone-500 leading-relaxed">
              您目前登入的帳號為【<strong>{currentUser.name}</strong>】（組長身份）。
              依園遊會職責分工：組長專注於收銀點單；全場收支流水帳、品項銷售明細與商品維護等數據統一由<strong>管理員監看頁面</strong>掌控。
            </p>

            <div className="pt-2 space-y-2">
              {users && onSwitchUser ? (
                <button
                  onClick={() => {
                    const adminUser = users.find((u) => u.role === 'admin');
                    if (adminUser) onSwitchUser(adminUser);
                  }}
                  className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 text-stone-300" />
                  <span>切換為「總召管理員」進入監看</span>
                </button>
              ) : (
                <p className="text-[11px] text-stone-500 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2.5">
                  如需後台權限，請聯絡總召管理員在「人員與權限」調整您的角色。
                </p>
              )}
              <button
                onClick={() => setCurrentView('pos')}
                className="w-full py-2.5 px-4 border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5"
              >
                <span>返回「組長結帳」檯</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : currentView === 'pos' ? (
          /* ================= VIEW 1: SQUAD LEADER FAST POS & READ-ONLY TRANSACTIONS ================= */
          <LeaderPOS
            products={products}
            currentUser={currentUser}
            transactions={transactions}
            onAddTransaction={handleAddTransaction}
            onViewReceipt={(tx) => setReceiptTx(tx)}
            onGoToAdminProducts={
              isAdmin
                ? () => setCurrentView('admin')
                : onSwitchUser
                  ? () => {
                      const adminUser = users?.find((u) => u.role === 'admin');
                      if (adminUser) onSwitchUser(adminUser);
                      setCurrentView('admin');
                    }
                  : undefined
            }
          />
        ) : (
          /* ================= VIEW 2: ADMIN COMPREHENSIVE MONITOR & CONTROL ================= */
          <AdminPortal
            products={products}
            transactions={transactions}
            expenses={expenses}
            summary={summary}
            currentUser={currentUser}
            onRefresh={reloadData}
            onEditTransaction={(tx) => setEditingTx(tx)}
            onVoidTransaction={(tx) => setVoidingTx(tx)}
            onDeleteTransaction={(tx) => setDeletingTx(tx)}
            onViewReceipt={(tx) => setReceiptTx(tx)}
          />
        )}
      </main>

      {/* Clean Literary Footer */}
      <footer className="bg-white border-t border-stone-200 py-5 text-center text-xs text-stone-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="font-medium text-stone-700">
            {getShopDisplayName()} · 即時收銀與管理員監看系統
          </p>
          <p className="text-[11px] text-stone-400">
            組長快速收銀 (唯讀紀錄) · 管理員全場收支流水帳 (有收入也有支出) · 損益即時對帳
          </p>
        </div>
      </footer>

      {/* Receipt Modal */}
      <ReceiptModal transaction={receiptTx} onClose={() => setReceiptTx(null)} />

      {/* Edit Transaction Modal (Admin Override) */}
      <EditTransactionModal
        transaction={editingTx}
        currentUser={currentUser}
        products={products}
        onClose={() => setEditingTx(null)}
        onSave={handleSaveTransactionUpdates}
      />

      {/* Void Transaction Modal (Admin Override) */}
      <VoidTransactionModal
        transaction={voidingTx}
        currentUser={currentUser}
        onClose={() => setVoidingTx(null)}
        onConfirmVoid={handleConfirmVoid}
      />

      {/* Delete Transaction Modal (Admin Only, 永久刪除) */}
      <DeleteTransactionModal
        transaction={deletingTx}
        onClose={() => setDeletingTx(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
