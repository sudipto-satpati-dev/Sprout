'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Columns2,
  GripVertical,
  Loader2,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { BottomSheetBackdrop } from '@/components/shared/bottom-sheet-backdrop';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  deleteProgressPhoto,
  saveBodySnapshot,
  uploadProgressPhoto,
} from '@/features/body/queries';
import { PHOTO_ANGLES, type PhotoAngle } from '@/features/body/schemas';
import type { BodyPageData, ProgressPhotoView } from '@/features/body/types';
import { formatHeaderDate } from '@/lib/nutrition';
import { cn } from '@/lib/utils/cn';
import { generateUuid } from '@/lib/utils/uuid';

interface PhotosTabProps {
  userId: string;
  todayIso: string;
  photos: ProgressPhotoView[];
}

function shortDate(isoDate: string): string {
  return formatHeaderDate(isoDate).replace(/^[A-Za-z]+,\s*/, '');
}

export function PhotosTab({ userId, todayIso, photos }: PhotosTabProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [compareOpen, setCompareOpen] = useState(false);
  const [sliderPct, setSliderPct] = useState(50);
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<ProgressPhotoView | null>(null);

  // Upload sheet state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDate, setUploadDate] = useState(todayIso);
  const [uploadAngle, setUploadAngle] = useState<PhotoAngle>('front');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validPhotos = photos.filter((p) => Boolean(p.signedUrl));
  const defaultBefore =
    validPhotos.length >= 2 ? validPhotos[validPhotos.length - 1] : validPhotos[0];
  const defaultAfter = validPhotos[0];

  const resolvedBefore =
    validPhotos.find((p) => p.id === beforeId) ?? defaultBefore ?? null;
  const resolvedAfter =
    validPhotos.find((p) => p.id === afterId) ?? defaultAfter ?? null;

  function openUploadWithFile(file: File | null) {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setUploadFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setUploadDate(todayIso);
    setError(null);
    setUploadOpen(true);
  }

  function closeUploadSheet() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setUploadFile(null);
    setPreviewUrl(null);
    setUploadOpen(false);
    setError(null);
  }

  async function handleUpload() {
    if (!uploadFile || uploading) return;
    setUploading(true);
    setError(null);

    try {
      const created = await uploadProgressPhoto(userId, uploadFile, {
        id: generateUuid(),
        logDate: uploadDate,
        angle: uploadAngle,
      });

      const bodyKey = ['body', userId];
      const prev = queryClient.getQueryData<BodyPageData>(bodyKey);
      if (prev) {
        const next: BodyPageData = {
          ...prev,
          photos: [created, ...prev.photos].sort((a, b) =>
            b.log_date.localeCompare(a.log_date),
          ),
        };
        queryClient.setQueryData(bodyKey, next);
        saveBodySnapshot(userId, next);
      }
      void queryClient.invalidateQueries({ queryKey: bodyKey });
      closeUploadSheet();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not upload photo. Please try again.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDeletePhoto(photo: ProgressPhotoView) {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteProgressPhoto(userId, photo);
      const bodyKey = ['body', userId];
      const prev = queryClient.getQueryData<BodyPageData>(bodyKey);
      if (prev) {
        const next: BodyPageData = {
          ...prev,
          photos: prev.photos.filter((p) => p.id !== photo.id),
        };
        queryClient.setQueryData(bodyKey, next);
        saveBodySnapshot(userId, next);
      }
      setSelectedPhoto(null);
      void queryClient.invalidateQueries({ queryKey: bodyKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete photo.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4 pb-14">
      {/* Privacy banner & Compare button */}
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-0.5">
          <Badge variant="emerald" className="gap-1">
            <Lock className="h-3 w-3" />
            Private
          </Badge>
          <p className="text-xs text-muted-foreground">Only you can see these.</p>
        </div>

        <Button
          type="button"
          variant={compareOpen ? 'default' : 'secondary'}
          size="sm"
          disabled={validPhotos.length < 2}
          onClick={() => setCompareOpen((v) => !v)}
          className="min-h-[40px] px-3.5"
        >
          <Columns2 className="h-4 w-4" />
          {compareOpen ? 'Hide compare' : 'Compare'}
        </Button>
      </div>

      {/* Side-by-side Compare Card */}
      {compareOpen && resolvedBefore && resolvedAfter ? (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">Progress check-in</h2>
              <p className="text-xs text-muted-foreground">
                Drag slider to compare · Small steps count
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCompareOpen(false)}
              aria-label="Close compare view"
              className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Photo selectors */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                Before
              </span>
              <select
                aria-label="Select before photo"
                value={resolvedBefore.id}
                onChange={(e) => setBeforeId(e.target.value)}
                className="h-9 w-full rounded-[12px] border border-input bg-background px-2.5 text-xs font-medium text-foreground"
              >
                {validPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {shortDate(p.log_date)} ({p.angle ?? 'photo'})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-muted-foreground">
                After
              </span>
              <select
                aria-label="Select after photo"
                value={resolvedAfter.id}
                onChange={(e) => setAfterId(e.target.value)}
                className="h-9 w-full rounded-[12px] border border-input bg-background px-2.5 text-xs font-medium text-foreground"
              >
                {validPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {shortDate(p.log_date)} ({p.angle ?? 'photo'})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Interactive Split Slider */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] bg-muted select-none">
            {resolvedAfter.signedUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedAfter.signedUrl}
                alt={`Progress photo ${resolvedAfter.log_date}`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : null}

            {resolvedBefore.signedUrl ? (
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolvedBefore.signedUrl}
                  alt={`Progress photo ${resolvedBefore.log_date}`}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : null}

            {/* Divider line + handle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow"
              style={{ left: `${sliderPct}%` }}
            >
              <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-card text-foreground shadow-md">
                <GripVertical className="h-4 w-4" />
              </div>
            </div>

            <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {shortDate(resolvedBefore.log_date)}
            </span>
            <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-primary px-2.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
              {shortDate(resolvedAfter.log_date)}
            </span>

            <input
              type="range"
              min={5}
              max={95}
              value={sliderPct}
              onChange={(e) => setSliderPct(Number(e.target.value))}
              aria-label="Comparison split slider"
              className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
            />
          </div>
        </Card>
      ) : null}

      {/* Timeline Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base font-bold text-foreground">Timeline</h2>
          <span className="text-xs font-medium text-muted-foreground">
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>

        {photos.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-brand-text">
              <Camera className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">
                No progress photos yet
              </p>
              <p className="text-xs text-muted-foreground max-w-xs">
                Photos are stored in a private encrypted bucket and resized on your device
                before upload.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-4 w-4" />
              Add first photo
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedPhoto(photo)}
                className="group relative aspect-[3/4] overflow-hidden rounded-[16px] border border-border bg-muted text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                {photo.signedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photo.signedUrl}
                    alt={`Progress photo from ${photo.log_date}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[11px] text-muted-foreground">
                    Offline
                  </div>
                )}

                <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white">
                  <Lock className="h-3 w-3" />
                </span>

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2">
                  <p className="text-[11px] font-semibold text-white">
                    {shortDate(photo.log_date)}
                  </p>
                  {photo.angle ? (
                    <p className="text-[10px] capitalize text-white/80">{photo.angle}</p>
                  ) : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Hidden File Input + Floating Camera Button */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          e.target.value = '';
          openUploadWithFile(file);
        }}
      />

      <div className="pointer-events-none fixed bottom-22 left-0 right-0 z-40 mx-auto flex max-w-md justify-end px-4">
        <Button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Add progress photo"
          className="pointer-events-auto h-14 w-14 rounded-full p-0 fab-shadow"
        >
          <Camera className="h-6 w-6" />
        </Button>
      </div>

      {/* Upload Photo Sheet */}
      {uploadOpen ? (
        <BottomSheetBackdrop ariaLabel="Save progress photo" onClose={closeUploadSheet}>
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-border" />

            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-foreground">Save progress photo</h2>
              <button
                type="button"
                onClick={closeUploadSheet}
                aria-label="Close upload dialog"
                className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {previewUrl ? (
              <div className="overflow-hidden rounded-[18px] bg-muted aspect-[4/3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Selected progress preview"
                  className="h-full w-full object-contain"
                />
              </div>
            ) : null}

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="photo-date"
                  className="mb-1 block text-xs font-semibold text-foreground"
                >
                  Date
                </label>
                <input
                  id="photo-date"
                  type="date"
                  value={uploadDate}
                  max={todayIso}
                  onChange={(e) => {
                    if (e.target.value) setUploadDate(e.target.value);
                  }}
                  className="h-11 w-full rounded-[14px] border border-input bg-background px-3.5 text-sm text-foreground"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-foreground">Angle</p>
                <div className="grid grid-cols-3 gap-2">
                  {PHOTO_ANGLES.map((angle) => {
                    const active = uploadAngle === angle;
                    return (
                      <button
                        key={angle}
                        type="button"
                        onClick={() => setUploadAngle(angle)}
                        className={cn(
                          'min-h-[42px] rounded-full border text-xs font-semibold capitalize transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted',
                        )}
                      >
                        {angle}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              Resized on-device (max 1280px) and saved privately to your account.
            </p>

            {error ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}

            <Button
              type="button"
              disabled={uploading || !uploadFile}
              onClick={() => void handleUpload()}
              className="w-full fab-shadow"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                'Save private photo'
              )}
            </Button>
          </div>
        </BottomSheetBackdrop>
      ) : null}

      {/* View / Delete Photo Modal */}
      {selectedPhoto ? (
        <BottomSheetBackdrop
          ariaLabel="Progress photo details"
          onClose={() => setSelectedPhoto(null)}
        >
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-border bg-card px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl">
            <div className="mx-auto h-1 w-10 rounded-full bg-border" />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {formatHeaderDate(selectedPhoto.log_date)}
                </h2>
                <p className="text-xs capitalize text-muted-foreground">
                  {selectedPhoto.angle ?? 'Progress'} · Private
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                aria-label="Close photo preview"
                className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedPhoto.signedUrl ? (
              <div className="overflow-hidden rounded-[18px] bg-muted max-h-[55dvh]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedPhoto.signedUrl}
                  alt={`Progress photo ${selectedPhoto.log_date}`}
                  className="mx-auto max-h-[55dvh] w-full object-contain"
                />
              </div>
            ) : null}

            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? 'Deleting...' : 'Delete photo'}
            </Button>
          </div>
        </BottomSheetBackdrop>
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen && Boolean(selectedPhoto)}
        title="Delete progress photo?"
        description="This permanently removes this private photo from your storage."
        confirmLabel="Delete photo"
        loadingLabel="Deleting..."
        loading={deleting}
        onConfirm={async () => {
          if (!selectedPhoto) return;
          await handleDeletePhoto(selectedPhoto);
          setConfirmDeleteOpen(false);
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
