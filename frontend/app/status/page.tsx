"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Database,
  Server,
  RefreshCw,
  ArrowLeft,
  Layers,
} from "lucide-react";

interface HealthData {
  status: string;
  service: string;
  version: string;
  timestamp: string;
}

interface ReadyData {
  status: string;
  checks?: Record<string, string>;
  timestamp: string;
}

export default function StatusPage() {
  const [health, setHealth] = React.useState<HealthData | null>(null);
  const [ready, setReady] = React.useState<ReadyData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadStatus = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, rRes] = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/ready", { cache: "no-store" }),
      ]);
      if (hRes.ok) {
        setHealth(await hRes.json());
      } else {
        setError(`Health endpoint returned HTTP ${hRes.status}`);
      }
      const rJson = await rRes.json().catch(() => null);
      if (rJson) setReady(rJson);
    } catch (err: any) {
      setError(err?.message || "Failed to reach backend status endpoints.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const isHealthy = health?.status === "healthy" && ready?.status === "ready";

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-slate-900">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </Link>
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">CloudDump System Status</h1>
                <p className="text-xs text-gray-500">
                  Live API liveness and infrastructure readiness checks
                </p>
              </div>
            </div>

            {loading ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
                Checking...
              </span>
            ) : isHealthy ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                All Systems Operational
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                Degraded / Unavailable
              </span>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <Server className="h-3.5 w-3.5 text-indigo-500" />
                <span>API Server</span>
              </div>
              <p className="text-sm font-bold text-slate-900 capitalize">
                {health?.status || (loading ? "Checking..." : "Unknown")}
              </p>
              <p className="text-[11px] text-gray-500">
                {health ? `${health.service} (${health.version})` : "—"}
              </p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <Database className="h-3.5 w-3.5 text-indigo-500" />
                <span>Database</span>
              </div>
              <p className="text-sm font-bold text-slate-900 capitalize">
                {ready?.checks?.database || (loading ? "Checking..." : "Unknown")}
              </p>
              <p className="text-[11px] text-gray-500">Metadata & session store</p>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <Layers className="h-3.5 w-3.5 text-indigo-500" />
                <span>Background Job Queue</span>
              </div>
              <p className="text-sm font-bold text-slate-900 capitalize">
                {ready?.checks?.job_queue || (loading ? "Checking..." : "Unknown")}
              </p>
              <p className="text-[11px] text-gray-500">Chunking & deletion workers</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 text-[11px] text-gray-500">
            <span>
              Last checked:{" "}
              {health?.timestamp ? new Date(health.timestamp).toLocaleString() : "—"}
            </span>
            <Link href="/dashboard" className="font-medium text-indigo-600 hover:underline">
              Open CloudDump Dashboard →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
