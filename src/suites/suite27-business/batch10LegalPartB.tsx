import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  checkContactVerificationStatus,
  makeLegalId,
  sortChronologicalEvents,
  summarizeLegalFees,
  type TimelineEventItem,
} from './batch10LegalEngines';
import {
  LegalDisclaimerBanner,
  type ContractRec,
  type EvidenceRec,
  type LegalCaseRec,
  type ObligationRec,
  type RenewalPlanRec,
} from './batch10LegalPartA';

// Records read by #975 Dashboard
interface CorrespondenceRec {
  id: string;
  kind: 'b10_correspondence';
  refNumber: string;
  sender: string;
  recipient: string;
  subject: string;
  date: string;
  method: string;
  attachment: string;
  status: string;
}

interface GovAppRec {
  id: string;
  kind: 'b10_gov_app';
  appType: string;
  authority: string;
  refNumber: string;
  submissionDate: string;
  status: string;
  nextAction: string;
  correspondenceRef: string;
  notes: string;
}

interface PublicContactRec {
  id: string;
  kind: 'b10_public_contact';
  authority: string;
  department: string;
  office: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  verifiedDate: string;
}

interface ComplaintRec {
  id: string;
  kind: 'b10_civic_complaint';
  complaintRef: string;
  authority: string;
  subject: string;
  dateSubmitted: string;
  description: string;
  evidenceRefs: string;
  status: string;
  followUps: Array<{at: string; note: string}>;
}

interface RtiRec {
  id: string;
  kind: 'b10_rti_request';
  authority: string;
  description: string;
  submissionDate: string;
  refNumber: string;
  userDeadline: string;
  status: string;
  appealNotes: string;
}

interface PublicNoticeRec {
  id: string;
  kind: 'b10_public_notice';
  title: string;
  authority: string;
  pubDate: string;
  expiryDate: string;
  sourceUrl: string;
  attachment: string;
  notes: string;
}

interface CivicChecklistRec {
  id: string;
  kind: 'b10_civic_checklist';
  appType: string;
  docName: string;
  required: boolean;
  status: 'Pending' | 'Prepared' | 'Submitted';
  authorityNotes: string;
  sourceUrl: string;
}

interface LegalFeeRec {
  id: string;
  kind: 'b10_legal_fee';
  matter: string;
  provider: string;
  description: string;
  amount: number;
  date: string;
  paymentStatus: 'Paid' | 'Pending' | 'Reimbursed' | 'Waived';
  receiptRef: string;
}

interface DisputeCommRec {
  id: string;
  kind: 'b10_dispute_comm';
  date: string;
  parties: string;
  method: string;
  summary: string;
  reference: string;
  supportingFile: string;
  followUpAction: string;
  loggedAt: string;
}

interface PersonalDocIndexRec {
  id: string;
  kind: 'b10_personal_doc_index';
  category: 'Agreements' | 'Property records' | 'Identity-related records' | 'Court documents' | 'Notices' | 'Declarations' | 'Other';
  title: string;
  location: string;
  expiryDate: string;
  attachmentName: string;
  notes: string;
}

// 964. TERMS AND CONDITIONS DRAFT ORGANISER
const TermsDraftOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sections, setSections] = useState([
    {name: 'Parties & Agreement Scope', text: 'These draft terms outline the arrangement between [Service Provider] and [Client/User].'},
    {name: 'Responsibilities', text: 'Both parties agree to provide accurate contact information and timely responses.'},
    {name: 'Payment Terms', text: 'Fees, billing schedule, and refund terms as mutually agreed in writing.'},
    {name: 'Cancellation Terms', text: 'Either party may cancel with written notice as agreed in the order schedule.'},
    {name: 'Dispute Handling', text: 'Initial informal resolution process prior to formal remedies.'},
    {name: 'Additional Custom Clauses', text: 'Add custom operational or scope notes here.'},
  ]);

  const exportMd = () => {
    const md = `# DRAFT TERMS AND CONDITIONS OUTLINE\n*(Draft outline only — does not constitute legal compliance)*\n\n` + sections.map((s, i) => `## ${i + 1}. ${s.name}\n${s.text}\n`).join('\n');
    downloadText(md, 'terms-draft-outline.md', 'text/markdown');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Organises editable outline sections only; never claims legal compliance or enforceability." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {sections.map((s, i) => (
            <div key={i} className="space-y-1">
              <input value={s.name} onChange={(e) => setSections((p) => p.map((x, idx) => idx === i ? {...x, name: e.target.value} : x))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
              <textarea value={s.text} onChange={(e) => setSections((p) => p.map((x, idx) => idx === i ? {...x, text: e.target.value} : x))} rows={2} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setSections((p) => [...p, {name: 'Custom Section', text: ''}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Add Section</button>
            <button type="button" onClick={exportMd} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Export Outline (.md)</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 965. OFFICIAL CORRESPONDENCE REGISTER
const CorrespondenceRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<CorrespondenceRec[]>([]);
  const [refNumber, setRefNumber] = useState('');
  const [sender, setSender] = useState('');
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('Registered Post');
  const [attachment, setAttachment] = useState('');
  const [status, setStatus] = useState('Sent');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    dbGetAll<CorrespondenceRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b10_correspondence')));
  }, []);

  const addItem = async () => {
    if (!subject.trim()) return;
    const rec: CorrespondenceRec = {id: makeLegalId('corr'), kind: 'b10_correspondence', refNumber, sender, recipient, subject: subject.trim(), date, method, attachment, status};
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setRefNumber(''); setSubject(''); setAttachment('');
  };

  const sorted = useMemo(() => sortChronologicalEvents(items, dir), [items, dir]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={refNumber} onChange={(e) => setRefNumber(e.target.value)} placeholder="Reference #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Sender" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Recipient" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Registered Post', 'Official Email', 'Portal Submission', 'Courier', 'In-Person Counter'].map((m) => <option key={m}>{m}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Sent', 'Delivered', 'Received', 'Awaiting Reply', 'Closed'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" onClick={addItem} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Correspondence</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold">Chronological Log ({sorted.length})</span>
            <button type="button" onClick={() => setDir((d) => d === 'asc' ? 'desc' : 'asc')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Sort: {dir === 'desc' ? 'Newest First' : 'Oldest First'}</button>
          </div>
          {sorted.map((c) => (
            <div key={c.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{c.date} · {c.subject} <span className="font-mono text-blue-600">{c.refNumber}</span></div>
                <div className="text-[11px] text-slate-500">{c.sender || '—'} → {c.recipient || '—'} · {c.method} · {c.status}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', c.id); setItems((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 966. GOVERNMENT APPLICATION TRACKER
const GovApplicationTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [apps, setApps] = useState<GovAppRec[]>([]);
  const [corrs, setCorrs] = useState<CorrespondenceRec[]>([]);
  const [appType, setAppType] = useState('');
  const [authority, setAuthority] = useState('');
  const [refNumber, setRefNumber] = useState('');
  const [subDate, setSubDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState('Submitted');
  const [nextAction, setNextAction] = useState('');
  const [corrRef, setCorrRef] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then((all) => {
      setApps(all.filter((x): x is GovAppRec => x.kind === 'b10_gov_app'));
      setCorrs(all.filter((x): x is CorrespondenceRec => x.kind === 'b10_correspondence'));
    });
  }, []);

  const addApp = async () => {
    if (!appType.trim()) return;
    const rec: GovAppRec = {id: makeLegalId('gov'), kind: 'b10_gov_app', appType: appType.trim(), authority: authority.trim(), refNumber: refNumber.trim(), submissionDate: subDate, status, nextAction: nextAction.trim(), correspondenceRef: corrRef, notes: notes.trim()};
    await dbPut('business', rec);
    setApps((p) => [rec, ...p]);
    setAppType(''); setRefNumber(''); setNextAction(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Tracks user-entered application statuses locally; does NOT connect to or retrieve live government portal status." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={appType} onChange={(e) => setAppType(e.target.value)} placeholder="Application type *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Authority / Department" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={refNumber} onChange={(e) => setRefNumber(e.target.value)} placeholder="Reference / Acknowledgement #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={subDate} onChange={(e) => setSubDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Draft', 'Submitted', 'In Review', 'Additional Docs Requested', 'Approved', 'Closed'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={corrRef} onChange={(e) => setCorrRef(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Link correspondence (#965)...</option>
            {corrs.map((c) => <option key={c.id} value={c.refNumber || c.subject}>{c.refNumber || c.date} — {c.subject}</option>)}
          </select>
          <input value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="Next action" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <button type="button" onClick={addApp} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Application</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {apps.map((a) => (
            <div key={a.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{a.appType} <span className="font-mono text-blue-600">{a.refNumber}</span></div>
                <div className="text-[11px] text-slate-500">{a.authority || '—'} · Submitted: {a.submissionDate} · Status: <strong>{a.status}</strong> {a.nextAction ? `· Next: ${a.nextAction}` : ''} {a.correspondenceRef ? `· Corr: ${a.correspondenceRef}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', a.id); setApps((p) => p.filter((x) => x.id !== a.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 967. PUBLIC SERVICE CONTACT DIRECTORY
const PublicContactDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contacts, setContacts] = useState<PublicContactRec[]>([]);
  const [authority, setAuthority] = useState('');
  const [dept, setDept] = useState('');
  const [office, setOffice] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [address, setAddress] = useState('');
  const [verifiedDate, setVerifiedDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    dbGetAll<PublicContactRec>('business').then((all) => setContacts(all.filter((x) => x.kind === 'b10_public_contact')));
  }, []);

  const addContact = async () => {
    if (!authority.trim()) return;
    const rec: PublicContactRec = {id: makeLegalId('pubc'), kind: 'b10_public_contact', authority: authority.trim(), department: dept, office, phone, email, website, address, verifiedDate};
    await dbPut('business', rec);
    setContacts((p) => [rec, ...p]);
    setAuthority(''); setDept(''); setOffice(''); setPhone(''); setEmail(''); setWebsite(''); setAddress('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Stores only user-entered public contacts and flags entries unverified or verified over 365 days ago." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Authority *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={dept} onChange={(e) => setDept(e.target.value)} placeholder="Department" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={office} onChange={(e) => setOffice(e.target.value)} placeholder="Office" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Verified Website URL" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-1">
            <input type="date" value={verifiedDate} onChange={(e) => setVerifiedDate(e.target.value)} title="Source verification date" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={addContact} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {contacts.map((c) => {
            const chk = checkContactVerificationStatus(c.verifiedDate);
            return (
              <div key={c.id} className="p-3.5 flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold">{c.authority} {c.department ? `· ${c.department}` : ''} <span className={`ml-1 font-mono text-[11px] ${chk.status === 'Recently Verified' ? 'text-emerald-600' : 'text-amber-600'}`}>[{chk.status}]</span></div>
                  <div className="text-[11px] text-slate-500">{c.phone || '—'} · {c.email || '—'} · {c.website || '—'} · Verified: {c.verifiedDate || 'Never'}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); setContacts((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 968. CIVIC COMPLAINT REGISTER
const CivicComplaintTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ComplaintRec[]>([]);
  const [refNum, setRefNum] = useState('');
  const [authority, setAuthority] = useState('');
  const [subject, setSubject] = useState('');
  const [dateSub, setDateSub] = useState(() => new Date().toISOString().slice(0, 10));
  const [desc, setDesc] = useState('');
  const [evRefs, setEvRefs] = useState('');
  const [status, setStatus] = useState('Submitted');
  const [followText, setFollowText] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<ComplaintRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b10_civic_complaint')));
  }, []);

  const addComplaint = async () => {
    if (!subject.trim()) return;
    const rec: ComplaintRec = {id: makeLegalId('cmp'), kind: 'b10_civic_complaint', complaintRef: refNum, authority, subject: subject.trim(), dateSubmitted: dateSub, description: desc, evidenceRefs: evRefs, status, followUps: []};
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setRefNum(''); setSubject(''); setDesc(''); setEvRefs('');
  };

  const addFollowUp = async (rec: ComplaintRec) => {
    const txt = (followText[rec.id] || '').trim();
    if (!txt) return;
    const updated: ComplaintRec = {...rec, followUps: [{at: new Date().toISOString().slice(0, 10), note: txt}, ...rec.followUps]};
    await dbPut('business', updated);
    setItems((p) => p.map((x) => x.id === rec.id ? updated : x));
    setFollowText((p) => ({...p, [rec.id]: ''}));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={refNum} onChange={(e) => setRefNum(e.target.value)} placeholder="Complaint Ref #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Authority / Organisation" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dateSub} onChange={(e) => setDateSub(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Complaint Subject *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Submitted', 'Acknowledged', 'Follow-Up Sent', 'Escalated', 'Resolved'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <input value={evRefs} onChange={(e) => setEvRefs(e.target.value)} placeholder="Evidence references" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Summary description" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <div className="flex gap-2 sm:col-span-3">
            <button type="button" onClick={addComplaint} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Record Complaint</button>
            <button type="button" onClick={() => downloadText(['Ref,Authority,Subject,Date,Status,FollowUps', ...items.map((i) => `"${i.complaintRef}","${i.authority}","${i.subject}",${i.dateSubmitted},${i.status},${i.followUps.length}`)].join('\n'), 'civic-complaints.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="space-y-3">
          {items.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between">
                <div><strong>{c.subject}</strong> <span className="font-mono text-blue-600">{c.complaintRef}</span> · {c.authority} · {c.status}</div>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); setItems((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
              </div>
              <div className="flex gap-2">
                <input value={followText[c.id] || ''} onChange={(e) => setFollowText((p) => ({...p, [c.id]: e.target.value}))} placeholder="Add follow-up entry..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="button" onClick={() => addFollowUp(c)} className="px-3 h-8 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Log Follow-Up</button>
              </div>
              {c.followUps.map((f, idx) => <div key={idx} className="font-mono text-[11px] text-slate-500">[{f.at}] {f.note}</div>)}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 969. RIGHT-TO-INFORMATION REQUEST ORGANISER
const RtiOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<RtiRec[]>([]);
  const [authority, setAuthority] = useState('');
  const [desc, setDesc] = useState('');
  const [subDate, setSubDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [refNum, setRefNum] = useState('');
  const [userDeadline, setUserDeadline] = useState('');
  const [status, setStatus] = useState('Submitted');
  const [appealNotes, setAppealNotes] = useState('');

  useEffect(() => {
    dbGetAll<RtiRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b10_rti_request')));
  }, []);

  const addItem = async () => {
    if (!authority.trim() || !desc.trim()) return;
    const rec: RtiRec = {id: makeLegalId('rti'), kind: 'b10_rti_request', authority: authority.trim(), description: desc.trim(), submissionDate: subDate, refNumber: refNum.trim(), userDeadline, status, appealNotes};
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setAuthority(''); setDesc(''); setRefNum(''); setAppealNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Deadlines are strictly user-entered; statutory RTI/FOI response windows differ by country, state, and exemption type." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Public authority *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={refNum} onChange={(e) => setRefNum(e.target.value)} placeholder="Request Ref #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Submitted', 'Transferred', 'Partial Reply', 'Answered', 'First Appeal', 'Second Appeal'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <label>Submission Date<input type="date" value={subDate} onChange={(e) => setSubDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>User-Entered Response Deadline<input type="date" value={userDeadline} onChange={(e) => setUserDeadline(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <input value={appealNotes} onChange={(e) => setAppealNotes(e.target.value)} placeholder="Appeal notes" className="h-9 px-2.5 mt-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Information sought *" className="p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-3" />
          <button type="button" onClick={addItem} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold justify-self-start">Save RTI / FOI Request</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((r) => (
            <div key={r.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{r.authority} <span className="font-mono text-blue-600">{r.refNumber}</span> · {r.status}</div>
                <div>{r.description}</div>
                <div className="text-[11px] font-mono text-slate-500">Submitted: {r.submissionDate} · User deadline: {r.userDeadline || 'Not entered'}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setItems((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 970. PUBLIC NOTICE ARCHIVE
const PublicNoticeArchiveTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [notices, setNotices] = useState<PublicNoticeRec[]>([]);
  const [title, setTitle] = useState('');
  const [authority, setAuthority] = useState('');
  const [pubDate, setPubDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [attachment, setAttachment] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<PublicNoticeRec>('business').then((all) => setNotices(all.filter((x) => x.kind === 'b10_public_notice')));
  }, []);

  const addNotice = async () => {
    if (!title.trim()) return;
    const rec: PublicNoticeRec = {id: makeLegalId('not'), kind: 'b10_public_notice', title: title.trim(), authority, pubDate, expiryDate, sourceUrl, attachment, notes};
    await dbPut('business', rec);
    setNotices((p) => [rec, ...p]);
    setTitle(''); setSourceUrl(''); setAttachment(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Archived notices are point-in-time local snapshots only; verify directly with the issuing authority before relying on currency." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notice title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Issuing authority" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Source URL" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Publication Date<input type="date" value={pubDate} onChange={(e) => setPubDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Expiry Date<input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="h-9 px-2.5 mt-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2 sm:col-span-3">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer">Attach File Name<input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAttachment(f.name); }} /></label>
            <button type="button" onClick={addNotice} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold ml-auto">Archive Notice</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {notices.map((n) => (
            <div key={n.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{n.title} <span className="text-[11px] font-normal text-amber-600">(Snapshot — verify current status)</span></div>
                <div className="text-[11px] text-slate-500">{n.authority || '—'} · Published: {n.pubDate || '—'} · Expires: {n.expiryDate || '—'} {n.attachment ? `· File: ${n.attachment}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', n.id); setNotices((p) => p.filter((x) => x.id !== n.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 971. CIVIC DOCUMENT CHECKLIST
const CivicChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<CivicChecklistRec[]>([]);
  const [appType, setAppType] = useState('');
  const [docName, setDocName] = useState('');
  const [required, setRequired] = useState(true);
  const [authorityNotes, setAuthorityNotes] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  useEffect(() => {
    dbGetAll<CivicChecklistRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b10_civic_checklist')));
  }, []);

  const addItem = async () => {
    if (!appType.trim() || !docName.trim()) return;
    const rec: CivicChecklistRec = {id: makeLegalId('cchk'), kind: 'b10_civic_checklist', appType: appType.trim(), docName: docName.trim(), required, status: 'Pending', authorityNotes, sourceUrl};
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setDocName(''); setAuthorityNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="All document requirements are strictly user-entered or sourced from official instructions you verify directly." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={appType} onChange={(e) => setAppType(e.target.value)} placeholder="Application type *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Document item *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label className="flex items-center gap-2 h-9 px-2"><input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />Required document</label>
          <input value={authorityNotes} onChange={(e) => setAuthorityNotes(e.target.value)} placeholder="Authority notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Verified official link" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addItem} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Document Requirement</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it) => (
            <div key={it.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{it.appType}: {it.docName} <span className="font-mono text-[11px] text-slate-500">({it.required ? 'Required' : 'Optional'})</span></div>
                <div className="text-[11px] text-slate-500">{it.authorityNotes || 'No authority note'} {it.sourceUrl ? `· ${it.sourceUrl}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={it.status} onChange={async (e) => { const next = {...it, status: e.target.value as CivicChecklistRec['status']}; await dbPut('business', next); setItems((p) => p.map((x) => x.id === it.id ? next : x)); }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Pending', 'Prepared', 'Submitted'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600">Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 972. LEGAL FEE RECORD TRACKER
const LegalFeeTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fees, setFees] = useState<LegalFeeRec[]>([]);
  const [matter, setMatter] = useState('');
  const [provider, setProvider] = useState('');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payStatus, setPayStatus] = useState<LegalFeeRec['paymentStatus']>('Paid');
  const [receipt, setReceipt] = useState('');

  useEffect(() => {
    dbGetAll<LegalFeeRec>('business').then((all) => setFees(all.filter((x) => x.kind === 'b10_legal_fee')));
  }, []);

  const summary = useMemo(() => summarizeLegalFees(fees), [fees]);

  const addFee = async () => {
    const amt = Number(amount);
    if (!matter.trim() || !Number.isFinite(amt) || amt < 0) return;
    const rec: LegalFeeRec = {id: makeLegalId('lfee'), kind: 'b10_legal_fee', matter: matter.trim(), provider, description: desc, amount: amt, date, paymentStatus: payStatus, receiptRef: receipt};
    await dbPut('business', rec);
    setFees((p) => [rec, ...p]);
    setDesc(''); setAmount(''); setReceipt('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Personal fee bookkeeping log only; does not recommend or estimate legal or statutory fees." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={matter} onChange={(e) => setMatter(e.target.value)} placeholder="Matter *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Service provider / Clerk" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Fee description" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={payStatus} onChange={(e) => setPayStatus(e.target.value as LegalFeeRec['paymentStatus'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Paid', 'Pending', 'Reimbursed', 'Waived'].map((s) => <option key={s}>{s}</option>)}
          </select>
          <input value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="Receipt reference" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addFee} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Record Fee</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-mono flex flex-wrap gap-4">
            <span>Total Recorded: <strong>{summary.total.toFixed(2)}</strong></span>
            <span>Paid / Reimbursed: <strong>{summary.paid.toFixed(2)}</strong></span>
            <span>Pending: <strong>{summary.pending.toFixed(2)}</strong></span>
          </div>
          {fees.map((f) => (
            <div key={f.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div><strong>{f.matter}</strong> · {f.description || 'Fee'} ({f.provider || '—'}) · <span className="font-mono">{f.amount.toFixed(2)} [{f.paymentStatus}]</span> · Receipt: {f.receiptRef || '—'}</div>
              <button type="button" onClick={async () => { await dbDelete('business', f.id); setFees((p) => p.filter((x) => x.id !== f.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 973. DISPUTE COMMUNICATION LOG
const DisputeCommunicationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<DisputeCommRec[]>([]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [parties, setParties] = useState('');
  const [method, setMethod] = useState('Email');
  const [summary, setSummary] = useState('');
  const [reference, setReference] = useState('');
  const [supportingFile, setSupportingFile] = useState('');
  const [followUp, setFollowUp] = useState('');

  useEffect(() => {
    dbGetAll<DisputeCommRec>('business').then((all) => setLogs(sortChronologicalEvents(all.filter((x) => x.kind === 'b10_dispute_comm'), 'desc')));
  }, []);

  const addLog = async () => {
    if (!parties.trim() || !summary.trim()) return;
    const rec: DisputeCommRec = {id: makeLegalId('dcom'), kind: 'b10_dispute_comm', date, parties: parties.trim(), method, summary: summary.trim(), reference: reference.trim(), supportingFile: supportingFile.trim(), followUpAction: followUp.trim(), loggedAt: new Date().toISOString()};
    await dbPut('business', rec);
    setLogs((p) => [rec, ...p]);
    setSummary(''); setReference(''); setSupportingFile(''); setFollowUp('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Recorded communication entries are append-only/read-only once saved so original records remain unchanged." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={parties} onChange={(e) => setParties(e.target.value)} placeholder="Parties *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Email', 'Phone Call', 'Registered Letter', 'In-Person Meeting', 'Mediator Message'].map((m) => <option key={m}>{m}</option>)}
          </select>
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={supportingFile} onChange={(e) => setSupportingFile(e.target.value)} placeholder="Supporting file reference" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Follow-up action" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} placeholder="Communication summary *" className="p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-3" />
          <div className="flex gap-2 sm:col-span-3">
            <button type="button" onClick={addLog} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Append Immutable Log Entry</button>
            <button type="button" onClick={() => downloadText(['Date,Parties,Method,Reference,FollowUp,Summary', ...logs.map((l) => `${l.date},"${l.parties}",${l.method},"${l.reference}","${l.followUpAction}","${l.summary}"`)].join('\n'), 'dispute-communications.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.map((l) => (
            <div key={l.id} className="p-3.5 space-y-0.5">
              <div className="font-bold">{l.date} · {l.parties} ({l.method}) <span className="font-mono text-blue-600">{l.reference}</span></div>
              <div>{l.summary}</div>
              <div className="text-[11px] text-slate-500">File: {l.supportingFile || '—'} · Follow-up: {l.followUpAction || 'None'} · Logged: {l.loggedAt.slice(0, 16)}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 974. PERSONAL LEGAL DOCUMENT INDEX
const PersonalDocIndexTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<PersonalDocIndexRec[]>([]);
  const [cat, setCat] = useState<PersonalDocIndexRec['category']>('Agreements');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [expiry, setExpiry] = useState('');
  const [attach, setAttach] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<PersonalDocIndexRec>('business').then((all) => setDocs(all.filter((x) => x.kind === 'b10_personal_doc_index')));
  }, []);

  const addDoc = async () => {
    if (!title.trim()) return;
    const rec: PersonalDocIndexRec = {id: makeLegalId('pdoc'), kind: 'b10_personal_doc_index', category: cat, title: title.trim(), location: location.trim(), expiryDate: expiry, attachmentName: attach, notes};
    await dbPut('business', rec);
    setDocs((p) => [rec, ...p]);
    setTitle(''); setLocation(''); setExpiry(''); setAttach(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={cat} onChange={(e) => setCat(e.target.value as PersonalDocIndexRec['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Agreements', 'Property records', 'Identity-related records', 'Court documents', 'Notices', 'Declarations', 'Other'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Physical / Encrypted storage location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label>Expiry Date (Optional)<input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="h-9 px-2.5 mt-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2 mt-5">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer flex items-center">Attach Name<input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAttach(f.name); }} /></label>
            <button type="button" onClick={addDoc} className="flex-1 h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add to Index</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {docs.map((d) => (
            <div key={d.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">[{d.category}] {d.title}</div>
                <div className="text-[11px] text-slate-500">Location: {d.location || '—'} · Expiry: {d.expiryDate || 'None'} {d.attachmentName ? `· Attachment: ${d.attachmentName}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', d.id); setDocs((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 975. LEGAL AND CIVIC ADMINISTRATION DASHBOARD
const LegalCivicDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [records, setRecords] = useState<Array<{id: string; kind?: string}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then(setRecords);
  }, []);

  const byKind = useMemo(() => {
    const cases = records.filter((x): x is LegalCaseRec => x.kind === 'b10_legal_case');
    const timelines = records.filter((x): x is TimelineEventItem => x.kind === 'b10_legal_timeline');
    const evidence = records.filter((x): x is EvidenceRec => x.kind === 'b10_evidence_item');
    const renewals = records.filter((x): x is RenewalPlanRec => x.kind === 'b10_contract_renewal');
    const obligations = records.filter((x): x is ObligationRec => x.kind === 'b10_contract_obligation');
    const apps = records.filter((x): x is GovAppRec => x.kind === 'b10_gov_app');
    const complaints = records.filter((x): x is ComplaintRec => x.kind === 'b10_civic_complaint');
    const corrs = records.filter((x): x is CorrespondenceRec => x.kind === 'b10_correspondence');
    const docIdx = records.filter((x): x is PersonalDocIndexRec => x.kind === 'b10_personal_doc_index');
    const disputeFollowUps = records
      .filter((x): x is DisputeCommRec => x.kind === 'b10_dispute_comm')
      .filter((x) => Boolean(x.followUpAction));
    const expiringDocs = docIdx.filter((d) => Boolean(d.expiryDate));
    return {cases, timelines, evidence, renewals, obligations, apps, complaints, corrs, docIdx, expiringDocs, disputeFollowUps};
  }, [records]);

  const cards = [
    {label: 'Case Records', count: byKind.cases.length, toolId: 'b10-951-legal-case-record-organiser'},
    {label: 'Timeline Events', count: byKind.timelines.length, toolId: 'b10-952-case-timeline-builder'},
    {label: 'Evidence Items', count: byKind.evidence.length, toolId: 'b10-954-evidence-register'},
    {label: 'Contract Renewals', count: byKind.renewals.length, toolId: 'b10-960-contract-renewal-planner'},
    {label: 'Open Obligations', count: byKind.obligations.filter((o) => o.status !== 'Completed').length, toolId: 'b10-959-contract-obligation-tracker'},
    {label: 'Gov Applications', count: byKind.apps.length, toolId: 'b10-966-government-application-tracker'},
    {label: 'Civic Complaints', count: byKind.complaints.length, toolId: 'b10-968-civic-complaint-register'},
    {label: 'Correspondence', count: byKind.corrs.length, toolId: 'b10-965-official-correspondence-register'},
    {label: 'Indexed Documents', count: byKind.docIdx.length, toolId: 'b10-974-personal-legal-document-index'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Aggregates live local records from tools #951–#974 stored exclusively in your browser IndexedDB." />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {cards.map((c) => (
            <button
              key={c.toolId}
              type="button"
              onClick={() => onOpenTool?.(c.toolId)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-500 transition-colors"
            >
              <div className="text-slate-500">{c.label}</div>
              <div className="text-2xl font-bold font-mono mt-1">{c.count}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold">Upcoming Renewals &amp; Document Expiries</div>
            {byKind.renewals.length === 0 && byKind.expiringDocs.length === 0 && <p className="text-slate-500">No upcoming contract renewals or document expiry dates recorded yet.</p>}
            {byKind.renewals.map((r) => <div key={r.id} className="font-mono text-[11px]">Renewal: <strong>{r.contractTitle}</strong> · Reminder {r.reminderDate} ({r.status})</div>)}
            {byKind.expiringDocs.map((d) => <div key={d.id} className="font-mono text-[11px]">Doc Expiry: <strong>{d.title}</strong> · {d.expiryDate}</div>)}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold">Follow-Up Actions Queue</div>
            {byKind.obligations.filter((o) => o.status !== 'Completed').map((o) => <div key={o.id} className="font-mono text-[11px]">Obligation due {o.dueDate}: {o.obligation}</div>)}
            {byKind.apps.filter((a) => a.nextAction).map((a) => <div key={a.id} className="font-mono text-[11px]">Gov App ({a.appType}): {a.nextAction}</div>)}
            {byKind.disputeFollowUps.map((d) => <div key={d.id} className="font-mono text-[11px]">Dispute Follow-Up ({d.parties}): {d.followUpAction}</div>)}
            {byKind.obligations.length === 0 && byKind.apps.length === 0 && byKind.disputeFollowUps.length === 0 && <p className="text-slate-500">No pending follow-up actions recorded.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch10LegalPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b10-964': return <TermsDraftOrganiserTool {...props} />;
    case 'b10-965': return <CorrespondenceRegisterTool {...props} />;
    case 'b10-966': return <GovApplicationTrackerTool {...props} />;
    case 'b10-967': return <PublicContactDirectoryTool {...props} />;
    case 'b10-968': return <CivicComplaintTool {...props} />;
    case 'b10-969': return <RtiOrganiserTool {...props} />;
    case 'b10-970': return <PublicNoticeArchiveTool {...props} />;
    case 'b10-971': return <CivicChecklistTool {...props} />;
    case 'b10-972': return <LegalFeeTrackerTool {...props} />;
    case 'b10-973': return <DisputeCommunicationTool {...props} />;
    case 'b10-974': return <PersonalDocIndexTool {...props} />;
    case 'b10-975': return <LegalCivicDashboardTool {...props} />;
    default: return null;
  }
}
