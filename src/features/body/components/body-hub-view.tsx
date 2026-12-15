'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { getBodyDataClient } from '@/features/body/queries';
import type { BodyPageData } from '@/features/body/types';
import { LogBodySheet } from '@/features/body/components/log-body-sheet';
import { MeasurementsTab } from '@/features/body/components/measurements-tab';
import { PhotosTab } from '@/features/body/components/photos-tab';
import { WeightTab } from '@/features/body/components/weight-tab';
import type { Goal } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import type { UnitSystem } from '@/types';

type BodyTabKey = 'weight' | 'measurements' | 'photos';

interface BodyHubViewProps {
  userId: string;
  todayIso: string;
  unitSystem: UnitSystem;
  startWeightKg: number | null;
  targetWeightKg: number | null;
  heightCm: number | null;
  goal: Goal | null;
  initialTab?: BodyTabKey;
  initialData: BodyPageData;
}

const TABS: { id: BodyTabKey; label: string }[] = [
  { id: 'weight', label: 'Weight' },
  { id: 'measurements', label: 'Measurements' },
  { id: 'photos', label: 'Photos' },
];

export function BodyHubView({
  userId,
  todayIso,
  unitSystem,
  startWeightKg,
  targetWeightKg,
  heightCm,
  goal,
  initialTab = 'weight',
  initialData,
}: BodyHubViewProps) {
  const [activeTab, setActiveTab] = useState<BodyTabKey>(initialTab);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [measurementsExpanded, setMeasurementsExpanded] = useState(false);
  const [measurementsOnly, setMeasurementsOnly] = useState(false);

  const bodyQuery = useQuery({
    queryKey: ['body', userId],
    queryFn: () => getBodyDataClient(userId),
    initialData,
    staleTime: 30 * 1000,
  });

  const data = bodyQuery.data ?? initialData;
  const latestWeightKg =
    data.weightHistory[data.weightHistory.length - 1]?.weight_kg ?? startWeightKg;
  const latestMeasurement = data.measurements[0] ?? null;

  function openWeightSheet() {
    setMeasurementsOnly(false);
    setMeasurementsExpanded(false);
    setSheetOpen(true);
  }

  function openMeasurementsSheet() {
    setMeasurementsOnly(true);
    setMeasurementsExpanded(true);
    setSheetOpen(true);
  }

  return (
    <div className="space-y-4">
      {/* Sub-header navigation */}
      <div className="flex items-center justify-between">
        <Link
          href="/me"
          aria-label="Back to Me"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-card border border-border/70 text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h2 className="text-base font-bold text-foreground">Body</h2>
        <Link
          href="/settings/goals"
          aria-label="Edit weight goal"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-card border border-border/70 text-foreground hover:bg-muted"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Link>
      </div>

      {/* Segmented Control */}
      <div
        role="tablist"
        aria-label="Body tracking sections"
        className="grid grid-cols-3 rounded-full border border-border/70 bg-card p-1"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'min-h-[40px] rounded-full text-xs font-semibold transition-all',
                active
                  ? 'bg-emerald text-[#043927] shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'weight' ? (
        <WeightTab
          userId={userId}
          todayIso={todayIso}
          unitSystem={unitSystem}
          weightHistory={data.weightHistory}
          startWeightKg={startWeightKg}
          targetWeightKg={targetWeightKg}
          heightCm={heightCm}
          goal={goal}
          onOpenLogWeight={openWeightSheet}
        />
      ) : null}

      {activeTab === 'measurements' ? (
        <MeasurementsTab
          userId={userId}
          unitSystem={unitSystem}
          measurements={data.measurements}
          onOpenLogMeasurements={openMeasurementsSheet}
        />
      ) : null}

      {activeTab === 'photos' ? (
        <PhotosTab userId={userId} todayIso={todayIso} photos={data.photos} />
      ) : null}

      <LogBodySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        userId={userId}
        todayIso={todayIso}
        unitSystem={unitSystem}
        initialWeightKg={latestWeightKg}
        initialMeasurement={latestMeasurement}
        defaultMeasurementsExpanded={measurementsExpanded}
        measurementsOnly={measurementsOnly}
      />
    </div>
  );
}
