'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CloudUpload, Download, Eye, FileText, Search, Trash2, X } from 'lucide-react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { useTheme } from '@/context/ThemeContext';
import { deleteIntakeRecord, IntakeKind, IntakeRecord, readIntakeRecords } from '@/lib/admin/intake-local';
import { IntakeDetails } from './IntakeDetails';

const CONFIG: Record<IntakeKind, { title: string; columns: string[]; empty: string }> = {
  proposal: { title: 'Proposal Requests', columns: ['Private Entity / Business', 'Date / Time Submitted', 'Budget'], empty: 'No proposal requests yet.' },
  application: { title: 'Applications', columns: ['Last Name / Given Name', 'Department', 'Role', 'Date / Time Submitted'], empty: 'No applications yet.' },
  partnership: { title: 'Partner Applications', columns: ['Business / Registered Name', 'Specialty / Product Category', 'Date / Time Submitted'], empty: 'No partner applications yet.' },
};

function submittedAt(value: string) {
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function downloadRecord(record: IntakeRecord) {
  const blob = new Blob([JSON.stringify({ ...record, note: 'Prototype export: uploaded file contents are not stored in localStorage.' }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${record.folderName}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function IntakePage({ kind }: { kind: IntakeKind }) {
  const router = useRouter();
  const { user, isLoading } = useAdminAuth();
  const { isDarkMode } = useTheme();
  const [records, setRecords] = useState<IntakeRecord[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<IntakeRecord | null>(null);
  const [toDelete, setToDelete] = useState<IntakeRecord | null>(null);
  const config = CONFIG[kind];
  const allowed = user?.role === 'admin' || user?.role === 'superadmin';

  useEffect(() => {
    if (!isLoading && !allowed) router.replace('/admin/dashboard');
  }, [allowed, isLoading, router]);

  useEffect(() => {
    const refresh = () => setRecords(readIntakeRecords().filter(record => record.kind === kind));
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('intake-records-changed', refresh);
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('intake-records-changed', refresh); };
  }, [kind]);

  const visible = useMemo(() => records.filter(record =>
    [record.title, record.secondary, record.tertiary, record.folderName].join(' ').toLowerCase().includes(query.toLowerCase())
  ).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)), [records, query]);

  if (isLoading || !allowed) return null;

  const surface = isDarkMode ? 'bg-vintage-charcoal/70 border-white/10' : 'bg-white border-black/10 shadow-xs';
  return <div className="flex-1 min-h-screen">
    <AdminHeader title={config.title.toLowerCase()} breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: config.title }]} />
    <div className="max-w-7xl mx-auto w-full p-4 sm:p-8 space-y-5">
      <div className={`rounded-xl border p-5 ${surface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div><h1 className="text-xl font-semibold">{config.title}</h1><p className="text-caption opacity-60 mt-1">{records.length} local {records.length === 1 ? 'record' : 'records'} · This browser only</p></div>
          <label className="flex items-center gap-2 rounded-lg border border-current/20 px-3 py-2 text-caption min-w-0 sm:w-72">
            <Search size={16} className="shrink-0 opacity-50" /><input aria-label={`Search ${config.title}`} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records" className="bg-transparent outline-none w-full" />
          </label>
        </div>
      </div>
      <div className={`rounded-xl border overflow-hidden ${surface}`}>
        <div className="overflow-x-auto"><table className="w-full text-left text-caption min-w-[740px]">
          <thead className="bg-space-sparkle/10 text-space-sparkle"><tr>{config.columns.map(column => <th key={column} scope="col" className="px-4 py-3 font-semibold">{column}</th>)}<th scope="col" className="px-4 py-3 font-semibold">Action</th></tr></thead>
          <tbody className="divide-y divide-current/10">{visible.map(record => <tr key={record.id} className="hover:bg-space-sparkle/5">
            <td className="px-4 py-4 font-medium">{record.title || '—'}</td>
            {kind === 'proposal' ? <><td className="px-4 py-4 whitespace-nowrap">{submittedAt(record.submittedAt)}</td><td className="px-4 py-4">{record.secondary || '—'}</td></>
              : kind === 'application' ? <><td className="px-4 py-4">{record.secondary || '—'}</td><td className="px-4 py-4">{record.tertiary || '—'}</td><td className="px-4 py-4 whitespace-nowrap">{submittedAt(record.submittedAt)}</td></>
              : <><td className="px-4 py-4">{record.secondary || '—'}</td><td className="px-4 py-4 whitespace-nowrap">{submittedAt(record.submittedAt)}</td></>}
            <td className="px-4 py-4"><div className="flex items-center gap-1 whitespace-nowrap">
              <button onClick={() => setSelected(record)} className="p-2 rounded hover:bg-space-sparkle/10" title="View" aria-label={`View ${record.title}`}><Eye size={17} /></button>
              <button onClick={() => downloadRecord(record)} className="p-2 rounded hover:bg-space-sparkle/10" title="Download JSON" aria-label={`Download ${record.title}`}><Download size={17} /></button>
              <button onClick={() => setToDelete(record)} className="p-2 rounded hover:bg-red-500/10 text-red-500" title="Delete" aria-label={`Delete ${record.title}`}><Trash2 size={17} /></button>
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {visible.length === 0 && <div className="py-16 px-4 text-center opacity-60"><FileText size={30} className="mx-auto mb-3" /><p>{query ? 'No records match your search.' : config.empty}</p></div>}
      </div>
      <p className="text-micro opacity-60">Prototype: records and file names live in this browser’s localStorage. Download exports JSON only; file bytes and OneDrive sync are not available yet.</p>
    </div>

    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <section role="dialog" aria-modal="true" aria-label={`${config.title} details`} className={`relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border p-5 sm:p-7 ${isDarkMode ? 'bg-vintage-charcoal border-white/20' : 'bg-white border-black/10'}`}>
        <div className="flex items-start justify-between gap-4 border-b border-current/10 pb-4 mb-5"><div><h2 className="text-xl font-semibold">{selected.title}</h2><p className="text-caption opacity-60 mt-1">{submittedAt(selected.submittedAt)} · {selected.folderName}</p></div><button onClick={() => setSelected(null)} aria-label="Close details" className="p-2 rounded hover:bg-space-sparkle/10"><X size={20} /></button></div>
        <IntakeDetails key={selected.id} record={selected} />
        <div className="flex flex-wrap justify-end gap-2 mt-6"><button disabled title="Available after OneDrive integration" className="flex items-center gap-2 rounded-lg border border-current/20 px-4 py-2 text-caption opacity-50 cursor-not-allowed"><CloudUpload size={16} /> Sync to OneDrive</button><button onClick={() => downloadRecord(selected)} className="flex items-center gap-2 rounded-lg bg-space-sparkle text-white px-4 py-2 text-caption"><Download size={16} /> Download JSON</button></div>
      </section>
    </div>}
    <ConfirmModal isOpen={Boolean(toDelete)} title="Delete local record?" description={`Remove ${toDelete?.title || 'this record'} from this browser's localStorage?`} confirmLabel="Delete" onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete) deleteIntakeRecord(toDelete.id); setToDelete(null); }} />
  </div>;
}
