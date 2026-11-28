import type { Metadata } from "next";
import Link from "next/link";
import {
  Scale,
  Shield,
  FileText,
  UserCheck,
  AlertOctagon,
  HardDrive,
  Cloud,
  Lock,
  Server,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Mail,
  ArrowLeft,
  CheckCircle2,
  Database,
  FileCheck,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Terms of Service | CloudDump",
  description:
    "Terms of Service for CloudDump distributed cloud storage platform, detailing user responsibilities, storage node pooling, Google Drive integration, limitations of liability, and data ownership.",
};

export default function TermsOfServicePage() {
  const lastUpdated = "November 14, 2026";

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shadow-xs">
              <Scale className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Terms of Service
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Last updated: {lastUpdated} · Effective immediately
              </p>
            </div>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-1.5 text-xs font-medium text-slate-600 bg-gray-50 hover:bg-gray-100 border border-gray-200/80 rounded-lg transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        <p className="text-sm leading-relaxed text-slate-600 mt-6">
          Welcome to <strong>CloudDump</strong>. These Terms of Service (&quot;Terms&quot;) govern your access to and use of the CloudDump distributed cloud storage application, websites, APIs, and associated services (collectively, the &quot;Service&quot;).
        </p>
        <p className="text-sm leading-relaxed text-slate-600 mt-3">
          Please read these Terms carefully before using CloudDump. By creating an account, connecting external storage providers (including Google Drive), uploading, managing, or downloading files, you agree to be bound by these Terms and our{" "}
          <Link
            href="/privacy"
            className="text-indigo-600 underline font-medium hover:text-indigo-800"
          >
            Privacy Policy
          </Link>
          . If you do not agree to these Terms, you may not use or access the Service.
        </p>

        {/* Quick Highlights Summary Box */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/70 text-xs text-slate-700">
            <strong className="block text-slate-900 font-semibold mb-1 flex items-center gap-1.5">
              <FileCheck className="h-3.5 w-3.5 text-indigo-600" /> Complete File Ownership
            </strong>
            You retain 100% ownership of your files. We do not claim rights or train AI models on your data.
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/70 text-xs text-slate-700">
            <strong className="block text-slate-900 font-semibold mb-1 flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-indigo-600" /> Distributed Architecture
            </strong>
            Files are sliced into chunks and striped across connected storage nodes (local, targets, Google Drive).
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/70 text-xs text-slate-700">
            <strong className="block text-slate-900 font-semibold mb-1 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Maintain Backups
            </strong>
            Service is provided &quot;AS IS&quot;. Users are responsible for keeping independent backups of critical files.
          </div>
        </div>
      </div>

      {/* Terms Sections */}
      <div className="space-y-6">
        {/* Section 1: Introduction */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <FileText className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              1. Introduction & Acceptance of Terms
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              CloudDump is a distributed, heterogeneous cloud storage platform designed to aggregate multiple storage targets—including local server disks, object storage volumes, and user-connected Google Drive accounts—into a single unified storage pool.
            </p>
            <p>
              These Terms constitute a legally binding agreement between you (whether as an individual or an entity) and CloudDump. By using, registering for, or interacting with CloudDump in any manner, you signify your full agreement to these Terms. If you are entering into these Terms on behalf of an organization, you represent that you have authority to bind that entity.
            </p>
          </div>
        </section>

        {/* Section 2: Account and Eligibility */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
              <UserCheck className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              2. Account Registration, Security & Eligibility
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>Eligibility:</strong> You must be at least 18 years of age, or the age of legal majority in your jurisdiction, to create an account or use CloudDump. By creating an account, you confirm that you meet this requirement.
            </p>
            <p>
              <strong>Account Information:</strong> You agree to provide true, accurate, and current information when registering an account. You are responsible for keeping your contact and login information up to date.
            </p>
            <p>
              <strong>Credential Protection:</strong> You are solely responsible for maintaining the confidentiality of your account credentials, including your email, password, and session tokens. All actions performed through your account are deemed to be authorized by you.
            </p>
            <p>
              <strong>Unauthorized Access:</strong> You agree to notify CloudDump immediately if you suspect or discover any unauthorized access, breach, or compromise of your account credentials or connected storage nodes.
            </p>
          </div>
        </section>

        {/* Section 3: Use of Service */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              3. Permitted and Prohibited Use
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>Permitted Use:</strong> You may use CloudDump solely for lawful purposes to store, organize, retrieve, and manage your files across your authorized storage pool.
            </p>
            <p className="font-medium text-slate-900 pt-1">
              Prohibited Activities: You agree not to engage in any of the following prohibited behaviors:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
              <li>
                <strong>Illegal Content:</strong> Uploading, storing, or transmitting any content that violates criminal laws, infringes copyright or trademarks, or contains child sexual abuse material (CSAM), non-consensual sexual content, terrorism, hate speech, or harassment.
              </li>
              <li>
                <strong>Malware & Exploits:</strong> Storing, transmitting, or deploying viruses, trojans, ransomware, spyware, backdoors, or malicious software designed to compromise or disrupt computing infrastructure.
              </li>
              <li>
                <strong>System Abuse & Attacks:</strong> Attempting to probe, scan, or exploit vulnerabilities; launching Denial of Service (DoS/DDoS) attacks; or placing unreasonable loads on CloudDump servers, storage nodes, or third-party APIs.
              </li>
              <li>
                <strong>Reverse Engineering & Scraping:</strong> Decompiling, reverse engineering, scraping, or attempting to extract proprietary algorithms or data from the Service without express written permission.
              </li>
              <li>
                <strong>Unauthorized Storage Sharing:</strong> Reselling, sub-licensing, or providing unauthorized public file-hosting access using CloudDump infrastructure or connected third-party accounts without permission.
              </li>
            </ul>
          </div>
        </section>

        {/* Section 4: File Uploads and Storage */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center">
              <Database className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              4. File Uploads & Distributed Storage Architecture
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              CloudDump employs a distributed storage model. Understanding how this architecture operates is essential for using the Service:
            </p>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
                <span>
                  <strong className="text-slate-900">Chunking &amp; Striping:</strong> Uploaded files are partitioned into discrete binary chunks (default 2 MB or configured chunk size). Rather than storing an entire file in one location, chunks are striped across the available online storage nodes in the pool.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
                <span>
                  <strong className="text-slate-900">Cryptographic Integrity:</strong> Each chunk is assigned a cryptographic SHA-256 hash checksum upon ingestion. During retrieval, hashes are verified to prevent data corruption or tampering.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
                <span>
                  <strong className="text-slate-900">Metadata Registry:</strong> Information about chunk locations, ordering, file names, sizes, and node assignments is tracked in the centralized PostgreSQL metadata repository.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 mt-2 shrink-0" />
                <span>
                  <strong className="text-slate-900">On-Demand Stream Reassembly:</strong> When you initiate a download, CloudDump fetches the necessary chunks from the respective storage nodes in real time and streams them to your browser as a complete file.
                </span>
              </li>
            </ul>
          </div>
        </section>

        {/* Section 5: Google Drive Integration */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <Cloud className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              5. Google Drive Integration & OAuth 2.0
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              CloudDump offers an optional integration with Google Drive via Google&apos;s official OAuth 2.0 protocol:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 text-xs sm:text-sm">
              <li>
                <strong>Scopes Requested:</strong> We request <code className="text-xs bg-gray-100 px-1 py-0.5 rounded border border-gray-200 text-indigo-700">drive.file</code> (to store encrypted chunk fragments within a dedicated CloudDump folder) and <code className="text-xs bg-gray-100 px-1 py-0.5 rounded border border-gray-200 text-indigo-700">drive</code> (to enable the in-app file browser for importing files into CloudDump).
              </li>
              <li>
                <strong>Third-Party Dependency:</strong> Google Drive is an external service operated by Google LLC. CloudDump is not responsible for Google Drive service outages, API rate limits, quota enforcement, account suspensions, or changes to Google&apos;s developer terms.
              </li>
              <li>
                <strong>Revocation of Access:</strong> You may disconnect Google Drive at any time through the{" "}
                <Link href="/nodes" className="text-indigo-600 underline font-medium">
                  Nodes & Storage
                </Link>{" "}
                settings or directly from your Google Account settings. If you revoke Google Drive access while file chunks reside on it, those chunks will immediately become inaccessible, preventing file reassembly.
              </li>
            </ul>
          </div>
        </section>

        {/* Section 6: Data Ownership and Privacy */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center">
              <Shield className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              6. Data Ownership & Privacy
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>You Own Your Content:</strong> You retain complete and exclusive ownership, rights, and title to all files, documents, and data you upload to CloudDump. CloudDump does not claim any intellectual property rights or ownership of your content.
            </p>
            <p>
              <strong>No Data Monetization or AI Training:</strong> We do not inspect, read, sell, monetize, or use your uploaded file data to train artificial intelligence or machine learning models. File payloads are processed as opaque binary byte streams solely to execute storage, chunking, retrieval, and deletion operations requested by you.
            </p>
            <p>
              <strong>Privacy Policy:</strong> Our collection, use, and handling of account information and OAuth credentials is governed by our{" "}
              <Link
                href="/privacy"
                className="text-indigo-600 underline font-medium hover:text-indigo-800"
              >
                Privacy Policy
              </Link>
              , which is incorporated into these Terms by reference.
            </p>
          </div>
        </section>

        {/* Section 7: Storage Limits */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <HardDrive className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              7. Storage Limits, Quotas & Allocation
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>Pool-Based Capacity:</strong> Total storage capacity in CloudDump is determined by the aggregated capacity of healthy, registered, and online storage nodes configured in your pool.
            </p>
            <p>
              <strong>Quota Restrictions:</strong> Uploads will fail or be rejected if the total file size exceeds the available free storage space across your active storage nodes. If an individual storage node reaches its capacity threshold, subsequent chunks will be routed only to nodes with sufficient free space.
            </p>
            <p>
              <strong>Operational Rate Limits:</strong> CloudDump reserves the right to enforce reasonable operational limits, including maximum individual file sizes, concurrent upload/download connection limits, and API request rate limits, to prevent resource starvation and preserve cluster stability.
            </p>
          </div>
        </section>

        {/* Section 8: Service Availability */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center">
              <Server className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              8. Service Availability & Node Failures
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>&quot;As Is&quot; Availability:</strong> The Service is provided on an &quot;AS IS&quot; and &quot;AS AVAILABLE&quot; basis. We do not guarantee uninterrupted, error-free, or continuous operation.
            </p>
            <p>
              <strong>Node Outages & Offline State:</strong> In a distributed storage environment, storage nodes may occasionally experience hardware failures, power outages, network disconnects, or operating system errors. If one or more nodes containing required chunk fragments are offline or unreachable when a download is requested, the download will be unable to complete until the offline nodes return to a healthy state.
            </p>
            <p>
              <strong>Maintenance:</strong> We reserve the right to perform scheduled and unscheduled maintenance, system upgrades, database migrations, and emergency security patches, which may result in temporary service interruptions.
            </p>
          </div>
        </section>

        {/* Section 9: Data Loss and Backups */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs border-l-4 border-l-amber-500">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              9. Data Loss, Backups & User Responsibility
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 text-amber-900 text-xs sm:text-sm">
              <strong className="font-semibold block mb-1">Important Data Safety Notice:</strong>
              CloudDump distributes and stripes chunks across storage targets, but it does NOT provide an archival replication SLA or guarantee against data loss. You are solely responsible for maintaining independent, secondary backups of all important files.
            </div>
            <p>
              <strong>No Backup Guarantees:</strong> While CloudDump utilizes SHA-256 chunk verification to identify transmission or storage errors, CloudDump cannot recover data if an underlying physical disk fails, a storage node is permanently formatted or decommissioned, or if an external cloud provider (such as Google Drive) deletes stored chunk files.
            </p>
            <p>
              <strong>Permanent Loss:</strong> In the event that a storage node suffers unrecoverable data loss and no duplicate chunk exists, any file that had chunks residing on that node will become incomplete and permanently unrecoverable. CloudDump expressly disclaims liability for any loss, corruption, or destruction of your files or data.
            </p>
          </div>
        </section>

        {/* Section 10: Suspension and Termination */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
              <AlertOctagon className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              10. Suspension and Termination
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              <strong>Termination by You:</strong> You may stop using CloudDump at any time. You may delete your files, disconnect your storage nodes, and request account termination.
            </p>
            <p>
              <strong>Suspension or Termination by Us:</strong> We reserve the right to immediately suspend or permanently terminate your account, access to the Service, or stored files without prior notice if:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-600 text-xs sm:text-sm">
              <li>You breach any provision of these Terms or our Privacy Policy.</li>
              <li>You engage in fraudulent, illegal, or abusive conduct.</li>
              <li>Your activity poses a security risk to CloudDump, other users, or third-party infrastructure.</li>
              <li>We are required to do so by applicable legal process, court order, or law enforcement authority.</li>
            </ul>
            <p>
              Upon termination, your right to access the Service will immediately cease, and remaining file metadata and chunks may be scheduled for permanent deletion.
            </p>
          </div>
        </section>

        {/* Section 11: Third-Party Services */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <ExternalLink className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              11. Third-Party Services & Integrations
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              The Service integrates with and relies on external third-party services, including Google APIs (Google Drive, Google OAuth), container hosting platforms, and edge networks.
            </p>
            <p>
              Your use of any third-party services in conjunction with CloudDump is subject to the respective terms and privacy policies of those providers. We have no control over third-party practices, uptime, or data policies, and we do not assume liability for any actions, failures, or omissions of third parties.
            </p>
          </div>
        </section>

        {/* Section 12: Disclaimer and Limitation of Liability */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center">
              <Scale className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              12. Disclaimer of Warranties & Limitation of Liability
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p className="uppercase text-xs font-semibold tracking-wider text-slate-500">
              Disclaimer of Warranties
            </p>
            <p className="text-xs sm:text-sm text-slate-600">
              TO THE MAXIMUM EXTENT PERMITTED UNDER APPLICABLE LAW, THE SERVICE IS PROVIDED ON AN &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; BASIS WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE. CLOUDDUMP EXPRESSLY DISCLAIMS ALL WARRANTIES, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, ACCURACY, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE TIMELY, SECURE, FREE FROM BUGS, OR UNINTERRUPTED.
            </p>
            <p className="uppercase text-xs font-semibold tracking-wider text-slate-500 pt-2">
              Limitation of Liability
            </p>
            <p className="text-xs sm:text-sm text-slate-600">
              TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, IN NO EVENT SHALL CLOUDDUMP, ITS OPERATORS, CONTRIBUTORS, AFFILIATES, OR LICENSORS BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES—INCLUDING DAMAGES FOR LOSS OF DATA, LOSS OF PROFITS, GOODWILL, WORK STOPPAGE, COMPUTER BREAKDOWN, OR UNAVAILABILITY OF STORAGE NODES—REGARDLESS OF THE THEORY OF LIABILITY (WHETHER IN CONTRACT, TORT, STRICT LIABILITY, OR OTHERWISE), EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.
            </p>
          </div>
        </section>

        {/* Section 13: Changes to Terms */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <RotateCcw className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              13. Changes to These Terms
            </h2>
          </div>
          <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
            <p>
              We reserve the right to revise, update, or modify these Terms from time to time to reflect modifications in our features, distributed architecture, legal requirements, or operational practices.
            </p>
            <p>
              When changes are made, we will update the &quot;Last updated&quot; date at the top of this page. Your continued use of CloudDump after revised Terms take effect constitutes your binding acceptance of the updated Terms. If you do not agree to the revised Terms, your sole remedy is to discontinue your use of CloudDump.
            </p>
          </div>
        </section>

        {/* Section 14: Contact Information */}
        <section className="bg-white border border-gray-200/80 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-9 w-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <Mail className="h-4.5 w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              14. Contact Information
            </h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-3">
            If you have any questions, feedback, or legal inquiries regarding these Terms of Service, please contact us:
          </p>
          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200/70 text-xs sm:text-sm space-y-2">
            <p className="text-slate-700">
              <strong>Project:</strong> CloudDump Distributed Storage
            </p>
            <p className="text-slate-700">
              <strong>Application URL:</strong>{" "}
              <a
                href="https://clouddump.antideploy.app"
                className="text-indigo-600 hover:underline"
              >
                https://clouddump.antideploy.app
              </a>
            </p>
            <p className="text-slate-700">
              <strong>General Support:</strong>{" "}
              <a
                href="mailto:support@clouddump.antideploy.app"
                className="text-indigo-600 hover:underline font-medium"
              >
                support@clouddump.antideploy.app
              </a>
            </p>
            <p className="text-slate-700">
              <strong>Privacy & Compliance:</strong>{" "}
              <a
                href="mailto:privacy@clouddump.antideploy.app"
                className="text-indigo-600 hover:underline font-medium"
              >
                privacy@clouddump.antideploy.app
              </a>
            </p>
            <p className="text-slate-700 pt-1">
              <strong>Related Documents:</strong>{" "}
              <Link
                href="/privacy"
                className="text-indigo-600 hover:underline font-medium"
              >
                CloudDump Privacy Policy
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
