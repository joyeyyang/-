import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CustomerOrderPage } from './pages/CustomerOrderPage.tsx';
import './index.css';

/**
 * 極簡路由：
 * - /order（公開）→ 消費者自助點餐頁，無需登入
 * - 其他路徑 → 內部結帳系統（需登入）
 */
const path = window.location.pathname.replace(/\/+$/, '');
const isCustomerOrderPage = path === '/order';

createRoot(document.getElementById('root')!).render(
  isCustomerOrderPage ? <CustomerOrderPage /> : <App />
);
