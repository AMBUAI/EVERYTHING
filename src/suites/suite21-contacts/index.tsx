import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch07CommPartA} from './batch07CommPartA';
import {renderBatch07CommPartB} from './batch07CommPartB';
import {renderBatch11SafetyPartA} from './batch11SafetyPartA';
import {renderBatch11SafetyPartB} from './batch11SafetyPartB';

interface ContactRecord {
  id: string;
  fullName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  ice?: boolean;
}

function cryptoHexSuffix(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ContactsVcardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [fullName, setFullName] = useState('Jordan Patel');
  const [org, setOrg] = useState('Northwind Labs');
  const [title, setTitle] = useState('Systems Engineer');
  const [phone, setPhone] = useState('+1-555-0192');
  const [email, setEmail] = useState('jordan@northwind.example');
  const [ice, setIce] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [vcfImport, setVcfImport] = useState('');

  useEffect(() => {
    dbGetAll<ContactRecord>('contacts').then(setContacts);
  }, []);

  const vcardText = useMemo(
    () => `BEGIN:VCARD\nVERSION:3.0\nFN:${fullName}\nORG:${org}\nTITLE:${title}\nTEL;TYPE=CELL:${phone}\nEMAIL:${email}${ice ? '\nNOTE:Emergency Contact (ICE)' : ''}\nEND:VCARD`,
    [fullName, org, title, phone, email, ice]
  );

  const parsedVcfPreview = useMemo(() => {
    return vcfImport
      .split(/END:VCARD/i)
      .filter((b) => /BEGIN:VCARD/i.test(b))
      .map((b) => ({
        fn: (b.match(/^FN[^:]*:(.*)$/im)?.[1] || '').trim(),
        tel: (b.match(/^TEL[^:]*:(.*)$/im)?.[1] || '').trim(),
        em: (b.match(/^EMAIL[^:]*:(.*)$/im)?.[1] || '').trim(),
        og: (b.match(/^ORG[^:]*:(.*)$/im)?.[1] || '').trim(),
      }))
      .filter((r) => r.fn || r.em || r.tel);
  }, [vcfImport]);

  useEffect(() => {
    QRCode.toDataURL(vcardText, {width: 180, margin: 1}).then(setQrUrl).catch(() => setQrUrl(''));
  }, [vcardText]);

  const saveContact = async () => {
    if (!fullName.trim()) return;
    const rec: ContactRecord = {id: `cnt_${Date.now()}`, fullName: fullName.trim(), org, title, phone, email, ice};
    await dbPut('contacts', rec);
    setContacts((p) => [rec, ...p]);
  };

  const deduplicate = async () => {
    const seen = new Set<string>();
    const kept: ContactRecord[] = [];
    for (const c of contacts) {
      const key = `${c.fullName.toLowerCase()}|${c.email.toLowerCase()}|${c.phone.replace(/\D/g, '')}`;
      if (seen.has(key)) {
        await dbDelete('contacts', c.id);
      } else {
        seen.add(key);
        kept.push(c);
      }
    }
    setContacts(kept);
  };

  const parseVcf = async () => {
    const blocks = vcfImport.split(/END:VCARD/i).filter((b) => /BEGIN:VCARD/i.test(b));
    for (const b of blocks) {
      const fn = (b.match(/^FN[^:]*:(.*)$/im)?.[1] || '').trim();
      const tel = (b.match(/^TEL[^:]*:(.*)$/im)?.[1] || '').trim();
      const em = (b.match(/^EMAIL[^:]*:(.*)$/im)?.[1] || '').trim();
      const og = (b.match(/^ORG[^:]*:(.*)$/im)?.[1] || '').trim();
      if (fn || em || tel) {
        const rec: ContactRecord = {id: `cnt_${Date.now()}_${cryptoHexSuffix()}`, fullName: fn || 'Imported Contact', org: og, title: '', phone: tel, email: em};
        await dbPut('contacts', rec);
        setContacts((p) => [rec, ...p]);
      }
    }
    setVcfImport('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={vcardText}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="font-bold text-sm">Contact Card & vCard (.vcf) Builder</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Organization" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Role / Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <label className="inline-flex items-center gap-2 px-2"><input type="checkbox" checked={ice} onChange={(e) => setIce(e.target.checked)} /> Emergency Contact (ICE)</label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={saveContact} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium">Save to Address Book</button>
              <button type="button" onClick={() => downloadText(vcardText, `${fullName.replace(/\W+/g, '_')}.vcf`, 'text/vcard')} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Download .VCF</button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center justify-center gap-2">
            {qrUrl && <img src={qrUrl} alt="vCard QR" className="w-36 h-36 rounded bg-white p-1" />}
            <span className="text-slate-500">vCard QR Code</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Saved Contacts ({contacts.length})</h3>
            <div className="flex gap-2">
              <button type="button" onClick={deduplicate} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Deduplicate</button>
              <button
                type="button"
                onClick={() => downloadText(['Name,Org,Title,Phone,Email,ICE', ...contacts.map((c) => `"${c.fullName}","${c.org}","${c.title}","${c.phone}","${c.email}","${c.ice ? 'ICE' : ''}"`)].join('\n'), 'contacts.csv', 'text/csv')}
                className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700"
              >
                Export CSV
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {contacts.map((c) => (
              <div key={c.id} className="py-2 flex justify-between items-center gap-2">
                <span>
                  {c.ice && <span className="mr-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">ICE</span>}
                  <strong>{c.fullName}</strong> · {c.phone} · {c.email}
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const u = {...c, ice: !c.ice};
                      await dbPut('contacts', u);
                      setContacts((p) => p.map((x) => (x.id === u.id ? u : x)));
                    }}
                    className="text-blue-600 hover:underline"
                  >
                    {c.ice ? 'Unmark ICE' : 'Mark ICE'}
                  </button>
                  <button type="button" onClick={async () => { await dbDelete('contacts', c.id); setContacts((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            ))}
          </div>
          <div className="pt-2 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">vCard (.vcf) Viewer &amp; Importer</span>
              <input
                type="file"
                accept=".vcf,text/vcard"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setVcfImport(await f.text());
                }}
              />
            </div>
            <textarea value={vcfImport} onChange={(e) => setVcfImport(e.target.value)} rows={3} placeholder="Paste or load .vcf contents to view & import..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            {parsedVcfPreview.length > 0 && (
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 space-y-1 font-mono">
                <div className="font-sans font-semibold text-slate-600 dark:text-slate-300">Parsed vCard Preview ({parsedVcfPreview.length}):</div>
                {parsedVcfPreview.map((v, i) => (
                  <div key={i}>{v.fn || '(No name)'} · {v.og || 'No org'} · {v.tel || 'No phone'} · {v.em || 'No email'}</div>
                ))}
              </div>
            )}
            <button type="button" onClick={parseVcf} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium">Parse &amp; Import VCF</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const EmailPhoneTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [phoneIn, setPhoneIn] = useState('+1 (415) 555-2671');
  const [emailIn, setEmailIn] = useState('user@example.com');
  const [sigName, setSigName] = useState('Jordan Patel');
  const [sigRole, setSigRole] = useState('Product Lead · Northwind');
  const [sigEmail, setSigEmail] = useState('jordan@northwind.example');
  const [rawHeader, setRawHeader] = useState('From: sender@example.com\nTo: you@example.com\nSubject: Project Update\nAuthentication-Results: spf=pass dkim=pass');

  const [msgDraft, setMsgDraft] = useState('Hi there, just following up on our schedule for Thursday at 10:00 AM.');
  const [codeFilter, setCodeFilter] = useState('');
  const CALLING_CODES = [
    ['+1', 'United States / Canada'], ['+44', 'United Kingdom'], ['+91', 'India'], ['+81', 'Japan'],
    ['+49', 'Germany'], ['+33', 'France'], ['+61', 'Australia'], ['+65', 'Singapore'], ['+971', 'UAE'],
    ['+86', 'China'], ['+82', 'South Korea'], ['+55', 'Brazil'], ['+52', 'Mexico'], ['+39', 'Italy'],
    ['+34', 'Spain'], ['+31', 'Netherlands'], ['+46', 'Sweden'], ['+41', 'Switzerland'], ['+64', 'New Zealand'],
    ['+27', 'South Africa'], ['+966', 'Saudi Arabia'], ['+90', 'Turkey'], ['+62', 'Indonesia'], ['+60', 'Malaysia'],
    ['+353', 'Ireland'],
  ];
  const TEMPLATES = [
    {label: 'Follow-Up', text: 'Hi [Name], checking in on the proposal shared earlier this week. Let me know if you have any questions.'},
    {label: 'Meeting Confirm', text: 'Confirmed for [Day] at [Time]. Looking forward to speaking with you.'},
    {label: 'Out of Office', text: 'Thanks for your note. I am currently away until [Date] with limited access to email.'},
    {label: 'Intro / Networking', text: 'Hi [Name], great connecting with you recently! Would love to grab a quick 15-minute chat next week.'},
    {label: 'Invoice Reminder', text: 'Hi [Name], friendly reminder regarding Invoice #[Number] due on [Date]. Please let us know if you need anything.'},
    {label: 'Thank You', text: 'Thank you so much for your time today, [Name]. I will share the summary and next steps shortly.'},
    {label: 'Reschedule', text: 'Hi [Name], apologies for the inconvenience—could we move our [Day] session to [New Time]?'},
    {label: 'Quick Status', text: 'Quick update: [Task] is on track and scheduled for completion by [Date].'},
  ];
  const digits = phoneIn.replace(/\D/g, '');
  const e164Guess = digits.length === 10 ? `+1${digits}` : `+${digits}`;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailIn.trim());
  const safeMailHref = encodeURIComponent(emailIn.trim() ? sigEmail.trim() : sigEmail.trim()).replace(/%40/g, '@');
  const sigHtml = `<div style="font-family:sans-serif;font-size:13px;color:#1e293b"><strong>${escapeHtml(sigName)}</strong><br/>${escapeHtml(sigRole)}<br/><a href="mailto:${escapeHtml(safeMailHref)}">${escapeHtml(sigEmail)}</a></div>`;

  const parsedHeaders = rawHeader.split('\n').filter(Boolean).map((line) => {
    const idx = line.indexOf(':');
    return idx > 0 ? {k: line.slice(0, idx).trim(), v: line.slice(idx + 1).trim()} : {k: 'Line', v: line};
  });

  const filteredCodes = CALLING_CODES.filter(([c, n]) => !codeFilter || c.includes(codeFilter) || n.toLowerCase().includes(codeFilter.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={sigHtml}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Phone Formatter, Country Codes & Email Check</h3>
          <input value={phoneIn} onChange={(e) => setPhoneIn(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Digits: {digits} · E.164: <strong>{e164Guess}</strong></div>
          <input value={emailIn} onChange={(e) => setEmailIn(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Syntax: <strong>{emailValid ? 'Valid RFC-like syntax' : 'Invalid format'}</strong></div>
          <input value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)} placeholder="Search country calling codes..." className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-1.5 font-mono">{filteredCodes.map(([c, n]) => <span key={c} className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">{c} {n}</span>)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Email Signature Builder (HTML)</h3>
          <input value={sigName} onChange={(e) => setSigName(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={sigRole} onChange={(e) => setSigRole(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={sigEmail} onChange={(e) => setSigEmail(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white text-slate-900">
            <strong>{sigName}</strong>
            <div>{sigRole}</div>
            <div className="text-blue-600">{sigEmail}</div>
          </div>
          <pre className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[10px] overflow-x-auto">{sigHtml}</pre>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Message Templates & SMS/Post Counter</h3>
          <div className="flex flex-wrap gap-1.5">{TEMPLATES.map((t) => <button key={t.label} type="button" onClick={() => setMsgDraft(t.text)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">{t.label}</button>)}</div>
          <textarea value={msgDraft} onChange={(e) => setMsgDraft(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="font-mono text-slate-500">Chars: <strong>{msgDraft.length}</strong> · SMS Segments (160/seg): <strong>{Math.max(1, Math.ceil(msgDraft.length / 160))}</strong> · X Post (280): <strong>{280 - msgDraft.length} left</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Email Header Parser</h3>
          <textarea value={rawHeader} onChange={(e) => setRawHeader(e.target.value)} rows={4} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {parsedHeaders.map((h, i) => (
              <div key={i} className="py-1.5 font-mono flex gap-3"><span className="font-bold min-w-[160px]">{h.k}</span><span className="text-slate-600 dark:text-slate-300 break-all">{h.v}</span></div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const SpeechBusinessCardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cardName, setCardName] = useState('Jordan Patel');
  const [cardRole, setCardRole] = useState('Principal Engineer');
  const [cardContact, setCardContact] = useState('jordan@northwind.example · +1 555-0192');
  const [ttsText, setTtsText] = useState('Welcome to EVERYTHING local-first utility workbench.');
  const [rate, setRate] = useState('1');
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [commLogs, setCommLogs] = useState<Array<{id: string; kind: 'comm_log'; who: string; when: string; note: string}>>([]);
  const [commWho, setCommWho] = useState('Client');
  const [commWhen, setCommWhen] = useState('2026-07-10T09:00');
  const [commNote, setCommNote] = useState('Send Q3 deck');
  const [recipientTz, setRecipientTz] = useState('Europe/London');

  const recipientLocalPreview = useMemo(() => {
    const dt = new Date(commWhen);
    if (Number.isNaN(dt.getTime())) return 'Select a valid local date/time';
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: recipientTz,
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(dt);
    } catch {
      return 'Invalid timezone';
    }
  }, [commWhen, recipientTz]);

  useEffect(() => {
    dbGetAll<{id: string; kind: string; who?: string; when?: string; note?: string}>('toolState').then((all) =>
      setCommLogs(all.filter((x) => x.kind === 'comm_log') as Array<{id: string; kind: 'comm_log'; who: string; when: string; note: string}>)
    );
  }, []);

  const sttSupported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const speak = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(ttsText);
    u.rate = Number(rate) || 1;
    window.speechSynthesis.speak(u);
  };

  const toggleStt = () => {
    if (!sttSupported) return;
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as {SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor};
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const txt = e.results[0]?.[0]?.transcript || '';
      setTranscript((p) => (p ? `${p} ${txt}` : txt));
    };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  const exportCardSvg = () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="525" height="300"><rect width="100%" height="100%" rx="16" fill="#0f172a"/><text x="36" y="110" fill="#ffffff" font-family="sans-serif" font-size="28" font-weight="bold">${cardName.replace(/[<>&]/g, '')}</text><text x="36" y="148" fill="#94a3b8" font-family="sans-serif" font-size="16">${cardRole.replace(/[<>&]/g, '')}</text><text x="36" y="245" fill="#cbd5e1" font-family="monospace" font-size="13">${cardContact.replace(/[<>&]/g, '')}</text></svg>`;
    downloadBlob(new Blob([svg], {type: 'image/svg+xml'}), 'business-card.svg');
  };

  const exportCardPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1050;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(0, 0, canvas.width, canvas.height, 32);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(cardName, 72, 220);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '32px sans-serif';
    ctx.fillText(cardRole, 72, 296);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '26px monospace';
    ctx.fillText(cardContact, 72, 490);
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'business-card.png');
    }, 'image/png');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Business Card Maker (SVG &amp; PNG)</h3>
          <input value={cardName} onChange={(e) => setCardName(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={cardRole} onChange={(e) => setCardRole(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={cardContact} onChange={(e) => setCardContact(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="rounded-xl bg-slate-900 text-white p-5 space-y-1">
            <div className="text-lg font-bold">{cardName}</div>
            <div className="text-slate-400">{cardRole}</div>
            <div className="pt-4 font-mono text-[11px] text-slate-300">{cardContact}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCardSvg} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Download SVG Card</button>
            <button type="button" onClick={exportCardPng} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Download PNG Card</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Web Speech TTS & STT</h3>
          <textarea value={ttsText} onChange={(e) => setTtsText(e.target.value)} rows={3} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1">Rate<input type="range" min="0.5" max="2" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
            <button type="button" onClick={speak} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Speak (TTS)</button>
            <button type="button" onClick={() => window.speechSynthesis?.cancel()} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Stop</button>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Speech-to-Text Dictation</span>
              <button type="button" disabled={!sttSupported || listening} onClick={toggleStt} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium disabled:opacity-40">
                {!sttSupported ? 'STT Unavailable in Browser' : listening ? 'Listening...' : 'Start Dictation'}
              </button>
            </div>
            <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={3} placeholder="Dictated transcript appears here..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Scheduled Message Send-Time Planner &amp; Communication Log</h3>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={commWho} onChange={(e) => setCommWho(e.target.value)} placeholder="Contact" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="datetime-local" value={commWhen} onChange={(e) => setCommWhen(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={recipientTz} onChange={(e) => setRecipientTz(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              {['America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Asia/Singapore', 'Australia/Sydney', 'UTC'].map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
            <input value={commNote} onChange={(e) => setCommNote(e.target.value)} placeholder="Call / Message Note" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!commWho.trim()) return; const it = {id: `cl_${Date.now()}`, kind: 'comm_log' as const, who: commWho.trim(), when: `${commWhen} (${recipientTz}: ${recipientLocalPreview})`, note: commNote.trim()}; await dbPut('toolState', it); setCommLogs((p) => [it, ...p]); }} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Log / Schedule</button>
          </div>
          <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px]">
            Recipient Local Time ({recipientTz}): <strong>{recipientLocalPreview}</strong>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {commLogs.map((c) => <div key={c.id} className="py-1.5 flex justify-between"><span><strong>{c.who}</strong> ({c.when}) — {c.note}</span><button type="button" onClick={async () => { await dbDelete('toolState', c.id); setCommLogs((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Del</button></div>)}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite21Contacts(props: ToolComponentProps) {
  const b11 = renderBatch11SafetyPartA(props) ?? renderBatch11SafetyPartB(props);
  if (b11) return b11;
  const b7 = renderBatch07CommPartA(props) ?? renderBatch07CommPartB(props);
  if (b7) return b7;
  switch (props.tool.componentKey) {
    case 's21-contacts': return <ContactsVcardTool {...props} />;
    case 's21-email': return <EmailPhoneTool {...props} />;
    case 's21-speech': return <SpeechBusinessCardTool {...props} />;
    default: return <ContactsVcardTool {...props} />;
  }
}
