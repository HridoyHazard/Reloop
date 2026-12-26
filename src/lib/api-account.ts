import { request } from './api';
import type {
  AccountSummary,
  AdminUser,
  AuditEntry,
  NotificationItem,
  PaymentLedgerEntry,
  Report,
  TradeIn,
} from '../types';

export async function getAccountSummary(): Promise<AccountSummary> {
  const { summary } = await request<{ summary: AccountSummary }>('/api/account/summary');
  return summary;
}

export async function getAccountPayments(): Promise<PaymentLedgerEntry[]> {
  const { payments } = await request<{ payments: PaymentLedgerEntry[] }>('/api/account/payments');
  return payments;
}

export async function listNotifications(type?: string): Promise<NotificationItem[]> {
  const qs = type ? `?type=${encodeURIComponent(type)}` : '';
  const { notifications } = await request<{ notifications: NotificationItem[] }>(
    `/api/notifications${qs}`,
  );
  return notifications;
}

export async function markNotificationRead(id: string): Promise<NotificationItem> {
  const { notification } = await request<{ notification: NotificationItem }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    { method: 'POST' },
  );
  return notification;
}

export async function markAllNotificationsRead(type?: string): Promise<number> {
  const options: RequestInit = { method: 'POST' };
  if (type) options.body = JSON.stringify({ type });
  const { updated } = await request<{ updated: number }>('/api/notifications/read-all', {
    ...options,
  });
  return updated;
}

export async function listAdminTradeIns(status?: string): Promise<TradeIn[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const { requests } = await request<{ requests: TradeIn[] }>(`/api/admin/trade-ins${qs}`);
  return requests;
}

export async function getAdminTradeIn(id: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}`,
  );
  return tradeIn;
}

export async function openAdminTradeIn(id: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}/open`,
    { method: 'POST' },
  );
  return tradeIn;
}

export async function assessTradeIn(
  id: string,
  input: { assessedValuePence: number; notes?: string },
): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}/assess`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  return tradeIn;
}

export async function rejectTradeIn(id: string, reason: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}/reject`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
  return tradeIn;
}

export async function completeTradeIn(id: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}/complete`,
    { method: 'POST' },
  );
  return tradeIn;
}

export async function markTradeInPaid(id: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/admin/trade-ins/${encodeURIComponent(id)}/mark-paid`,
    { method: 'POST' },
  );
  return tradeIn;
}

export async function listAdminListings(status?: string): Promise<import('../types').Listing[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const { listings } = await request<{ listings: import('../types').Listing[] }>(
    `/api/admin/listings${qs}`,
  );
  return listings;
}

export async function removeAdminListing(id: string, reason: string): Promise<void> {
  await request(`/api/admin/listings/${encodeURIComponent(id)}/remove`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function restoreAdminListing(id: string): Promise<void> {
  await request(`/api/admin/listings/${encodeURIComponent(id)}/restore`, { method: 'POST' });
}

export async function listAdminReports(status?: string): Promise<Report[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const { reports } = await request<{ reports: Report[] }>(`/api/admin/reports${qs}`);
  return reports;
}

export async function resolveAdminReport(
  id: string,
  input: { resolution: 'actioned' | 'dismissed'; note: string; removeListing?: boolean },
): Promise<Report> {
  const { report } = await request<{ report: Report }>(
    `/api/admin/reports/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  return report;
}

export async function listAdminOrders(status?: string): Promise<import('../types').Order[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  const { orders } = await request<{ orders: import('../types').Order[] }>(
    `/api/admin/orders${qs}`,
  );
  return orders;
}

export async function markAdminOrderPaid(id: string, note?: string): Promise<import('../types').Order> {
  const { order } = await request<{ order: import('../types').Order }>(
    `/api/admin/orders/${encodeURIComponent(id)}/mark-paid`,
    { method: 'POST', body: JSON.stringify({ note: note ?? '' }) },
  );
  return order;
}

export async function listAdminAudit(): Promise<AuditEntry[]> {
  const { entries } = await request<{ entries: AuditEntry[] }>('/api/admin/audit');
  return entries;
}

export async function listAdminUsers(
  filters: { status?: string; q?: string } = {},
): Promise<AdminUser[]> {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  const qs = params.toString();
  const { users } = await request<{ users: AdminUser[] }>(
    `/api/admin/users${qs ? `?${qs}` : ''}`,
  );
  return users;
}

export async function suspendAdminUser(id: string): Promise<AdminUser> {
  const { user } = await request<{ user: AdminUser }>(
    `/api/admin/users/${encodeURIComponent(id)}/suspend`,
    { method: 'POST' },
  );
  return user;
}

export async function restoreAdminUser(id: string): Promise<AdminUser> {
  const { user } = await request<{ user: AdminUser }>(
    `/api/admin/users/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return user;
}
