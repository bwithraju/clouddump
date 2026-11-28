"use client";

import * as React from "react";
import Link from "next/link";
import {
  Cloud,
  Plus,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  FolderOpen,
  AlertCircle,
  ExternalLink,
  Layers,
  Database,
  ShieldCheck,
  X,
  HardDrive,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { usePoolStats } from "@/hooks/use-nodes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes, formatDate, sortNodesDeterministically } from "@/lib/utils";
import { GDriveBrowserModal } from "@/components/gdrive-browser-modal";
import { StorageBreakdownCards } from "@/components/storage-breakdown";
import {
  fetchGoogleAuthURL,
  disconnectNode,
  checkNodeHealth,
  NodeStats,
} from "@/lib/api";

export default function StorageNodesPage() {
  const queryClient = useQueryClient();
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = usePoolStats();
  const nodes = React.useMemo(
    () => (stats?.nodes ? sortNodesDeterministically(stats.nodes) : undefined),
    [stats?.nodes]
  );
  const nodesLoading = statsLoading || !stats;

  const [addNodeModalOpen, setAddNodeModalOpen] = React.useState(false);
  const [connecting, setConnecting] = React.useState(false);
  const [checkingNodeId, setCheckingNodeId] = React.useState<string | null>(null);
  const [disconnectingNodeId, setDisconnectingNodeId] = React.useState<string | null>(null);
  const [selectedBrowseNode, setSelectedBrowseNode] = React.useState<{ id: string; email?: string } | null>(null);
  const [oauthBanner, setOauthBanner] = React.useState<{ type: "success" | "error"; message: string } | null>(null);
  const [confirmDisconnectNode, setConfirmDisconnectNode] = React.useState<NodeStats | null>(null);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const account = params.get("account");
      if (params.get("gdrive_node") === "connected" || params.get("gdrive") === "connected") {
        setOauthBanner({
          type: "success",
          message: account
            ? `Google Drive account (${account}) was successfully connected as a storage node!`
            : "Google Drive account was successfully connected as a storage node!",
        });
        queryClient.invalidateQueries({ queryKey: ["nodes"] });
        queryClient.invalidateQueries({ queryKey: ["nodes-stats"] });
        window.history.replaceState({}, "", window.location.pathname);
      } else if (params.get("gdrive_error")) {
        setOauthBanner({
          type: "error",
          message: `Google OAuth Authorization Failed: ${params.get("gdrive_error")}`,
        });
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, [queryClient]);

  const handleConnectGDrive = async () => {
    try {
      setConnecting(true);
      const res = await fetchGoogleAuthURL("consent select_account");
      if (!res.configured) {
        alert("Google OAuth is not configured on the backend. Please ensure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.");
        return;
      }
      window.location.href = res.auth_url;
    } catch (err: any) {
      alert(`OAuth Error: ${err.message || err}`);
    } finally {
      setConnecting(false);
    }
  };

  const handleCheckHealth = async (nodeId: string) => {
    try {
      setCheckingNodeId(nodeId);
      const res = await checkNodeHealth(nodeId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nodes"] }),
        queryClient.invalidateQueries({ queryKey: ["nodes-stats"] }),
      ]);
      if (!res.healthy) {
        alert(`Connection Check: Google Drive returned an error for this account. Reconnection may be required.`);
      }
    } catch (err: any) {
      alert(`Connection check failed: ${err.message || err}`);
    } finally {
      setCheckingNodeId(null);
    }
  };

  const handleDisconnect = async (node: NodeStats) => {
    try {
      setDisconnectingNodeId(node.id);
      await disconnectNode(node.id);
      setConfirmDisconnectNode(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["nodes"] }),
        queryClient.invalidateQueries({ queryKey: ["nodes-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["files"] }),
      ]);
    } catch (err: any) {
      alert(`Failed to disconnect storage node: ${err.message || err}`);
    } finally {
      setDisconnectingNodeId(null);
    }
  };

  const handleRefresh = async () => {
    await refetchStats();
  };

  const totalCap = stats?.total_capacity || 0;
  const usedCap = stats?.used_capacity || 0;
  const freeCap = stats?.available_capacity || Math.max(0, totalCap - usedCap);
  const usedPct = totalCap > 0 ? Math.min(100, Math.round((usedCap / totalCap) * 100)) : 0;
  const onlineCount = stats?.online_nodes || 0;
  const totalNodesCount = stats?.node_count || (nodes ? nodes.length : 0);
  const offlineNodesCount = stats?.offline_nodes || 0;

  return (
    <div className="space-y-7 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Cloud className="h-6 w-6 text-indigo-600 shrink-0" />
            <span>Storage Nodes</span>
          </h1>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl leading-relaxed">
            CloudDump uses Google Drive as its exclusive storage node architecture. Connect and manage multiple independent Google Drive accounts into a unified distributed storage pool.
          </p>
          <p className="text-[11px] text-slate-600 mt-2 max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 leading-relaxed">
            <strong className="font-semibold text-slate-800">Two Google identities:</strong> Your{" "}
            <strong className="font-semibold">CloudDump account</strong> (shown in the sidebar) identifies who owns this pool, while each{" "}
            <strong className="font-semibold">Drive node account</strong> (shown on each card below) is the Google Drive email providing storage quota. They can be the same Google account or different accounts.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            className="text-xs flex items-center gap-1.5 text-gray-600 hover:text-slate-900 border-gray-200 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
            <span>Refresh</span>
          </Button>
          <Button
            size="sm"
            onClick={() => setAddNodeModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs inline-flex flex-nowrap items-center gap-1.5 shadow-xs font-semibold px-4 h-9 whitespace-nowrap shrink-0 min-w-fit"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">Add New Node</span>
          </Button>
        </div>
      </div>

      {/* Notification Banner */}
      {oauthBanner && (
        <div
          className={`rounded-xl p-4 text-xs flex items-center justify-between gap-3 shadow-xs ${
            oauthBanner.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {oauthBanner.type === "success" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{oauthBanner.message}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setOauthBanner(null)}
            className="h-6 px-2 text-xs text-gray-500 hover:text-slate-900"
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Offline Alert Banner */}
      {offlineNodesCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex items-start gap-3 text-amber-900 shadow-xs text-xs">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-sm">
              {offlineNodesCount} Google Drive {offlineNodesCount === 1 ? "node is" : "nodes are"} currently disconnected
            </div>
            <p className="text-amber-800/90">
              One or more connected Google Drive accounts require re-authorization or are unreachable. Click &quot;Reconnect&quot; on the affected node to restore seamless distributed access.
            </p>
          </div>
        </div>
      )}

      {/* Separated Pool Usage vs Personal Drive Usage */}
      <StorageBreakdownCards stats={stats} isLoading={statsLoading} showFileBreakdownDefault />

      {/* Connected Nodes Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Connected Google Drive Nodes</h2>
            <p className="text-xs text-gray-500">
              Each connected Google Drive acts as an independent chunk storage node with isolated authentication.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAddNodeModalOpen(true)}
            className="text-xs flex items-center gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="whitespace-nowrap">Connect Another Drive</span>
          </Button>
        </div>

        {nodesLoading ? (
          <div className="rounded-xl border border-gray-200/80 bg-white p-12 text-center text-xs text-gray-400">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
            Loading connected Google Drive storage nodes...
          </div>
        ) : !nodes || nodes.length === 0 ? (
          /* Clean Empty State */
          <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-white p-12 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100">
              <Cloud className="h-7 w-7" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">No Storage Nodes Connected</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                CloudDump stores file chunks entirely across Google Drive accounts with zero local storage overhead. Connect your first Google account to establish your distributed storage node.
              </p>
            </div>
            <div>
              <Button
                onClick={() => setAddNodeModalOpen(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Connect Google Drive Node</span>
              </Button>
            </div>
          </div>
        ) : (
          /* Active Nodes Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {nodes.map((node) => {
              const usagePercent =
                node.total_capacity > 0
                  ? Math.min(100, Math.round((node.used_capacity / node.total_capacity) * 100))
                  : 0;
              const isOnline = node.status === "ONLINE";
              const isChecking = checkingNodeId === node.id;
              const email = node.account_email || (node.name.includes("@") ? node.name : "");

              return (
                <div
                  key={node.id}
                  className="rounded-xl border border-gray-200/80 bg-white p-5 shadow-xs hover:border-gray-300 transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    {/* Card Top: Email & Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
                          <Cloud className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-slate-900 truncate" title={email || node.name}>
                            {email || node.name}
                          </div>
                          <div className="text-[11px] text-gray-400 font-mono truncate">
                            ID: {node.id}
                          </div>
                        </div>
                      </div>
                      <Badge variant={isOnline ? "success" : "destructive"} className="shrink-0">
                        {isOnline ? "Online" : "Reconnect Required"}
                      </Badge>
                    </div>

                    {/* Separated Pool vs Personal Drive Bars */}
                    {(() => {
                      const limit = node.drive_limit_bytes ?? node.total_capacity;
                      const poolBytes = node.pool_used_bytes ?? 0;
                      const personalBytes = node.personal_used_bytes ?? 0;
                      const trashBytes = node.drive_trash_bytes ?? 0;
                      const otherGoogleBytes = node.drive_other_bytes ?? 0;
                      const freeBytes = node.drive_free_bytes ?? node.available_capacity;
                      const poolNodePct = limit > 0 ? Math.min(100, Math.round((poolBytes / limit) * 100)) : 0;
                      const personalNodePct = limit > 0 ? Math.min(100, Math.round((personalBytes / limit) * 100)) : 0;

                      return (
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <div className="flex justify-between text-[11px] text-indigo-700 font-medium mb-1">
                              <span>Pool chunks</span>
                              <span className="font-mono">{formatBytes(poolBytes)} ({poolNodePct}%)</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-50">
                              <div
                                style={{ width: `${poolNodePct}%` }}
                                className="h-full rounded-full bg-indigo-600"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between text-[11px] text-teal-700 font-medium mb-1">
                              <span>Personal Drive</span>
                              <span className="font-mono">{formatBytes(personalBytes)} ({personalNodePct}%)</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-teal-50">
                              <div
                                style={{ width: `${personalNodePct}%` }}
                                className="h-full rounded-full bg-teal-600"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[11px] text-gray-500 pt-0.5">
                            <span>Free: <strong className="text-emerald-700">{formatBytes(freeBytes)}</strong></span>
                            <span>Gmail/Photos: {formatBytes(otherGoogleBytes)}</span>
                            <span>Trash: {formatBytes(trashBytes)}</span>
                            <span className="text-slate-700 font-medium">Cap {formatBytes(limit)}</span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Chunks & Heartbeat Meta */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100 text-xs">
                      <div>
                        <div className="text-[10px] text-gray-400 uppercase font-semibold">Stored Chunks</div>
                        <div className="font-semibold text-slate-900 flex items-center gap-1 mt-0.5">
                          <Layers className="h-3.5 w-3.5 text-indigo-600" />
                          {`${node.chunks_count ?? 0} ${(node.chunks_count ?? 0) === 1 ? "chunk" : "chunks"}`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-gray-400 uppercase font-semibold">Last Checked</div>
                        <div className="text-gray-600 mt-0.5 text-[11px] truncate" title={node.last_health_check}>
                          {node.last_health_check ? formatDate(node.last_health_check) : "Live"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Node Actions Bar */}
                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isChecking}
                        onClick={() => handleCheckHealth(node.id)}
                        className="h-8 text-xs px-2.5 text-gray-600 hover:text-slate-900 border-gray-200"
                        title="Probe health and update available quota from Google Drive API"
                      >
                        <RefreshCw className={`h-3 w-3 mr-1 ${isChecking ? "animate-spin" : ""}`} />
                        {isChecking ? "Probing..." : "Check Status"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedBrowseNode({ id: node.id, email })}
                        className="h-8 text-xs px-2.5 text-indigo-600 hover:bg-indigo-50 border-indigo-100"
                        title="Browse files inside this Google Drive"
                      >
                        <FolderOpen className="h-3 w-3 mr-1" />
                        Browse
                      </Button>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmDisconnectNode(node)}
                      className="h-8 px-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                      title="Disconnect storage node"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Node Diagnostics Table */}
      {nodes && nodes.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Node Diagnostics &amp; Metrics</h2>
            <div className="text-xs text-gray-400">Live Drive API Telemetry</div>
          </div>
          <div className="rounded-xl border border-gray-200/80 bg-white shadow-xs overflow-hidden">
            <Table className="w-full">
              <TableHeader>
                <TableRow className="border-b border-gray-100 bg-gray-50/60 text-[11px]">
                  <TableHead className="px-2">Google Account</TableHead>
                  <TableHead className="px-2 hidden 2xl:table-cell">Node ID</TableHead>
                  <TableHead className="px-2 whitespace-nowrap">Status</TableHead>
                  <TableHead className="px-2 whitespace-nowrap hidden 2xl:table-cell">Quota</TableHead>
                  <TableHead className="px-2 whitespace-nowrap">Pool</TableHead>
                  <TableHead className="px-2 whitespace-nowrap">Personal</TableHead>
                  <TableHead className="px-2 whitespace-nowrap hidden 2xl:table-cell">Account Used</TableHead>
                  <TableHead className="px-2 whitespace-nowrap">Free</TableHead>
                  <TableHead className="px-2 whitespace-nowrap">Chunks</TableHead>
                  <TableHead className="px-2 whitespace-nowrap hidden lg:table-cell">Last Verified</TableHead>
                  <TableHead className="px-2 text-right whitespace-nowrap">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {nodes.map((node) => {
                  const isOnline = node.status === "ONLINE";
                  const isChecking = checkingNodeId === node.id;
                  const email = node.account_email || (node.name.includes("@") ? node.name : node.name);

                  return (
                    <TableRow key={node.id} className="hover:bg-gray-50/60 transition-colors text-[11px]">
                      <TableCell className="px-2 font-semibold text-slate-900 max-w-[150px] xl:max-w-[190px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Cloud className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                          <span className="truncate" title={email}>{email}</span>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 font-mono text-gray-500 text-[10px] hidden 2xl:table-cell max-w-[140px]">
                        <span className="truncate block" title={node.id}>{node.id}</span>
                      </TableCell>
                      <TableCell className="px-2 whitespace-nowrap">
                        <Badge variant={isOnline ? "success" : "destructive"}>
                          {isOnline ? "ONLINE" : "OFFLINE"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-2 font-mono text-slate-700 whitespace-nowrap hidden 2xl:table-cell">{formatBytes(node.drive_limit_bytes ?? node.total_capacity)}</TableCell>
                      <TableCell className="px-2 font-mono text-indigo-600 whitespace-nowrap">{formatBytes(node.pool_used_bytes ?? 0)}</TableCell>
                      <TableCell className="px-2 font-mono text-teal-700 whitespace-nowrap">{formatBytes(node.personal_used_bytes ?? 0)}</TableCell>
                      <TableCell className="px-2 font-mono text-slate-600 whitespace-nowrap hidden 2xl:table-cell">{formatBytes(node.drive_used_bytes ?? node.used_capacity)}</TableCell>
                      <TableCell className="px-2 font-mono text-emerald-600 whitespace-nowrap">{formatBytes(node.drive_free_bytes ?? node.available_capacity)}</TableCell>
                      <TableCell className="px-2 font-semibold text-slate-900 whitespace-nowrap">{node.chunks_count ?? 0}</TableCell>
                      <TableCell className="px-2 text-gray-400 whitespace-nowrap hidden lg:table-cell">
                        {node.last_health_check ? formatDate(node.last_health_check) : "Live"}
                      </TableCell>
                      <TableCell className="px-2 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isChecking}
                            onClick={() => handleCheckHealth(node.id)}
                            className="h-7 px-2 text-xs text-gray-600 hover:text-slate-900"
                          >
                            Check
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDisconnectNode(node)}
                            className="h-7 px-2 text-xs text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                          >
                            Disconnect
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Add New Node Modal */}
      {addNodeModalOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddNodeModalOpen(false);
          }}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl text-slate-900 space-y-5"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100">
                  <Cloud className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Connect Google Drive Node</h3>
                  <p className="text-xs text-gray-500">Add an independent storage node to your CloudDump pool</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddNodeModalOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:text-slate-700 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-xs text-gray-600 leading-relaxed">
              <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                How Google Drive storage nodes work:
              </div>
              <ul className="space-y-2 pl-1">
                <li className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0 mt-1.5" />
                  <span>
                    Each connected Google Drive account operates as a separate storage target with its own storage quota.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0 mt-1.5" />
                  <span>
                    Uploaded files are split into encrypted chunks and distributed across your connected Google Drives.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0 mt-1.5" />
                  <span>
                    You can connect multiple different Google accounts (personal, work, backup) independently.
                  </span>
                </li>
              </ul>
            </div>

            <div className="space-y-2 pt-1">
              <Button
                onClick={handleConnectGDrive}
                disabled={connecting}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 text-xs flex items-center justify-center gap-2 shadow-xs"
              >
                <Cloud className="h-4 w-4" />
                {connecting ? "Opening Google OAuth..." : "Connect Google Drive Account"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setAddNodeModalOpen(false)}
                className="w-full text-xs text-gray-500 hover:text-slate-800"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Disconnect Node Confirmation Dialog */}
      {confirmDisconnectNode && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDisconnectNode(null);
          }}
        >
          <div className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl text-slate-900 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 border border-rose-100">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Disconnect Storage Node?</h3>
                <p className="text-xs text-gray-500 font-mono">{confirmDisconnectNode.id}</p>
              </div>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Are you sure you want to disconnect <strong className="text-slate-900">{confirmDisconnectNode.account_email || confirmDisconnectNode.name}</strong>?
              {confirmDisconnectNode.chunks_count && confirmDisconnectNode.chunks_count > 0 ? (
                <span className="block mt-2 font-medium text-amber-700">
                  Warning: This node currently stores {confirmDisconnectNode.chunks_count} chunks. Removing it may make files stored on this node degraded unless replicas exist on other connected drives.
                </span>
              ) : null}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmDisconnectNode(null)}
                className="text-xs text-gray-600 border-gray-200"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={disconnectingNodeId === confirmDisconnectNode.id}
                onClick={() => handleDisconnect(confirmDisconnectNode)}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3"
              >
                {disconnectingNodeId === confirmDisconnectNode.id ? "Disconnecting..." : "Disconnect Node"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Google Drive Browser Modal (for browsing files on a specific Drive) */}
      <GDriveBrowserModal
        isOpen={Boolean(selectedBrowseNode)}
        onClose={() => setSelectedBrowseNode(null)}
        nodeId={selectedBrowseNode?.id}
        accountEmail={selectedBrowseNode?.email}
      />
    </div>
  );
}
