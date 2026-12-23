import { GraduationCap, MapPin, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { MethodInfo } from '../types';

const ICONS = {
  studio: MapPin,
  popup: GraduationCap,
  postal: Truck,
};

interface MethodCardProps {
  method: MethodInfo;
}

export function MethodCard({ method }: MethodCardProps) {
  const Icon = ICONS[method.id] ?? MapPin;

  return (
    <article className="method-card">
      <div className="method-card__top">
        <span className="method-card__icon">
          <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="pill pill--soft">{method.tag}</span>
      </div>
      <h3>{method.name}</h3>
      <p>{method.description}</p>
      <p className="method-card__note">{method.bookingNote}</p>
      <Link to={`/book?method=${method.id}`} className="text-link">
        Book {method.shortName.toLowerCase()}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </article>
  );
}
