import { UserProfile } from '../types';

export const SYSTEM_USERS: UserProfile[] = [
  {
    id: 'admin-main',
    name: '總召管理員 (會計)',
    role: 'admin',
    title: '全場審計與後台維護',
    avatarColor: 'bg-zinc-900 text-white',
  },
  {
    id: 'leader-ming',
    name: '小明組長',
    role: 'leader',
    title: '1號結帳窗口',
    avatarColor: 'bg-zinc-800 text-white',
  },
  {
    id: 'leader-ting',
    name: '雅婷組長',
    role: 'leader',
    title: '2號結帳窗口',
    avatarColor: 'bg-stone-700 text-white',
  },
  {
    id: 'leader-hao',
    name: '家豪組長',
    role: 'leader',
    title: '外場機動收銀',
    avatarColor: 'bg-zinc-700 text-white',
  },
];
