import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, Copy, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  CALLING_CODES_DATASET,
  applyTemplateVariables,
  buildEmailSignature,
  buildMailtoUri,
  buildVCard3,
  detectDuplicateScore,
  extractTemplateVariables,
  formatPhoneNumber,
  generateEmailSubjectLines,
  mergeContactsNonDestructive,
  parseVCardText,
  validateEmailSyntax,
  type MergeableContact,
} from './communicationEngines';

export function newCommUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

export const CommNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

interface SavedSignatureDoc {
  id: string;
  name: string;
  role: string;
  org: string;
  phone: string;
  email: string;
  website: string;
  note: string;
  plainText: string;
  html: string;
}

// #651 Email Draft Builder
const EmailDraftBuilderB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [to, setTo] = useState('alex@example.com');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState('Follow-up: Project Schedule');
  const [greeting, setGreeting] = useState('Hi Alex,');
  const [body, setBody] = useState('Thank you for your time today. Here are the agreed milestones for review.');
  const [closing, setClosing] = useState('Best regards,');
  const [signature, setSignature] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    dbGetById<SavedSignatureDoc>('toolState', 'b7_saved_email_signature').then((doc) => {
      if (doc?.plainText) setSignature(doc.plainText);
    });
  }, []);

  const fullText = [greeting.trim(), '', body.trim(), '', closing.trim(), signature.trim()].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
  const mailtoUri = buildMailtoUri({to, cc, bcc, subject, body: fullText});

  const copyDraft = async () => {
    await navigator.clipboard?.writeText(`Subject: ${subject}\n\n${fullText}`).catch(() => {});
    setCopied('Draft copied to clipboard.');
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Prepares structured drafts locally — nothing is sent automatically until you copy or click Open in Email Client (mailto)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>To<input value={to} onChange={(e) => setTo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>CC<input value={cc} onChange={(e) => setCc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>BCC<input value={bcc} onChange={(e) => setBcc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="sm:col-span-3">Subject<input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium" /></label>
          <label>Greeting<input value={greeting} onChange={(e) => setGreeting(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-2">Sign-Off<input value={closing} onChange={(e) => setClosing(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-3">Body<textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-3">Signature (auto-loaded from #652 if saved)<textarea rows={3} value={signature} onChange={(e) => setSignature(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={copyDraft} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1.5"><Copy className="w-3.5 h-3.5" /> Copy Draft</button>
          <a href={mailtoUri} className="px-4 py-2 rounded-lg border border-blue-600 text-blue-600 font-semibold">Open in Email Client (mailto:)</a>
          <button type="button" onClick={() => downloadText(`To: ${to}\nSubject: ${subject}\n\n${fullText}`, 'email-draft.txt')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Download .txt</button>
          {copied && <span className="text-emerald-600 font-medium">{copied}</span>}
        </div>
      </div>
    </ToolShell>
  );
};

// #652 Email Signature Builder
const EmailSignatureBuilderB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [name, setName] = useState('Jordan Patel');
  const [role, setRole] = useState('Operations Lead');
  const [org, setOrg] = useState('Northwind Labs');
  const [phone, setPhone] = useState('+1 555-0192');
  const [email, setEmail] = useState('jordan@northwind.example');
  const [website, setWebsite] = useState('https://northwind.example');
  const [note, setNote] = useState('Working hours: Mon–Fri 09:00–17:00');
  const [status, setStatus] = useState('');

  useEffect(() => {
    dbGetById<SavedSignatureDoc>('toolState', 'b7_saved_email_signature').then((doc) => {
      if (doc) {
        setName(doc.name); setRole(doc.role); setOrg(doc.org); setPhone(doc.phone); setEmail(doc.email); setWebsite(doc.website); setNote(doc.note);
      }
    });
  }, []);

  const sig = buildEmailSignature({name, role, org, phone, email, website, plainTextNote: note});

  const saveDefault = async () => {
    await dbPut('toolState', {
      id: 'b7_saved_email_signature',
      name, role, org, phone, email, website, note,
      plainText: sig.plainText,
      html: sig.html,
    });
    setStatus('Saved locally and linked to Email Draft Builder (#651).');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Full Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Role / Title<input value={role} onChange={(e) => setRole(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Organisation<input value={org} onChange={(e) => setOrg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Website<input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="sm:col-span-3">Footer Note<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-bold text-sm mb-2">Live Signature Preview</div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-white text-slate-900 text-xs leading-relaxed">
              {name.trim() && <div className="font-bold text-sm">{name}</div>}
              {(role.trim() || org.trim()) && <div className="text-slate-600">{[role.trim(), org.trim()].filter(Boolean).join(' · ')}</div>}
              {phone.trim() && <div>Tel: {phone}</div>}
              {email.trim() && <div className="text-blue-600">{email}</div>}
              {website.trim() && <div className="text-blue-600">{website}</div>}
              {note.trim() && <div className="mt-1.5 text-[11px] text-slate-500">{note}</div>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-bold text-sm">Generated HTML Source</div>
            <textarea rows={5} readOnly value={sig.html} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={saveDefault} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save for Draft Builder (#651)</button>
          <button type="button" onClick={() => navigator.clipboard?.writeText(sig.html)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Copy HTML</button>
          <button type="button" onClick={() => navigator.clipboard?.writeText(sig.plainText)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Copy Plain Text</button>
          {status && <span className="text-emerald-600 font-medium">{status}</span>}
        </div>
      </div>
    </ToolShell>
  );
};

// #653 Email Template Library
const BUILTIN_EMAIL_TEMPLATES = [
  {id: 'tpl_formal', category: 'Formal', title: 'Formal Inquiry', subject: 'Formal Inquiry Regarding {{Topic}}', body: 'Dear {{Recipient Name}},\n\nI am writing to formally inquire about {{Topic}}. Could you please share the relevant timeline and documentation?\n\nSincerely,\n{{Your Name}}'},
  {id: 'tpl_academic', category: 'Academic', title: 'Professor Office Hours / Question', subject: 'Question: {{Course Name}} — {{Topic}}', body: 'Dear Professor {{Last Name}},\n\nI am enrolled in {{Course Name}} and had a brief question regarding {{Topic}}. Would it be possible to discuss this during office hours?\n\nRespectfully,\n{{Your Name}}'},
  {id: 'tpl_business', category: 'Business', title: 'Client Proposal Summary', subject: 'Proposal Summary: {{Project Name}}', body: 'Hi {{Client Name}},\n\nPlease find our scoped summary and milestones for {{Project Name}} below. Let us know if you would like to schedule a walkthrough.\n\nBest regards,\n{{Your Name}}'},
  {id: 'tpl_personal', category: 'Personal', title: 'Friendly Catch-Up', subject: 'Catching up soon?', body: 'Hi {{Name}},\n\nHope your week is going well! Would love to catch up over coffee or a quick call sometime next week if you are free.\n\nWarmly,\n{{Your Name}}'},
  {id: 'tpl_followup', category: 'Follow-up', title: 'Gentle Follow-Up', subject: 'Following up: {{Subject}}', body: 'Hi {{Name}},\n\nWanted to briefly follow up on my note from {{Date}} regarding {{Subject}}. Please let me know when you have had a chance to review.\n\nThanks,\n{{Your Name}}'},
  {id: 'tpl_request', category: 'Request', title: 'Document / Approval Request', subject: 'Request for Approval: {{Item}}', body: 'Hi {{Approver Name}},\n\nCould you please review and confirm approval for {{Item}} by {{Deadline}} so we can proceed on schedule?\n\nThank you,\n{{Your Name}}'},
  {id: 'tpl_thankyou', category: 'Thank-you', title: 'Post-Meeting Thank You', subject: 'Thank you for your time today', body: 'Hi {{Name}},\n\nThank you for meeting with me today to discuss {{Topic}}. I appreciate your insights and look forward to staying in touch.\n\nBest,\n{{Your Name}}'},
];

const EmailTemplateLibraryB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type CustomTpl = {id: string; kind: 'b7_email_tpl'; category: string; title: string; subject: string; body: string};
  const [customs, setCustoms] = useState<CustomTpl[]>([]);
  const [catFilter, setCatFilter] = useState('All');
  const [selectedId, setSelectedId] = useState(BUILTIN_EMAIL_TEMPLATES[0].id);
  const [editTitle, setEditTitle] = useState(BUILTIN_EMAIL_TEMPLATES[0].title);
  const [editCat, setEditCat] = useState(BUILTIN_EMAIL_TEMPLATES[0].category);
  const [editSubj, setEditSubj] = useState(BUILTIN_EMAIL_TEMPLATES[0].subject);
  const [editBody, setEditBody] = useState(BUILTIN_EMAIL_TEMPLATES[0].body);

  useEffect(() => {
    dbGetAll<CustomTpl>('toolState').then((all) => setCustoms(all.filter((x) => x.kind === 'b7_email_tpl')));
  }, []);

  const allTemplates = [...customs, ...BUILTIN_EMAIL_TEMPLATES];
  const visible = catFilter === 'All' ? allTemplates : allTemplates.filter((t) => t.category === catFilter);

  const loadTpl = (t: {id: string; category: string; title: string; subject: string; body: string}) => {
    setSelectedId(t.id); setEditTitle(t.title); setEditCat(t.category); setEditSubj(t.subject); setEditBody(t.body);
  };

  const saveCustom = async () => {
    const rec: CustomTpl = {id: newCommUid('etpl'), kind: 'b7_email_tpl', category: editCat, title: editTitle.trim() || 'Custom Template', subject: editSubj, body: editBody};
    await dbPut('toolState', rec);
    setCustoms((p) => [rec, ...p]);
    setSelectedId(rec.id);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['All', 'Formal', 'Academic', 'Business', 'Personal', 'Follow-up', 'Request', 'Thank-you'].map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {visible.map((t) => (
              <div key={t.id} className={`p-2 rounded border flex justify-between items-center cursor-pointer ${selectedId === t.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800'}`} onClick={() => loadTpl(t)}>
                <div><div className="font-semibold">{t.title}</div><div className="text-[10px] text-slate-500">{t.category}</div></div>
                {'kind' in t && <button type="button" onClick={async (e) => { e.stopPropagation(); await dbDelete('toolState', t.id); setCustoms((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>}
              </div>
            ))}
          </div>
        </div>
        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Template Title<input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Category<select value={editCat} onChange={(e) => setEditCat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Formal', 'Academic', 'Business', 'Personal', 'Follow-up', 'Request', 'Thank-you'].map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <label className="block">Subject<input value={editSubj} onChange={(e) => setEditSubj(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="block">Body<textarea rows={7} value={editBody} onChange={(e) => setEditBody(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveCustom} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save as Custom Template</button>
            <button type="button" onClick={() => navigator.clipboard?.writeText(`Subject: ${editSubj}\n\n${editBody}`)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Copy Template</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #654 Email Subject Line Generator
const EmailSubjectGenB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [topic, setTopic] = useState('Q3 Budget Review');
  const [purpose, setPurpose] = useState<'follow_up' | 'request' | 'update' | 'meeting' | 'thank_you' | 'application'>('follow_up');
  const [team, setTeam] = useState('Finance Team');
  const [deadline, setDeadline] = useState('Friday 5 PM');
  const subjects = generateEmailSubjectLines({topic, purpose, recipientOrTeam: team, deadline});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Generated completely offline from deterministic communication patterns (no external AI or network calls)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Topic<input value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Purpose<select value={purpose} onChange={(e) => setPurpose(e.target.value as typeof purpose)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="follow_up">Follow-up</option><option value="request">Request</option><option value="update">Status Update</option><option value="meeting">Meeting</option><option value="thank_you">Thank You</option><option value="application">Application / Inquiry</option></select></label>
          <label>Recipient / Team (opt.)<input value={team} onChange={(e) => setTeam(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Deadline (opt.)<input value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {subjects.map((s) => (
            <div key={s} className="py-2 flex justify-between items-center gap-2">
              <span className="font-medium text-sm">{s}</span>
              <button type="button" onClick={() => navigator.clipboard?.writeText(s)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 shrink-0">Copy</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #655 Message Draft Organiser
const MessageDraftOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type MsgDraft = {id: string; kind: 'b7_msg_draft'; recipient: string; platform: string; tags: string; content: string; updatedAt: string};
  const [drafts, setDrafts] = useState<MsgDraft[]>([]);
  const [q, setQ] = useState('');
  const [recipient, setRecipient] = useState('Maya');
  const [platform, setPlatform] = useState('WhatsApp');
  const [tags, setTags] = useState('project, schedule');
  const [content, setContent] = useState('Hi Maya, confirming tomorrow at 10 AM.');

  useEffect(() => {
    dbGetAll<MsgDraft>('toolState').then((all) => setDrafts(all.filter((x) => x.kind === 'b7_msg_draft')));
  }, []);

  const add = async () => {
    if (!content.trim()) return;
    const item: MsgDraft = {id: newCommUid('mdraft'), kind: 'b7_msg_draft', recipient: recipient.trim(), platform, tags, content, updatedAt: new Date().toISOString().slice(0, 10)};
    await dbPut('toolState', item);
    setDrafts((p) => [item, ...p]);
  };

  const visible = q.trim() ? drafts.filter((d) => `${d.recipient} ${d.platform} ${d.tags} ${d.content}`.toLowerCase().includes(q.toLowerCase())) : drafts;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Recipient Label<input value={recipient} onChange={(e) => setRecipient(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Platform Label<input value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Tags<input value={tags} onChange={(e) => setTags(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Message Draft</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved drafts..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visible.map((d) => (
              <div key={d.id} className="py-2 flex justify-between items-start gap-2">
                <div><strong>{d.recipient}</strong> · [{d.platform}] <span className="text-slate-500">{d.tags}</span><p className="mt-1 whitespace-pre-wrap">{d.content}</p></div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => navigator.clipboard?.writeText(d.content)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copy</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', d.id); setDrafts((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #656 Message Template Builder
const MessageTemplateBuilderB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type MsgTpl = {id: string; kind: 'b7_msg_tpl'; name: string; template: string};
  const [saved, setSaved] = useState<MsgTpl[]>([]);
  const [name, setName] = useState('Appointment Reminder');
  const [template, setTemplate] = useState('Hi {{name}}, reminder of your session on {{date}} at {{time}} ({{location}}).');
  const [vals, setVals] = useState<Record<string, string>>({name: 'Sam', date: 'Thursday', time: '14:30', location: 'Room 204'});

  useEffect(() => {
    dbGetAll<MsgTpl>('toolState').then((all) => setSaved(all.filter((x) => x.kind === 'b7_msg_tpl')));
  }, []);

  const vars = extractTemplateVariables(template);
  const {rendered, unresolved} = applyTemplateVariables(template, vals);

  const save = async () => {
    if (!name.trim()) return;
    const it: MsgTpl = {id: newCommUid('mtpl'), kind: 'b7_msg_tpl', name: name.trim(), template};
    await dbPut('toolState', it);
    setSaved((p) => [it, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Template name" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={save} className="px-4 h-9 rounded-lg bg-blue-600 text-white font-semibold">Save Template</button>
          </div>
          <label className="block">Template with <code>{'{{variable}}'}</code> placeholders<textarea rows={3} value={template} onChange={(e) => setTemplate(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {vars.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {vars.map((v) => (
                <label key={v}>{v}<input value={vals[v] || ''} onChange={(e) => setVals((p) => ({...p, [v]: e.target.value}))} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              ))}
            </div>
          )}
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 space-y-2">
            <div className="font-bold">Live Preview</div>
            <div className="whitespace-pre-wrap">{rendered}</div>
            {unresolved.length > 0 && <div className="text-amber-600">Unfilled placeholders: {unresolved.join(', ')}</div>}
            <button type="button" onClick={() => navigator.clipboard?.writeText(rendered)} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Copy Rendered Text</button>
          </div>
          {saved.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {saved.map((t) => (
                <div key={t.id} className="py-1.5 flex justify-between"><button type="button" onClick={() => { setName(t.name); setTemplate(t.template); }} className="text-left font-medium text-blue-600">{t.name}</button><button type="button" onClick={async () => { await dbDelete('toolState', t.id); setSaved((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Del</button></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #657 Text Snippet Manager
const TextSnippetManagerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type Snippet = {id: string; kind: 'b7_text_snippet'; category: string; shortcut: string; text: string};
  const [list, setList] = useState<Snippet[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Support');
  const [shortcut, setShortcut] = useState('/hours');
  const [text, setText] = useState('Our support desk operates Monday–Friday, 09:00 to 18:00.');

  useEffect(() => {
    dbGetAll<Snippet>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b7_text_snippet')));
  }, []);

  const add = async () => {
    if (!text.trim()) return;
    const it: Snippet = {id: newCommUid('snip'), kind: 'b7_text_snippet', category: cat, shortcut, text};
    await dbPut('toolState', it);
    setList((p) => [it, ...p]);
  };

  const visible = q.trim() ? list.filter((s) => `${s.category} ${s.shortcut} ${s.text}`.toLowerCase().includes(q.toLowerCase())) : list;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Snippets are copied manually via the Copy button — browser web apps cannot auto-expand system-wide keyboard shortcuts inside external apps." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Category<input value={cat} onChange={(e) => setCat(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Shortcut Tag<input value={shortcut} onChange={(e) => setShortcut(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Snippet</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(list, null, 2), 'snippets.json', 'application/json')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search snippets..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visible.map((s) => (
              <div key={s.id} className="py-2 flex justify-between items-start gap-2">
                <div><span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono mr-2">{s.shortcut}</span><span className="text-slate-500">[{s.category}]</span><p className="mt-1">{s.text}</p></div>
                <div className="flex gap-2 shrink-0"><button type="button" onClick={() => navigator.clipboard?.writeText(s.text)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copy</button><button type="button" onClick={async () => { await dbDelete('toolState', s.id); setList((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #658 Contact Information Formatter
const ContactInfoFormatterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fullName, setFullName] = useState('Priya Sharma');
  const [title, setTitle] = useState('Product Manager');
  const [org, setOrg] = useState('Horizon Tech');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [email, setEmail] = useState('priya@horizon.example');
  const [website, setWebsite] = useState('https://horizon.example');
  const [address, setAddress] = useState('42 Residency Road, Bengaluru');

  const plainBlock = [
    fullName.trim(),
    [title.trim(), org.trim()].filter(Boolean).join(' — '),
    phone.trim() ? `Phone: ${phone.trim()}` : '',
    email.trim() ? `Email: ${email.trim()}` : '',
    website.trim() ? `Web: ${website.trim()}` : '',
    address.trim() ? `Address: ${address.trim()}` : '',
  ].filter(Boolean).join('\n');

  const vc = buildVCard3({fullName, title, org, phone, email, website, address});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Full Name<input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Job Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Company / Org<input value={org} onChange={(e) => setOrg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Website<input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="sm:col-span-3">Address<input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between"><strong>Clean Text Block</strong><button type="button" onClick={() => navigator.clipboard?.writeText(plainBlock)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">Copy</button></div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-sans whitespace-pre-wrap">{plainBlock}</pre>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between"><strong>vCard 3.0 Output</strong>{vc.ok && <button type="button" onClick={() => downloadText(vc.vcf, `${fullName.trim().toLowerCase().replace(/\s+/g, '-') || 'contact'}.vcf`, 'text/vcard')} className="px-2 py-0.5 rounded bg-blue-600 text-white">Download .vcf</button>}</div>
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">{vc.ok ? vc.vcf : vc.error}</pre>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #659 vCard Generator
const VCardGeneratorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fullName, setFullName] = useState('Elena Rostova');
  const [phone, setPhone] = useState('+44 20 7946 0921');
  const [email, setEmail] = useState('elena@example.org');
  const [org, setOrg] = useState('Civic Design Group');
  const [title, setTitle] = useState('Principal Architect');
  const [website, setWebsite] = useState('https://civicdesign.example');
  const [address, setAddress] = useState('14 Clerkenwell Rd, London');
  const [note, setNote] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  const res = buildVCard3({fullName, phone, email, org, title, website, address, note});

  const saveAddressBook = async () => {
    if (!res.ok) return;
    await dbPut('contacts', {id: newCommUid('cnt'), fullName: fullName.trim(), org, title, phone, email, ice: false});
    setSavedNotice('Contact saved to Local Address Book.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Full Name (required)<input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Organisation<input value={org} onChange={(e) => setOrg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Website<input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Address<input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">{res.vcf}</pre>
            <div className="flex flex-wrap gap-2 items-center">
              <button type="button" onClick={() => downloadText(res.vcf, `${fullName.trim().toLowerCase().replace(/\s+/g, '-')}.vcf`, 'text/vcard')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .vcf File</button>
              <button type="button" onClick={saveAddressBook} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Save to Address Book</button>
              {savedNotice && <span className="text-emerald-600 font-medium">{savedNotice}</span>}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #660 Contact Merger (Non-destructive)
const ContactMergerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [savedContacts, setSavedContacts] = useState<MergeableContact[]>([]);
  const [primary, setPrimary] = useState<MergeableContact>({id: 'srcA', fullName: 'Jordan Patel', org: 'Northwind Labs', title: 'Engineer', phone: '+1-555-0192', email: ''});
  const [secondary, setSecondary] = useState<MergeableContact>({id: 'srcB', fullName: 'Jordan Patel', org: '', title: 'Senior Systems Engineer', phone: '+1 555 0192', email: 'jordan@northwind.example'});
  const [choices, setChoices] = useState<Record<string, 'primary' | 'secondary'>>({title: 'secondary', email: 'secondary'});
  const [saveStatus, setSaveStatus] = useState('');

  useEffect(() => {
    dbGetAll<MergeableContact>('contacts').then(setSavedContacts);
  }, []);

  const overlap = detectDuplicateScore(primary, secondary);
  const merged = mergeContactsNonDestructive(primary, secondary, choices);
  const vcfOut = buildVCard3(merged);

  const loadFromVcf = (raw: string, target: 'A' | 'B') => {
    const parsed = parseVCardText(raw)[0];
    if (!parsed) return;
    const obj: MergeableContact = {id: target, fullName: parsed.fullName, org: parsed.org || '', title: parsed.title || '', phone: parsed.phone || '', email: parsed.email || ''};
    if (target === 'A') setPrimary(obj); else setSecondary(obj);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Non-destructive merge: creates a new merged contact or downloadable .vcf without overwriting or deleting the source contacts." />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([['Primary Record (A)', primary, setPrimary, 'A'], ['Secondary Record (B)', secondary, setSecondary, 'B']] as const).map(([hdr, rec, setter, tag]) => (
            <div key={tag} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <strong>{hdr}</strong>
                {savedContacts.length > 0 && (
                  <select onChange={(e) => { const f = savedContacts.find((c) => c.id === e.target.value); if (f) setter({...f}); }} defaultValue="" className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="">Load Saved...</option>
                    {savedContacts.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
                  </select>
                )}
              </div>
              {(['fullName', 'org', 'title', 'phone', 'email'] as const).map((k) => (
                <label key={k} className="block">{k}<input value={rec[k] || ''} onChange={(e) => setter({...rec, [k]: e.target.value})} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              ))}
              <textarea rows={2} placeholder="Or paste vCard text to fill..." onChange={(e) => loadFromVcf(e.target.value, tag)} className="w-full p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <strong>Conflict &amp; Field Retention Selection</strong>
            <span className={`px-2 py-0.5 rounded font-medium ${overlap.likelyDuplicate ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
              {overlap.likelyDuplicate ? `Overlap detected: ${overlap.reasons.join(', ')}` : 'No exact duplicate fields'}
            </span>
          </div>
          {(['fullName', 'org', 'title', 'phone', 'email'] as const).map((k) => (
            <div key={k} className="grid grid-cols-3 gap-2 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span className="font-mono font-semibold">{k}</span>
              <label className="flex items-center gap-1.5"><input type="radio" name={`m_${k}`} checked={(choices[k] || 'primary') === 'primary'} onChange={() => setChoices((p) => ({...p, [k]: 'primary'}))} /> A: {primary[k] || '—'}</label>
              <label className="flex items-center gap-1.5"><input type="radio" name={`m_${k}`} checked={choices[k] === 'secondary'} onChange={() => setChoices((p) => ({...p, [k]: 'secondary'}))} /> B: {secondary[k] || '—'}</label>
            </div>
          ))}
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            <strong>Merged Result:</strong> {merged.fullName} · {merged.title} ({merged.org}) · {merged.phone} · {merged.email}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {vcfOut.ok && <button type="button" onClick={() => downloadText(vcfOut.vcf, 'merged-contact.vcf', 'text/vcard')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Merged .vcf</button>}
            <button type="button" onClick={async () => { await dbPut('contacts', {id: newCommUid('cnt'), fullName: merged.fullName, org: merged.org, title: merged.title, phone: merged.phone, email: merged.email, ice: false}); setSaveStatus('Saved as NEW contact record without altering source contacts.'); }} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Save as New Contact</button>
            {saveStatus && <span className="text-emerald-600 font-medium">{saveStatus}</span>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #661 Phone Number Formatter
const PhoneNumberFormatterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('09876543210');
  const [iso2, setIso2] = useState('IN');
  const [sep, setSep] = useState<'space' | 'hyphen' | 'dot' | 'none'>('space');
  const res = formatPhoneNumber({rawNumber: raw, iso2, separator: sep});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Phone Digits<input value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Country Rules<select value={iso2} onChange={(e) => setIso2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CALLING_CODES_DATASET.map((c) => <option key={c.iso2} value={c.iso2}>{c.country} ({c.dialCode})</option>)}</select></label>
          <label>Grouping Separator<select value={sep} onChange={(e) => setSep(e.target.value as typeof sep)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="space">Spaces</option><option value="hyphen">Hyphens (-)</option><option value="dot">Dots (.)</option><option value="none">Compact (None)</option></select></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">E.164 Normalized</div><div className="text-2xl font-bold text-blue-600">{res.e164}</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Grouped Display</div><div className="text-2xl font-bold">{res.internationalDisplay}</div></div>
            </div>
            <div className={res.validStructure ? 'text-emerald-600 font-sans' : 'text-amber-600 font-sans'}>{res.note}</div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #662 Country Calling Code Lookup
const CountryCallingCodeLookupB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('All');
  const regions = useMemo(() => ['All', ...Array.from(new Set(CALLING_CODES_DATASET.map((c) => c.region)))], []);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CALLING_CODES_DATASET.filter((c) => (region === 'All' || c.region === region) && (!s || `${c.country} ${c.iso2} ${c.dialCode} ${c.region}`.toLowerCase().includes(s)));
  }, [q, region]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search country, ISO code (US, IN, GB), or +code..." className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={region} onChange={(e) => setRegion(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{regions.map((r) => <option key={r}>{r}</option>)}</select>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {filtered.map((c) => (
            <div key={c.iso2} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div><div className="font-bold">{c.country} ({c.iso2})</div><div className="text-[11px] text-slate-500">{c.region} · {c.minDigits}–{c.maxDigits} digits</div></div>
              <span className="font-mono text-base font-bold text-blue-600">{c.dialCode}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #663 Email Address Validator
const EmailAddressValidatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [email, setEmail] = useState('user.name@gmial.com');
  const [allowIdn, setAllowIdn] = useState(true);
  const res = validateEmailSyntax(email, allowIdn);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Performs offline syntax, domain-structure, and typo checks only — does not connect to mail servers or confirm mailbox existence." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email address..." className="w-full h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm" />
          <label className="flex items-center gap-2"><input type="checkbox" checked={allowIdn} onChange={(e) => setAllowIdn(e.target.checked)} /> Allow internationalized UTF-8 / IDN characters</label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className={`text-sm font-bold ${res.valid ? 'text-emerald-600' : 'text-rose-600'}`}>{res.valid ? 'Valid Email Syntax' : 'Invalid Email Syntax'}</div>
          <div className="font-mono">Local Part: <strong>{res.localPart || '(empty)'}</strong> · Domain: <strong>{res.domain || '(empty)'}</strong></div>
          {res.issues.length > 0 && <ul className="list-disc pl-5 text-rose-600 space-y-1">{res.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
          {res.suggestion && (
            <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 flex justify-between items-center">
              <span>Possible domain typo detected. Did you mean <strong>{res.suggestion}</strong>?</span>
              <button type="button" onClick={() => setEmail(res.suggestion!)} className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold">Apply</button>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07CommPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-651': return <EmailDraftBuilderB7 {...props} />;
    case 'b7-652': return <EmailSignatureBuilderB7 {...props} />;
    case 'b7-653': return <EmailTemplateLibraryB7 {...props} />;
    case 'b7-654': return <EmailSubjectGenB7 {...props} />;
    case 'b7-655': return <MessageDraftOrganiserB7 {...props} />;
    case 'b7-656': return <MessageTemplateBuilderB7 {...props} />;
    case 'b7-657': return <TextSnippetManagerB7 {...props} />;
    case 'b7-658': return <ContactInfoFormatterB7 {...props} />;
    case 'b7-659': return <VCardGeneratorB7 {...props} />;
    case 'b7-660': return <ContactMergerB7 {...props} />;
    case 'b7-661': return <PhoneNumberFormatterB7 {...props} />;
    case 'b7-662': return <CountryCallingCodeLookupB7 {...props} />;
    case 'b7-663': return <EmailAddressValidatorB7 {...props} />;
    default: return null;
  }
}
