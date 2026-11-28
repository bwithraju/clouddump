"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  User as UserIcon,
  Lock,
  HardDrive,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  ShieldCheck,
  Mail,
  Calendar,
} from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { useAuth } from "@/hooks/use-auth";
import { useNodes } from "@/hooks/use-nodes";
import { changePassword, disconnectNode } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/utils";
import Link from "next/link";

export default function SettingsPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { data: nodes = [], isLoading: nodesLoading, refetch: refetchNodes } = useNodes();

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [pwLoading, setPwLoading] = React.useState(false);
  const [pwError, setPwError] = React.useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = React.useState<string | null>(null);

  const [disconnectingId, setDisconnectingId] = React.useState<string | null>(null);
  const [nodeFeedback, setNodeFeedback] = React.useState<string | null>(null);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }

    setPwLoading(true);
    try {
      const res = await changePassword(currentPassword, newPassword);
      setPwSuccess(res.message || "Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPwError(err?.message || "Failed to update password.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleDisconnectNode = async (nodeId: string, label: string) => {
    setNodeFeedback(null);
    setDisconnectingId(nodeId);
    try {
      await disconnectNode(nodeId);
      await refetchNodes();
      setNodeFeedback(`Disconnected storage node "${label}".`);
    } catch (err: any) {
      setNodeFeedback(err?.message || "Failed to disconnect node.");
    } finally {
      setDisconnectingId(null);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <AppLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Account Settings</h1>
          <p className="text-xs text-gray-500 mt-1">
            Manage your profile, password, connected Google Drive storage nodes, and active session.
          </p>
        </div>

        {authLoading ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 flex items-center justify-center gap-2 text-xs text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading account settings...</span>
          </div>
        ) : !isAuthenticated || !user ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-amber-900">Sign in required</h2>
              <p className="text-xs text-amber-700 mt-1">
                Sign in to view your profile, update your password, or manage connected storage nodes.
              </p>
            </div>
            <Link
              href="/login?redirect=/settings"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Profile Card */}
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                    {user.name ? user.name.slice(0, 1).toUpperCase() : user.email.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Profile Information</h2>
                    <p className="text-[11px] text-gray-500">Your CloudDump account identity</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Authenticated
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-gray-500 font-medium">
                    <UserIcon className="h-3.5 w-3.5" />
                    <span>Display Name</span>
                  </div>
                  <p className="font-semibold text-slate-900">{user.name || "CloudDump User"}</p>
                </div>

                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-gray-500 font-medium">
                    <Mail className="h-3.5 w-3.5" />
                    <span>Email Address</span>
                  </div>
                  <p className="font-semibold text-slate-900 break-all">{user.email}</p>
                </div>

                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-gray-500 font-medium">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Member Since</span>
                  </div>
                  <p className="font-semibold text-slate-900">
                    {user.created_at ? formatDate(user.created_at) : "Active Session"}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 border border-gray-100 p-3 space-y-1">
                  <div className="text-gray-500 font-medium">Account ID</div>
                  <p className="font-mono text-[11px] text-slate-700 break-all">{user.id}</p>
                </div>
              </div>
            </section>

            {/* Change Password Card */}
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
                <Lock className="h-4 w-4 text-indigo-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
                  <p className="text-[11px] text-gray-500">
                    Update your local CloudDump password (leave current password blank if you registered with Google Sign-In)
                  </p>
                </div>
              </div>

              {pwError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{pwError}</span>
                </div>
              )}

              {pwSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{pwSuccess}</span>
                </div>
              )}

              <form onSubmit={handlePasswordSubmit} className="space-y-3 max-w-md">
                <div className="space-y-1">
                  <label htmlFor="current-password" className="block text-xs font-medium text-slate-700">
                    Current Password
                  </label>
                  <input
                    id="current-password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="new-password" className="block text-xs font-medium text-slate-700">
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="confirm-password" className="block text-xs font-medium text-slate-700">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full rounded-lg border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={pwLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Update Password</span>
                </button>
              </form>
            </section>

            {/* Connected Drive Nodes Card */}
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Connected Drive Nodes</h2>
                    <p className="text-[11px] text-gray-500">
                      Disconnect a storage node from your pool without deleting files already in Google Drive
                    </p>
                  </div>
                </div>
                <Link
                  href="/nodes"
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                >
                  Manage in Nodes →
                </Link>
              </div>

              {nodeFeedback && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  {nodeFeedback}
                </div>
              )}

              {nodesLoading ? (
                <div className="flex items-center gap-2 text-xs text-gray-500 py-3">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading connected nodes...</span>
                </div>
              ) : nodes.length === 0 ? (
                <p className="text-xs text-gray-500 py-2">
                  No Google Drive storage nodes connected yet.{" "}
                  <Link href="/nodes" className="text-indigo-600 font-medium hover:underline">
                    Connect a node
                  </Link>
                  .
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {nodes.map((node) => {
                    const label = node.account_email || node.name || node.id;
                    const poolBytes = node.pool_used_bytes ?? node.used_capacity ?? 0;
                    const quotaLimit = node.drive_limit_bytes ?? node.total_capacity ?? 0;
                    return (
                      <div
                        key={node.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {label}
                            </span>
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 uppercase">
                              {node.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Pool used: {formatBytes(poolBytes)}
                            {quotaLimit > 0 ? ` · Drive quota: ${formatBytes(quotaLimit)}` : ""}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={disconnectingId === node.id}
                          onClick={() => handleDisconnectNode(node.id, label)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 transition-colors cursor-pointer self-start sm:self-auto"
                        >
                          {disconnectingId === node.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>Disconnect Node</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Sign Out Card */}
            <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Sign Out</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  End your current CloudDump session on this browser.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </section>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
