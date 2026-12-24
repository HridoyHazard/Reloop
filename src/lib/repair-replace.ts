/**
 * Client wrapper for the shared "repair or replace?" helper.
 *
 * The estimator, booking review and tests all use this one entry point so the
 * catalogue and exchange stock data are never duplicated in components.
 */
import rawCatalog from '../../shared/catalog.json';
import rawParts from '../../shared/parts.json';
import { buildRepairOrReplaceAdvice } from '../../shared/repair-replace.js';
import type { Catalog, RepairOrReplaceAdvice } from '../types';

const catalog = rawCatalog as Catalog;

export interface RepairOrReplaceInput {
  repairId: string;
  isStudent: boolean;
  device?: { brand?: string; model?: string };
}

export function getRepairOrReplaceAdvice(
  input: RepairOrReplaceInput,
): RepairOrReplaceAdvice | null {
  const advice = buildRepairOrReplaceAdvice({
    catalog,
    parts: rawParts,
    repairId: input.repairId,
    isStudent: input.isStudent,
    device: input.device ?? {},
  }) as RepairOrReplaceAdvice | null | undefined;
  return advice ?? null;
}
