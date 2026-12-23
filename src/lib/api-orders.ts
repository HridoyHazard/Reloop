import { request } from './api';
import type { CheckoutResult, FulfilmentMethod, Order } from '../types';

export interface OrderCreateInput {
  listingId: string;
  fulfilment: FulfilmentMethod;
  addressLine?: string;
  postcode?: string;
}

export async function createOrder(input: OrderCreateInput): Promise<CheckoutResult> {
  return request<CheckoutResult>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listOrders(role: 'buyer' | 'seller'): Promise<Order[]> {
  const { orders } = await request<{ orders: Order[] }>(`/api/orders?role=${role}`);
  return orders;
}

export async function getOrder(id: string): Promise<Order> {
  const { order } = await request<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`);
  return order;
}

export async function confirmOrderReceived(id: string): Promise<Order> {
  const { order } = await request<{ order: Order }>(
    `/api/orders/${encodeURIComponent(id)}/received`,
    { method: 'POST' },
  );
  return order;
}

export async function cancelOrder(id: string): Promise<Order> {
  const { order } = await request<{ order: Order }>(
    `/api/orders/${encodeURIComponent(id)}/cancel`,
    { method: 'POST' },
  );
  return order;
}
