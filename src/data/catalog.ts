import rawCatalog from '../../shared/catalog.json';
import type { Catalog } from '../types';

export const catalog = rawCatalog as Catalog;

export function getRepairById(id: string | null | undefined) {
  if (!id) return undefined;
  return catalog.repairs.find((repair) => repair.id === id);
}

export function getMethodById(id: string | null | undefined) {
  if (!id) return undefined;
  return catalog.methods.find((method) => method.id === id);
}

export function getCategoryLabel(category: 'phone' | 'laptop') {
  return category === 'phone' ? 'Phone' : 'Laptop';
}
