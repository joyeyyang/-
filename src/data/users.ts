import { UserProfile } from '../types';

/**
 * 本機示範模式用的假帳號。
 *
 * 只有在「未設定 Supabase 環境變數」時才會用到（單機離線開發）；
 * 正式環境的人員一律來自 Supabase `staff` 表（Google 登入 + 白名單）。
 */
export const SYSTEM_USERS: UserProfile[] = [
  {
    id: 'admin-main',
    email: 'admin@localhost',
    name: '總召管理員 (會計)',
    role: 'admin',
    title: '全場審計與後台維護',
    windowNo: '管理台',
    avatarColor: 'bg-zinc-900 text-white',
    isActive: true,
  },
  {
    id: 'leader-ming',
    email: 'ming@localhost',
    name: '小明組長',
    role: 'leader',
    title: '1號結帳窗口',
    windowNo: '1號結帳窗口',
    avatarColor: 'bg-zinc-800 text-white',
    isActive: true,
  },
  {
    id: 'leader-ting',
    email: 'ting@localhost',
    name: '雅婷組長',
    role: 'leader',
    title: '2號結帳窗口',
    windowNo: '2號結帳窗口',
    avatarColor: 'bg-stone-700 text-white',
    isActive: true,
  },
  {
    id: 'leader-hao',
    email: 'hao@localhost',
    name: '家豪組長',
    role: 'leader',
    title: '外場機動收銀',
    windowNo: '外場機動',
    avatarColor: 'bg-zinc-700 text-white',
    isActive: true,
  },
];
