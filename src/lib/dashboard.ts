import type { AccountSummary } from '../types';

export interface AccountLayoutContext {
  summary: AccountSummary | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export interface AccountTabDefinition {
  key: string;
  label: string;
  to: string;
  title: string;
  description: string;
  countKey?: keyof AccountSummary;
}

export const ACCOUNT_TABS: AccountTabDefinition[] = [
  {
    key: 'overview',
    label: 'Overview',
    to: '/account',
    title: 'Your account',
    description: 'Exchanges, listings, orders and alerts in one place.',
  },
  {
    key: 'exchanges',
    label: 'Exchanges',
    to: '/account/exchanges',
    title: 'My exchange requests',
    description: 'Track every trade-in request and its status.',
    countKey: 'exchanges',
  },
  {
    key: 'listings',
    label: 'Listings',
    to: '/account/listings',
    title: 'My used parts listings',
    description: 'Manage your listings, prices and status.',
    countKey: 'activeListings',
  },
  {
    key: 'purchases',
    label: 'Purchases',
    to: '/account/purchases',
    title: 'My purchases',
    description: 'Orders you have placed as a buyer.',
    countKey: 'purchases',
  },
  {
    key: 'sales',
    label: 'Sales',
    to: '/account/sales',
    title: 'My sales',
    description: 'Orders for your listings and their payout state.',
    countKey: 'sales',
  },
  {
    key: 'history',
    label: 'History',
    to: '/account/history',
    title: 'Exchange history',
    description: 'Completed and rejected exchange requests.',
    countKey: 'history',
  },
  {
    key: 'payments',
    label: 'Payments',
    to: '/account/payments',
    title: 'Payment history',
    description: 'Payment ledger entries for your account.',
    countKey: 'payments',
  },
  {
    key: 'notifications',
    label: 'Notifications',
    to: '/account/notifications',
    title: 'Notifications',
    description: 'Updates about your exchanges, listings and orders.',
    countKey: 'unreadNotifications',
  },
];

export function accountTabForPath(pathname: string): AccountTabDefinition {
  if (pathname === '/account' || pathname === '/account/') return ACCOUNT_TABS[0];
  const match = ACCOUNT_TABS.find(
    (tab) => tab.to !== '/account' && (pathname === tab.to || pathname.startsWith(`${tab.to}/`)),
  );
  return match ?? ACCOUNT_TABS[0];
}

export interface AdminTabDefinition {
  key: string;
  label: string;
  to: string;
  title: string;
  description: string;
}

export const ADMIN_TABS: AdminTabDefinition[] = [
  {
    key: 'overview',
    label: 'Overview',
    to: '/admin',
    title: 'Admin console',
    description: 'Overview of exchange requests, listings, reports and orders.',
  },
  {
    key: 'trade-ins',
    label: 'Trade-ins',
    to: '/admin/trade-ins',
    title: 'Trade-in assessment queue',
    description: 'Review photos, set values and approve or reject exchange requests.',
  },
  {
    key: 'listings',
    label: 'Listings',
    to: '/admin/listings',
    title: 'Listing moderation',
    description: 'Remove or restore marketplace listings and review reasons.',
  },
  {
    key: 'reports',
    label: 'Reports',
    to: '/admin/reports',
    title: 'Reports',
    description: 'Review reported listings, resolve or dismiss reports.',
  },
  {
    key: 'orders',
    label: 'Orders',
    to: '/admin/orders',
    title: 'Orders',
    description: 'Monitor order payment and payout state and record payments.',
  },
  {
    key: 'users',
    label: 'Users',
    to: '/admin/users',
    title: 'Users',
    description: 'Review accounts and suspend or restore access.',
  },
];

export function adminTabForPath(pathname: string): AdminTabDefinition {
  if (pathname === '/admin' || pathname === '/admin/') return ADMIN_TABS[0];
  const match = ADMIN_TABS.find(
    (tab) => tab.to !== '/admin' && (pathname === tab.to || pathname.startsWith(`${tab.to}/`)),
  );
  return match ?? ADMIN_TABS[0];
}
