import { request } from './api';
import type {
  CheckoutSessionResult,
  ExchangePricing,
  FulfilmentMethod,
  Part,
  PartCategory,
  PartCondition,
  TradeIn,
  TradeInEstimate,
} from '../types';

export interface TradeInCreateInput {
  partSlug: string;
  oldPart: {
    category: PartCategory;
    brand: string;
    model: string;
    condition: PartCondition;
    ageMonths: number;
    specs?: string;
    defects: string;
  };
  imageIds: string[];
  contact: { name: string; email: string; phone: string };
  fulfilment: FulfilmentMethod;
  addressLine?: string;
  postcode?: string;
}

export interface EstimateInput {
  category: PartCategory;
  condition: PartCondition;
  ageMonths: number;
  brand: string;
  partPricePence: number;
}

export async function listParts(filters: { category?: string; brand?: string } = {}): Promise<Part[]> {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.brand) params.set('brand', filters.brand);
  const qs = params.toString();
  const { parts } = await request<{ parts: Part[] }>(`/api/exchange/parts${qs ? `?${qs}` : ''}`);
  return parts;
}

export async function getPart(slug: string): Promise<Part> {
  const { part } = await request<{ part: Part }>(
    `/api/exchange/parts/${encodeURIComponent(slug)}`,
  );
  return part;
}

export async function estimateTradeIn(input: EstimateInput): Promise<TradeInEstimate> {
  const { estimate } = await request<{ estimate: TradeInEstimate }>('/api/exchange/estimates', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return estimate;
}

export async function createExchangeRequest(input: TradeInCreateInput): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>('/api/exchange/requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return tradeIn;
}

export async function listExchangeRequests(): Promise<TradeIn[]> {
  const { requests } = await request<{ requests: TradeIn[] }>('/api/exchange/requests');
  return requests;
}

export async function getExchangeRequest(id: string): Promise<TradeIn> {
  const { request: tradeIn } = await request<{ request: TradeIn }>(
    `/api/exchange/requests/${encodeURIComponent(id)}`,
  );
  return tradeIn;
}

export async function cancelExchangeRequest(id: string): Promise<void> {
  await request<void>(`/api/exchange/requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
  });
}

export async function checkoutExchangeRequest(id: string): Promise<CheckoutSessionResult> {
  return request<CheckoutSessionResult>(
    `/api/exchange/requests/${encodeURIComponent(id)}/checkout`,
    { method: 'POST' },
  );
}

export type { ExchangePricing, Part, TradeIn };
