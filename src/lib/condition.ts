import type { PartCondition, StockCondition } from '../types';

const PART_LABELS: Record<PartCondition, string> = {
  'like-new': 'Like New',
  good: 'Good',
  fair: 'Fair',
  'for-parts': 'For Parts / Repair',
};

const STOCK_LABELS: Record<StockCondition, string> = {
  new: 'New',
  refurbished: 'Refurbished',
};

export function conditionLabel(condition: PartCondition | StockCondition): string {
  return (
    PART_LABELS[condition as PartCondition] ??
    STOCK_LABELS[condition as StockCondition] ??
    condition
  );
}
