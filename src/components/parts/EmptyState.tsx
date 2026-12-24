import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  headingLevel?: 'h1' | 'h2' | 'h3';
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  headingLevel = 'h2',
}: EmptyStateProps) {
  const Heading = headingLevel;

  return (
    <div className="mp-empty">
      <span className="mp-empty__icon" aria-hidden="true">
        <Icon size={24} />
      </span>
      <Heading>{title}</Heading>
      {description ? <p>{description}</p> : null}
      {action ? <div className="mp-empty__actions">{action}</div> : null}
    </div>
  );
}
