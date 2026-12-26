import type { PartCondition, StockCondition } from '../../types';
import { conditionLabel } from '../../lib/condition';

const CLASS_NAMES: Record<PartCondition | StockCondition, string> = {
  'like-new': 'mp-badge--like-new',
  good: 'mp-badge--good',
  fair: 'mp-badge--fair',
  'for-parts': 'mp-badge--for-parts',
  new: 'mp-badge--success',
  refurbished: 'mp-badge--info',
};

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
