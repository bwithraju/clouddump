"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Shield,
  HardDrive,
  Cpu,
  Layers,
  Cloud,
  CheckCircle2,
  FileText,
  Search,
  ExternalLink,
  Lock,
  Zap,
  Activity,
  FolderOpen,
  UploadCloud,
  Server,
  Database,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

export default function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-[#f8f9fb] font-sans antialiased text-slate-900 selection:bg-indigo-500/20 selection:text-indigo-900">
      {/* ------------------------------------------------------------- */}
      {/* A. Premium SaaS Navigation Bar */}
      {/* ------------------------------------------------------------- */}
      <header className="sticky top-0 z-40 w-full border-b border-gray-200/80 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 shadow-sm transition-transform group-hover:scale-105">
              <span className="absolute -top-1 -right-1 h-3 w-3 rounded-sm bg-purple-500 opacity-90" />
              <div className="h-3 w-3 rounded-xs bg-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              CloudDump
            </span>
          </Link>

          {/* Center Links */}
          <nav className="hidden md:flex items-center gap-8 text-xs font-semibold text-slate-600">
            <a
              href="#features"
              className="hover:text-slate-900 transition-colors"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 transition-colors"
            >
              How It Works
            </a>
            <a
              href="#technology"
              className="hover:text-slate-900 transition-colors"
            >
              Technology
            </a>
            <a
              href="#faq"
              className="hover:text-slate-900 transition-colors"
            >
              FAQ
            </a>
            <Link
              href="/privacy"
              className="hover:text-slate-900 transition-colors"
            >
              Privacy
            </Link>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all hover:shadow-indigo-500/10 cursor-pointer"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-gray-100 rounded-xl transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all hover:shadow-indigo-500/15 cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------------- */}
      {/* B. Hero Section */}
      {/* ------------------------------------------------------------- */}
      <section className="relative pt-20 pb-16 md:pt-28 md:pb-24 overflow-hidden">
        {/* Subtle decorative background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-gradient-to-tr from-indigo-100/60 to-purple-100/40 rounded-full blur-3xl -z-10 pointer-events-none" />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          {/* Top Pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-indigo-200/80 bg-indigo-50/70 text-indigo-700 text-xs font-medium shadow-2xs">
            <span className="flex h-1.5 w-1.5 rounded-full bg-indigo-600" />
            <span>Next-Generation Heterogeneous Storage Pooling</span>
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
            Your Files. <span className="text-indigo-600">Distributed.</span> Protected.
          </h1>

          {/* Supporting Text */}
          <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
            Experience a smarter way to store and manage your files. CloudDump distributes your data across multiple storage nodes, bringing distributed storage technology into a simple, accessible interface.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href={isAuthenticated ? "/dashboard" : "/signup"}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all hover:scale-[1.01] active:scale-[0.99]"
            >
              <span>{isAuthenticated ? "Enter Dashboard" : "Get Started Free"}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href="#features"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-slate-700 bg-white hover:bg-gray-50 border border-gray-200/80 rounded-xl shadow-2xs transition-all"
            >
              <span>Explore Features</span>
            </a>
          </div>

          {/* Trust points */}
          <div className="pt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              End-to-End Cryptographic Checksums
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Automated Dynamic Chunking
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Google Drive Cloud Integration
            </span>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Real Product Dashboard Preview (BacCloud Aesthetic) */}
        {/* ------------------------------------------------------------- */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 md:mt-16">
          <div className="relative rounded-2xl border border-gray-200/80 bg-white p-3 sm:p-5 shadow-xl shadow-indigo-500/5">
            {/* Mock Dashboard Window Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-400/80" />
                <span className="h-3 w-3 rounded-full bg-amber-400/80" />
                <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
                <span className="ml-2 text-xs font-semibold text-slate-500">
                  CloudDump Unified Pool Overview
                </span>
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Illustrative Demo · Sample Data
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/60">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Cluster Healthy
                </span>
              </div>
            </div>

            {/* Dashboard Inner Canvas */}
            <div className="pt-5 space-y-5">
              {/* Top Stat Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-gray-100 bg-[#f8f9fb] p-3.5 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Total Pool Capacity
                  </div>
                  <div className="text-lg font-bold text-slate-900">4.17 GB</div>
                  <div className="text-[10px] text-slate-400">4 Storage Targets</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-[#f8f9fb] p-3.5 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Active Storage Nodes
                  </div>
                  <div className="text-lg font-bold text-indigo-600">4 / 4 Online</div>
                  <div className="text-[10px] text-emerald-600 font-medium">100% Availability</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-[#f8f9fb] p-3.5 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Chunk Size
                  </div>
                  <div className="text-lg font-bold text-slate-900">2 MB Chunks</div>
                  <div className="text-[10px] text-slate-400">Deterministic Partitioning</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-[#f8f9fb] p-3.5 space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Replication Health
                  </div>
                  <div className="text-lg font-bold text-slate-900">Bit-Identical</div>
                  <div className="text-[10px] text-slate-400">SHA-256 Verifier</div>
                </div>
              </div>

              {/* BacCloud Storage Distribution Bar */}
              <div className="rounded-xl border border-gray-100 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Storage Allocation across Nodes
                  </span>
                  <span className="text-slate-500 font-medium">0.82 GB used of 4.17 GB</span>
                </div>
                {/* Visual Bar */}
                <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden flex">
                  <div className="h-full bg-indigo-600 w-[28%]" title="Google Drive 1 (Personal)" />
                  <div className="h-full bg-purple-500 w-[26%]" title="Google Drive 2 (Workspace)" />
                  <div className="h-full bg-blue-500 w-[22%]" title="Google Drive 3 (Archive)" />
                  <div className="h-full bg-emerald-500 w-[14%]" title="Google Drive 4 (Backup)" />
                </div>
                {/* Legend */}
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-indigo-600" />
                    <span>Drive Node 1 (Personal)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-purple-500" />
                    <span>Drive Node 2 (Workspace)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-500" />
                    <span>Drive Node 3 (Archive)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>Drive Node 4 (Backup)</span>
                  </div>
                </div>
              </div>

              {/* Sample Files Table */}
              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f8f9fb] text-slate-500 border-b border-gray-100">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">File Name</th>
                      <th className="py-2.5 px-4 font-semibold hidden sm:table-cell">Size</th>
                      <th className="py-2.5 px-4 font-semibold hidden md:table-cell">Chunks</th>
                      <th className="py-2.5 px-4 font-semibold">Distribution</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Integrity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50 text-slate-700 bg-white">
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900 flex items-center gap-2">
                        <div className="h-6 w-6 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <FileText className="h-3.5 w-3.5" />
                        </div>
                        <span>Engineering_Architecture_v2.pdf</span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 hidden sm:table-cell">12.4 MB</td>
                      <td className="py-3 px-4 text-slate-500 hidden md:table-cell">4 Chunks</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded-md">
                          Node 1, Node 2, GDrive
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          Verified SHA-256
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3 px-4 font-medium text-slate-900 flex items-center gap-2">
                        <div className="h-6 w-6 rounded-md bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                          <FileText className="h-3.5 w-3.5" />
                        </div>
                        <span>Dataset_Telemetry_2026.zip</span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 hidden sm:table-cell">48.2 MB</td>
                      <td className="py-3 px-4 text-slate-500 hidden md:table-cell">13 Chunks</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 bg-indigo-50/80 px-2 py-0.5 rounded-md">
                          Balanced 4 Nodes
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          Verified SHA-256
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* C. Features Section (Actual Existing Capabilities) */}
      {/* ------------------------------------------------------------- */}
      <section id="features" className="py-20 bg-white border-y border-gray-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Section Header */}
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Core Capabilities
            </h2>
            <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              Engineered for Distributed Resiliency
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every feature in CloudDump is built directly into our distributed storage pipeline, providing unified abstraction over physical and cloud storage.
            </p>
          </div>

          {/* 6 Core Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Feature 1 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shadow-2xs">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Distributed File Storage
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Files are not stored as single vulnerable monoliths. They are split into independent chunks and distributed across multiple independent Google Drive accounts into one secure virtual storage pool.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center shadow-2xs">
                <Cpu className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Intelligent Chunk Distribution
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Our chunk distributor calculates target allocation based on real-time available capacity across nodes, ensuring even wear and optimal storage pool utilization.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shadow-2xs">
                <HardDrive className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Multi-Node Storage Management
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Manage all physical nodes and remote providers from one central console. Inspect available and used capacities, health statuses, and chunk counts in real time.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shadow-2xs">
                <Cloud className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Google Drive Cloud Integration
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Connect your Google account via OAuth 2.0 to mount your Google Drive as a first-class storage node, browse remote assets, or seamlessly import files into the pool.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shadow-2xs">
                <Zap className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Resumable Chunked Ingestion
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Upload large files reliably with byte-range resumable chunk sessions. If your connection drops, CloudDump resumes exactly from the last verified chunk index.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="rounded-2xl border border-gray-200/80 bg-[#f8f9fb] p-6 space-y-3 hover:border-indigo-300 transition-colors">
              <div className="h-10 w-10 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shadow-2xs">
                <Activity className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Real-Time Node Monitoring
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Instant heartbeat probes and telemetry keep track of node liveness. Built-in node failure simulation and reconciliation tools verify cluster fault tolerance.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* D. How It Works (4-Step Workflow) */}
      {/* ------------------------------------------------------------- */}
      <section id="how-it-works" className="py-20 bg-[#f8f9fb]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Workflow
            </h2>
            <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              How CloudDump Works
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              From initial ingestion to complete reconstruction, files pass through a deterministic four-stage lifecycle.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Step 1 */}
            <div className="bg-white border border-gray-200/80 rounded-2xl p-6 space-y-3 relative shadow-xs">
              <span className="text-3xl font-extrabold text-indigo-600/30">
                01
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                1. Upload a File
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Stream files via our web interface or resumable REST API. CloudDump establishes an upload session and computes payload parameters.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-white border border-gray-200/80 rounded-2xl p-6 space-y-3 relative shadow-xs">
              <span className="text-3xl font-extrabold text-indigo-600/30">
                02
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                2. Divide into Chunks
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                The file is sliced into deterministic 2 MB blocks. Every individual chunk is stamped with a cryptographic SHA-256 checksum for verification.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-white border border-gray-200/80 rounded-2xl p-6 space-y-3 relative shadow-xs">
              <span className="text-3xl font-extrabold text-indigo-600/30">
                03
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                3. Distribute Chunks
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Chunks are concurrently written across active storage nodes and connected Google Drive targets using maximum-available allocation.
              </p>
            </div>

            {/* Step 4 */}
            <div className="bg-white border border-gray-200/80 rounded-2xl p-6 space-y-3 relative shadow-xs">
              <span className="text-3xl font-extrabold text-indigo-600/30">
                04
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                4. On-Demand Retrieval
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                When requested, CloudDump fetches chunk fragments in parallel, verifies checksums, and seamlessly streams back the complete original file.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* E. Infrastructure & Architecture Section */}
      {/* ------------------------------------------------------------- */}
      <section id="technology" className="py-20 bg-white border-t border-gray-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              System Architecture
            </h2>
            <p className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              Multi-Account Cloud Topology
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              CloudDump bridges multiple independent Google Drive accounts into one virtualized, resilient storage pool.
            </p>
          </div>

          <div className="bg-[#f8f9fb] border border-gray-200/80 rounded-2xl p-6 sm:p-8 space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Architecture Layer 1 */}
              <div className="bg-white border border-gray-200/80 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 uppercase tracking-wider">
                  <Database className="h-4 w-4" />
                  <span>Metadata Ledger</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">PostgreSQL Repository</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Stores file records, chunk manifests, replica topologies, and user authentication accounts with strict foreign key constraints.
                </p>
              </div>

              {/* Architecture Layer 2 */}
              <div className="bg-white border border-gray-200/80 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 uppercase tracking-wider">
                  <RefreshCw className="h-4 w-4" />
                  <span>Worker Orchestration</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">Redis Job Queue</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Asynchronous workers handle chunk replication, node reconciliation, and background integrity scrubbing tasks.
                </p>
              </div>

              {/* Architecture Layer 3 */}
              <div className="bg-white border border-gray-200/80 rounded-xl p-5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 uppercase tracking-wider">
                  <Shield className="h-4 w-4" />
                  <span>Security Perimeter</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">Session & OAuth Auth</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Secured with HTTP-only cookies, Bearer tokens, and Google OAuth 2.0 PKCE state verification protecting sensitive credentials.
                </p>
              </div>
            </div>

            {/* Storage Targets Box */}
            <div className="border-t border-gray-200/80 pt-6">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4 text-center">
                Supported Storage Targets
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="flex items-center gap-3 bg-white border border-gray-200/80 rounded-xl p-3 shadow-2xs">
                  <Cloud className="h-4 w-4 text-indigo-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Drive Node 1</div>
                    <div className="text-[10px] text-slate-400">Primary Account</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white border border-gray-200/80 rounded-xl p-3 shadow-2xs">
                  <Cloud className="h-4 w-4 text-purple-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Drive Node 2</div>
                    <div className="text-[10px] text-slate-400">Secondary Account</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white border border-gray-200/80 rounded-xl p-3 shadow-2xs">
                  <Cloud className="h-4 w-4 text-blue-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Drive Node 3</div>
                    <div className="text-[10px] text-slate-400">Backup Account</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white border border-gray-200/80 rounded-xl p-3 shadow-2xs">
                  <Cloud className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Drive Node N</div>
                    <div className="text-[10px] text-slate-400">Expandable Pool</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* F. Final Call to Action Section */}
      {/* ------------------------------------------------------------- */}
      <section className="py-20 bg-indigo-600 text-white relative overflow-hidden">
        {/* Subtle pattern */}
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Ready to experience distributed storage?
          </h2>
          <p className="max-w-xl mx-auto text-sm sm:text-base text-indigo-100 leading-relaxed">
            Create an account in seconds and pool your storage resources into a single resilient drive.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href={isAuthenticated ? "/dashboard" : "/signup"}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-indigo-900 bg-white hover:bg-indigo-50 rounded-xl shadow-md transition-all cursor-pointer"
            >
              <span>{isAuthenticated ? "Go to Dashboard" : "Create Your Free Account"}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* F2. Frequently Asked Questions */}
      {/* ------------------------------------------------------------- */}
      <section id="faq" className="py-20 bg-[#f8f9fb] border-t border-gray-200/70">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center space-y-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-slate-600">
              How CloudDump stores, chunks, and protects your files across Google Drive nodes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-left">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                How are my files split across nodes?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Every uploaded file is split into 2 MB chunks with SHA-256 verification and distributed across your connected Google Drive nodes.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                Does CloudDump read my personal Drive files?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                No. CloudDump stores its pool chunks inside a dedicated folder and only reads quota metadata (`drive.about.get`) to display your remaining free space accurately.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                What happens if an upload is interrupted?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Resumable upload sessions track every completed 2 MB chunk on the server and in your browser, so refreshing or losing Wi-Fi resumes from the last completed chunk.
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                Do I get replication with one Google Drive?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                With a single connected node, chunks are stored without cross-node replicas. Connect a second Google Drive node on the Nodes page to enable multi-node distribution.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* G. Clean SaaS Footer */}
      {/* ------------------------------------------------------------- */}
      <footer className="bg-white border-t border-gray-200/80 py-12 text-slate-600 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-gray-100">
            {/* Brand */}
            <div className="space-y-2">
              <Link href="/" className="flex items-center gap-2.5">
                <div className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 shadow-sm">
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-sm bg-purple-500 opacity-90" />
                  <div className="h-2.5 w-2.5 rounded-xs bg-white" />
                </div>
                <span className="text-base font-bold tracking-tight text-slate-900">
                  CloudDump
                </span>
              </Link>
              <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
                Distributed cloud storage pool combining multiple Google Drive accounts into one unified, redundant filesystem.
              </p>
            </div>

            {/* Quick Links */}
            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600">
              <Link href="/dashboard" className="hover:text-slate-900 transition-colors">
                Dashboard
              </Link>
              <Link href="/files" className="hover:text-slate-900 transition-colors">
                Files
              </Link>
              <Link href="/upload" className="hover:text-slate-900 transition-colors">
                Upload
              </Link>
              <Link href="/nodes" className="hover:text-slate-900 transition-colors">
                Nodes
              </Link>
              <Link href="/terms" className="hover:text-slate-900 transition-colors">
                Terms of Service
              </Link>
              <Link href="/privacy" className="hover:text-slate-900 transition-colors">
                Privacy Policy
              </Link>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-slate-500 text-[11px]">
            <div>
              © {new Date().getFullYear()} CloudDump Inc. All rights reserved.
            </div>
            <div className="flex items-center gap-4">
              <span>Status: Operational</span>
              <span>·</span>
              <Link href="/status" className="hover:underline">
                System Status
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
