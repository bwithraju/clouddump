"use client";

import * as React from "react";
import Link from "next/link";
import { Layers, Cloud, AlertTriangle, ChevronDown, ChevronUp, Info } from "lucide-react";
import { PoolStats } from "@/lib/api";
import { formatBytes, sortNodesDeterministically } from "@/lib/utils";

interface StorageBreakdownCardsProps {
  stats?: PoolStats | null;
  isLoading?: boolean;
  showFileBreakdownDefault?: boolean;
}

export function StorageBreakdownCards({
  stats,
  isLoading = false,
  showFileBreakdownDefault = false,
}: StorageBreakdownCardsProps) {
  const [showFiles, setShowFiles] = React.useState(showFileBreakdownDefault);

  if (isLoading || !stats) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading storage usage">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs space-y-4 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-gray-100" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-28 rounded bg-gray-200" />
                    <div className="h-2.5 w-44 rounded bg-gray-100" />
                  </div>
                </div>
                <div className="h-5 w-20 rounded-full bg-gray-100" />
              </div>
              <div className="h-7 w-40 rounded bg-gray-200" />
              <div className="h-2.5 w-full rounded-full bg-gray-100" />
              <div className="h-14 w-full rounded-lg bg-gray-50" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-gray-200/80 bg-gray-50/80 px-4 py-2.5 text-xs text-gray-500 animate-pulse">
          Loading CloudDump Pool &amp; Personal Google Drive storage telemetry…
        </div>
      </div>
    );
  }

  const driveLimit = stats?.drive_limit_bytes ?? stats?.total_capacity ?? 0;
  const poolUsed = stats?.pool_used_bytes ?? 0;
  const poolPct =
    stats?.pool_percent !== undefined
      ? Math.min(100, Number(stats.pool_percent.toFixed(1)))
      : driveLimit > 0
      ? Math.min(100, Number(((poolUsed / driveLimit) * 100).toFixed(1)))
      : 0;

  const orphanedCount = stats?.orphaned_chunks_count ?? 0;
  const orphanedBytes = stats?.orphaned_bytes ?? 0;
  const fileBreakdown = stats?.file_breakdown ?? [];
  const nodes = sortNodesDeterministically(stats?.nodes ?? []);

  const personalBytes = stats?.personal_drive_bytes ?? 0;
  const trashBytes = stats?.drive_trash_bytes ?? 0;
  const otherGoogleBytes = stats?.drive_other_bytes ?? 0;
  const driveFree = stats?.drive_free_bytes ?? stats?.available_capacity ?? Math.max(0, driveLimit - (stats?.drive_total_used_bytes ?? stats?.used_capacity ?? 0));
  const driveTotalUsed = stats?.drive_total_used_bytes ?? (personalBytes + poolUsed + trashBytes + otherGoogleBytes);

  const personalPct =
    driveLimit > 0 ? Math.min(100, Number(((personalBytes / driveLimit) * 100).toFixed(1))) : 0;
  const otherPct =
    driveLimit > 0 ? Math.min(100 - personalPct, Number((((trashBytes + otherGoogleBytes) / driveLimit) * 100).toFixed(1))) : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: POOL USAGE (CloudDump Chunks Only) */}
        <div className="rounded-xl border border-indigo-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                <Layers className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Pool Usage
                </div>
                <div className="text-xs text-gray-500">
                  Space used only by CloudDump chunks
                </div>
              </div>
            </div>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-100 font-mono">
              {isLoading ? "…" : `${poolPct}% of pool`}
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                {isLoading ? "…" : formatBytes(poolUsed)}
              </span>
              <span className="text-xs text-gray-500">
                {nodes.length === 0
                  ? "No drives connected"
                  : nodes.length === 1
                  ? `of ${formatBytes(driveLimit)} single Drive quota`
                  : `of ${formatBytes(driveLimit)} pooled capacity (${nodes.length} drives)`}
              </span>
            </div>
            <span className="text-xs font-medium text-gray-500">
              {fileBreakdown.length} {fileBreakdown.length === 1 ? "file" : "files"}
            </span>
          </div>

          {/* Indigo Pool Progress Bar */}
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-indigo-50">
            <div
              style={{ width: `${Math.min(100, poolPct)}%` }}
              className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 transition-all duration-500"
            />
          </div>

          {/* Per-node pool breakdown & orphaned chunks */}
          <div className="space-y-2 pt-1 border-t border-gray-100 text-xs">
            <div className="flex items-center justify-between text-gray-600">
              <span className="font-medium">Orphaned chunks</span>
              {orphanedCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-mono text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200 text-[11px]">
                  <AlertTriangle className="h-3 w-3 text-amber-600" />
                  {orphanedCount} ({formatBytes(orphanedBytes)})
                </span>
              ) : (
                <span className="font-mono text-emerald-700 text-[11px]">0 (0 Bytes)</span>
              )}
            </div>

            {nodes.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                  Per-Node Pool Usage
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {nodes.map((n) => (
                    <div key={n.id} className="flex items-center justify-between text-[11px] text-gray-600">
                      <span className="truncate max-w-[60%]" title={n.account_email || n.name}>
                        {n.account_email || n.name}
                      </span>
                      <span className="font-mono text-indigo-700 font-medium">
                        {`${formatBytes(n.pool_used_bytes ?? 0)} (${n.chunks_count ?? 0} chunks)`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {fileBreakdown.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowFiles((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  {showFiles ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  <span>{showFiles ? "Hide per-file breakdown" : `Show per-file breakdown (${fileBreakdown.length})`}</span>
                </button>
                {showFiles && (
                  <div className="mt-2 space-y-1 max-h-32 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50/60 p-2">
                    {fileBreakdown.map((f) => (
                      <div key={f.file_id} className="flex items-center justify-between text-[11px] gap-2">
                        <Link
                          href={`/files/${f.file_id}`}
                          className="truncate text-slate-700 hover:text-indigo-600 hover:underline"
                          title={f.filename}
                        >
                          {f.filename}
                        </Link>
                        <span className="font-mono text-gray-600 shrink-0">
                          {formatBytes(f.chunk_bytes)} ({f.chunk_count})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: PERSONAL DRIVE USAGE (Outside Pool) */}
        <div className="rounded-xl border border-teal-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
                <Cloud className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                  Personal Drive Usage
                </div>
                <div className="text-xs text-gray-500">
                  Your Google Drive files outside the pool
                </div>
              </div>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200 font-mono">
              {isLoading ? "…" : `${formatBytes(driveFree)} free`}
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                {isLoading ? "…" : formatBytes(personalBytes)}
              </span>
              <span className="text-xs text-gray-500">
                personal files of {formatBytes(driveLimit)} total Drive
              </span>
            </div>
            <span className="text-xs font-mono text-teal-700 font-semibold">
              {personalPct}%
            </span>
          </div>

          {/* Teal + Slate Personal Drive Progress Bar */}
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-teal-50 flex">
            <div
              style={{ width: `${personalPct}%` }}
              className="h-full bg-teal-600 transition-all duration-500"
              title={`Personal Drive files: ${formatBytes(personalBytes)}`}
            />
            {otherPct > 0 && (
              <div
                style={{ width: `${otherPct}%` }}
                className="h-full bg-slate-400 transition-all duration-500"
                title={`Gmail & Photos: ${formatBytes(otherGoogleBytes)} · Drive Trash: ${formatBytes(trashBytes)}`}
              />
            )}
          </div>

          {/* Detailed Drive Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-gray-100 text-xs">
            <div className="rounded-lg bg-teal-50/60 p-2.5 border border-teal-100/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                Personal Drive
              </div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {formatBytes(personalBytes)}
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                Gmail & Photos
              </div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {formatBytes(otherGoogleBytes)}
              </div>
            </div>

            <div className="rounded-lg bg-amber-50/60 p-2.5 border border-amber-100/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">
                Drive Trash
              </div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {formatBytes(trashBytes)}
              </div>
            </div>

            <div className="rounded-lg bg-emerald-50/60 p-2.5 border border-emerald-100/80">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                Free Left
              </div>
              <div className="font-mono font-bold text-emerald-700 mt-0.5">
                {formatBytes(driveFree)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reconciliation Line (Prevents Double-Counting Confusion) */}
      <div className="rounded-xl border border-gray-200/80 bg-gray-50/80 px-4 py-2.5 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-slate-500 shrink-0" />
          <span className="font-mono text-[11px] sm:text-xs">
            <strong>Account total used</strong> ({formatBytes(driveTotalUsed)}) ={" "}
            <span className="text-teal-700 font-semibold">Personal Drive {formatBytes(personalBytes)}</span> +{" "}
            <span className="text-indigo-700 font-semibold">Pool chunks {formatBytes(poolUsed)}</span> +{" "}
            <span className="text-slate-700 font-semibold">Gmail &amp; Photos {formatBytes(otherGoogleBytes)}</span> +{" "}
            <span className="text-amber-700 font-semibold">Drive Trash {formatBytes(trashBytes)}</span>
          </span>
        </div>
        <span className="text-[11px] text-gray-500">
          Pool chunks live inside Google Drive
        </span>
      </div>
    </div>
  );
}
