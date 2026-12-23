import type { PartCondition, StockCondition } from '../../types';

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

const CLASS_NAMES: Record<PartCondition | StockCondition, string> = {
  'like-new': 'mp-badge--like-new',
  good: 'mp-badge--good',
  fair: 'mp-badge--fair',
  'for-parts': 'mp-badge--for-parts',
  new: 'mp-badge--success',
  refurbished: 'mp-badge--info',
};

export function conditionLabel(condition: PartCondition | StockCondition): string {
  return (
    PART_LABELS[condition as PartCondition] ??
    STOCK_LABELS[condition as StockCondition] ??
    condition
  );
}

interface ConditionBadgeProps {
  condition: PartCondition | StockCondition;
  className?: string;
}

export function ConditionBadge({ condition, className }: ConditionBadgeProps) {
  const tone = CLASS_NAMES[condition] ?? 'mp-badge--neutral';
  return (
    <span className={`mp-badge ${tone}${className ? ` ${className}` : ''}`}>
      {conditionLabel(condition)}
    </span>
  );
}
