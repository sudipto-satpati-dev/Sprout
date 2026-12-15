'use client';

import { LogBodySheet } from '@/features/body/components/log-body-sheet';
import type { UnitSystem } from '@/types';

interface WeightQuickLogSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  initialWeightKg?: number | null;
  onSaved?: (queued: boolean) => void;
}

export function WeightQuickLogSheet(props: WeightQuickLogSheetProps) {
  return <LogBodySheet {...props} />;
}
