# 101水果碗任你吃啊 · 園遊會結帳系統

「101水果碗任你吃啊」園遊會專用的結帳、攤位管理與**消費者自助點餐**系統。

- 前端：React 19 + Vite + TypeScript + Tailwind CSS 4
- 資料庫：Supabase（Postgres + RLS + Realtime）
- 登入：Supabase Auth + **Google OAuth**（人員白名單制）
- 部署：Vercel（靜態 SPA，`/order` 走 rewrite）

## 線上環境

| 項目 | 位置 |
| --- | --- |
| 內部結帳系統（需登入） | https://101-fruit-bowl-pos.vercel.app |
| **消費者自助點餐（公開，免登入）** | https://101-fruit-bowl-pos.vercel.app/order |
| 隱私權政策（Google OAuth 用） | https://101-fruit-bowl-pos.vercel.app/privacy.html |
| Supabase 專案 | `101-fruit-bowl-pos`（ap-southeast-1，ref `jurkasmfllizjmbwvgig`） |
| Vercel 專案 | `101-fruit-bowl-pos` |
| Google Cloud 專案 | `fruit-bowl-pos`（OAuth 用戶端：`fruit-bowl-pos-web`，已發布正式版） |

## 兩種使用角色

### 1. 消費者（免登入）

1. 用手機開 `/order`
2. 選要的品項 → 按「產生點單條碼」
3. 畫面顯示 **QR Code + Code128 條碼 + 短代碼**（例如 `C-NZU4D`）
4. 把畫面給組長掃描 → 現場付現金／園遊券（本系統**不做任何電子支付**）

### 2. 工作人員（Google 登入 + 白名單）

- **組長**：點單收銀檯、顧客自助單（掃描／帶入點單）、全場流水唯讀
- **管理員**：以上全部 + 商品維護、進貨支出、修改／作廢、清空重設、人員與權限

組長端操作自助單的三種方式（在同一個「顧客自助單」分頁）：

1. **條碼槍**：游標停在輸入框，掃描後自動帶 Enter
2. **鏡頭掃 QR**：按「鏡頭掃描」（需瀏覽器支援 `BarcodeDetector`，如 Chrome）
3. **手動輸入**短代碼；或直接從「待處理自助單」清單點選

選到單 → 按「帶入點單並結帳」→ 品項自動帶入購物車 → 收款後按「確認出單」，
該自助單會自動標記為完成並綁定交易單號。

## 人員與權限

管理員在「管理員監看 → 人員與權限 → 新增人員」，輸入對方的 **Google 帳號 email** 即可加入（可設角色、窗口）。

- 對方第一次用該 Google 帳號登入時，會由資料庫 trigger **自動綁定並生效**
- 狀態顯示：`待首次登入` → `已綁定`；可隨時改角色、停用、移除
- 保護機制：**不可降級／停用／刪除最後一位管理員**
- 角色改動即時生效（RLS 直接查 `staff` 表，不需等 token 更新）

第一位管理員需以 SQL 建立（bootstrap）：

```sql
insert into public.staff (email, name, role, title)
values ('你的google帳號@gmail.com', '總召管理員', 'admin', '全場審計與後台維護');
```

## 資料庫結構

| 資料表 | 說明 | 誰可以存取 |
| --- | --- | --- |
| `public.products` | 商品品項 | 讀：所有人（`is_available` 為公開菜單）；寫：僅管理員 |
| `public.transactions` | 交易紀錄（`items` 為 jsonb） | 讀：已開通人員；新增：只能建立自己的單（`leader_id = auth.uid()`）；改／刪：管理員 |
| `public.expenses` | 攤位支出 | 僅管理員 |
| `public.staff` | 人員白名單與角色 | 讀：已開通人員；寫：管理員 |
| `public.customer_orders` | 消費者自助點單 | 建立：只能透過 RPC；讀／更新：已開通人員；刪除：管理員 |

輔助函式：

- `public.next_order_number()`：配發 `#101-0001` 單號（需登入）
- `public.reset_all_data()`：清空三表並歸零單號（需管理員）
- `public.create_customer_order(items, note)`：**公開**建立自助點單，回傳短代碼
- `private.*`：角色查詢、email 自動綁定、最後一位 admin 保護、單價重算等（不曝露給 Data API）

### 安全設計重點

- 消費者送來的品項**價格不被信任**：由 `BEFORE INSERT` trigger 依 `products` 現價重算，並限制品項數與數量
- 消費者只能透過 RPC 建立點單，**不能**讀取 `customer_orders`（避免看到別人的單）
- 未登入（anon）對 `transactions` / `staff` / `expenses` 一律拒絕
- 單價、金額、作廢、支出等敏感操作全在資料庫層擋，不只是隱藏按鈕

## 本機開發

```bash
npm install
npm run dev     # http://localhost:3000（內部系統）、/order（自助點餐）
```

`.env.local`（已 gitignore）：

```env
VITE_SUPABASE_URL="https://jurkasmfllizjmbwvgig.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_xxx"
# 是否顯示 Email/密碼備援登入（正式環境建議留空或 false，只用 Google）
VITE_ENABLE_PASSWORD_LOGIN="true"

# 以下僅供本機參考，不會被打包進前端
GOOGLE_OAUTH_CLIENT_ID="..."
GOOGLE_OAUTH_CLIENT_SECRET="..."
```

> 未設定 Supabase 變數時，`storeService` 會退回 localStorage 模式（本機示範、可切換身份，無登入）。

## Google OAuth 設定（已完成，供日後重建參考）

1. **Google Cloud Console** → 專案 `fruit-bowl-pos` → Google Auth Platform
   - 品牌：應用程式名稱、支援信箱、首頁 `https://101-fruit-bowl-pos.vercel.app`、隱私權政策 `https://101-fruit-bowl-pos.vercel.app/privacy.html`
   - 目標對象：**外部**，狀態已發布為「實際運作中」
   - 用戶端（網頁應用程式）：
     - JS 來源：`https://101-fruit-bowl-pos.vercel.app`、`http://localhost:3000`
     - 重新導向 URI：`https://jurkasmfllizjmbwvgig.supabase.co/auth/v1/callback`
2. **Supabase** → Authentication
   - Providers → Google：貼上 Client ID / Secret 並啟用
   - URL Configuration：Site URL `https://101-fruit-bowl-pos.vercel.app`；Redirect URLs 加 `https://101-fruit-bowl-pos.vercel.app/**`、`http://localhost:3000/**`

## 部署

```bash
vercel deploy --prod
```

Vercel 已連結 GitHub repo，push `main` 會自動重新部署。

## 資料庫變更

```bash
supabase link --project-ref jurkasmfllizjmbwvgig
supabase migration new <name>
supabase db push
```

## 常用維運

```sql
-- 活動前清空所有紀錄
select public.reset_all_data();

-- 查看自助點單狀態
select code, status, total_amount, created_at from public.customer_orders order by created_at desc;

-- 救援：直接把自己設回管理員
update public.staff set role = 'admin', is_active = true where email = '你的google帳號@gmail.com';
```
