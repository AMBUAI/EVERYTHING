import React, {useEffect, useMemo, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import QRCode from 'qrcode';
import {Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {CommNotice, newCommUid} from './batch07CommPartA';
import {analyzeSmsSegments, buildVCard3, formatHashtags} from './communicationEngines';

interface DohAnswer {
  name: string;
  type: number;
  TTL: number;
  data: string;
}

// #664 Email Domain Checker (ONLINE_REQUIRED via Cloudflare DoH)
const EmailDomainCheckerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('gmail.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [records, setRecords] = useState<{mx: DohAnswer[]; txt: DohAnswer[]; a: DohAnswer[]} | null>(null);

  const checkDomain = async () => {
    const clean = input.trim().includes('@') ? input.trim().split('@').pop()! : input.trim();
    if (!clean || !clean.includes('.')) {
      setError('Enter a valid domain or email address (e.g. example.com).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const fetchType = async (type: string): Promise<DohAnswer[]> => {
        const res = await fetchWithTimeout(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(clean)}&type=${type}`,
          {headers: {Accept: 'application/dns-json'}},
          9000,
        );
        if (!res.ok) throw new Error(`DNS query failed (HTTP ${res.status}).`);
        const json = await res.json();
        return Array.isArray(json.Answer) ? json.Answer : [];
      };
      const [mx, txt, a] = await Promise.all([fetchType('MX'), fetchType('TXT'), fetchType('A')]);
      setRecords({mx, txt, a});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'DNS lookup failed.');
      setRecords(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Requires online internet access to query Cloudflare DNS-over-HTTPS (MX, TXT/SPF, A records). Checks domain DNS routing only — it never verifies individual email mailboxes." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="domain.com or name@domain.com" className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={checkDomain} disabled={loading} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-60">{loading ? 'Looking up DNS...' : 'Check Domain DNS'}</button>
        </div>
        {error && <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{error}</div>}
        {records && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div><strong className="font-sans">MX Mail Servers ({records.mx.length}):</strong>{records.mx.length === 0 ? <div className="text-amber-600">No MX records returned.</div> : records.mx.map((r, i) => <div key={i} className="text-[11px]">{r.data} (TTL {r.TTL}s)</div>)}</div>
            <div><strong className="font-sans">TXT / SPF Records ({records.txt.length}):</strong>{records.txt.length === 0 ? <div className="text-slate-500">None found</div> : records.txt.map((r, i) => <div key={i} className="text-[11px] break-all">{r.data}</div>)}</div>
            <div><strong className="font-sans">A Records ({records.a.length}):</strong>{records.a.length === 0 ? <div className="text-slate-500">None found</div> : records.a.map((r, i) => <div key={i} className="text-[11px]">{r.data}</div>)}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #665 Message Character Limit Counter
const MessageCharCounterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Excited to share our offline-first workspace toolkit update with faster workflows and crisp tools!');
  const [platform, setPlatform] = useState('X / Twitter (280)');
  const [customLimit, setCustomLimit] = useState('280');

  const limits: Record<string, number> = {'X / Twitter (280)': 280, 'SMS Standard (160)': 160, 'Instagram Bio (150)': 150, 'LinkedIn Post (3000)': 3000, 'TikTok Bio (80)': 80, 'Custom Limit': Number(customLimit) || 280};
  const limit = Math.max(1, limits[platform] ?? 280);
  const stats = analyzeSmsSegments(text, 'auto');
  const pct = Math.min(100, Math.round((stats.characters / limit) * 100));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Platform Limit<select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{Object.keys(limits).map((k) => <option key={k}>{k}</option>)}</select></label>
            {platform === 'Custom Limit' && <label>Custom Character Limit<input type="number" min={1} value={customLimit} onChange={(e) => setCustomLimit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>}
          </div>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${stats.characters > limit ? 'bg-rose-600' : 'bg-blue-600'}`} style={{width: `${pct}%`}} /></div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Characters</div><div className={`text-lg font-bold ${stats.characters > limit ? 'text-rose-600' : ''}`}>{stats.characters} / {limit}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Remaining</div><div className="text-lg font-bold">{limit - stats.characters}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Words</div><div className="text-lg font-bold">{stats.words}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Lines</div><div className="text-lg font-bold">{stats.lines}</div></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">SMS Segments</div><div className="text-lg font-bold">{stats.segments}</div></div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #666 SMS Segment Calculator
const SmsSegmentCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('Hello! Reminder: your package arrives at 14:30 today. Reply YES to confirm.');
  const [mode, setMode] = useState<'auto' | 'gsm7' | 'unicode'>('auto');
  const res = analyzeSmsSegments(text, mode);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <strong>SMS Body</strong>
            <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="auto">Auto Detect (GSM-7 vs UCS-2)</option>
              <option value="gsm7">Force GSM-7 View</option>
              <option value="unicode">Force UCS-2 Unicode</option>
            </select>
          </div>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Applied Encoding</div><div className="text-base font-bold text-blue-600">{res.appliedEncoding}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Septets / Units</div><div className="text-xl font-bold">{res.septetsOrUnits}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">SMS Segments</div><div className="text-2xl font-bold">{res.segments}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Left in Segment</div><div className="text-xl font-bold">{res.remainingInCurrentSegment}</div></div>
          </div>
          {res.nonGsmChars.length > 0 && (
            <div className="p-3 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
              Non-GSM-7 Unicode characters triggering 70/67-char UCS-2 limit: <span className="font-mono font-bold">{res.nonGsmChars.join(' ')}</span>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #667 QR Contact Card Designer
const QrContactCardDesignerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fullName, setFullName] = useState('Jordan Patel');
  const [phone, setPhone] = useState('+1-555-0192');
  const [email, setEmail] = useState('jordan@northwind.example');
  const [org, setOrg] = useState('Northwind Labs');
  const [title, setTitle] = useState('Systems Engineer');
  const [website, setWebsite] = useState('https://northwind.example');
  const [includePhone, setIncludePhone] = useState(true);
  const [includeEmail, setIncludeEmail] = useState(true);
  const [includeOrg, setIncludeOrg] = useState(true);
  const [includeWeb, setIncludeWeb] = useState(true);
  const [qrUrl, setQrUrl] = useState('');

  const vc = buildVCard3({
    fullName,
    phone: includePhone ? phone : '',
    email: includeEmail ? email : '',
    org: includeOrg ? org : '',
    title: includeOrg ? title : '',
    website: includeWeb ? website : '',
  });

  useEffect(() => {
    if (!vc.ok) { setQrUrl(''); return; }
    QRCode.toDataURL(vc.vcf, {width: 240, margin: 2}).then(setQrUrl).catch(() => setQrUrl(''));
  }, [vc]);

  const downloadPng = () => {
    if (!qrUrl) return;
    const bin = atob(qrUrl.split(',')[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    downloadBlob(new Blob([arr], {type: 'image/png'}), `${fullName.trim().toLowerCase().replace(/\s+/g, '-') || 'contact'}-qr.png`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <label className="block">Full Name<input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex items-center gap-2"><input type="checkbox" checked={includePhone} onChange={(e) => setIncludePhone(e.target.checked)} /><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div className="flex items-center gap-2"><input type="checkbox" checked={includeEmail} onChange={(e) => setIncludeEmail(e.target.checked)} /><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div className="flex items-center gap-2"><input type="checkbox" checked={includeOrg} onChange={(e) => setIncludeOrg(e.target.checked)} /><input value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Org" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div className="flex items-center gap-2"><input type="checkbox" checked={includeWeb} onChange={(e) => setIncludeWeb(e.target.checked)} /><input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website" className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center justify-center gap-3">
          {qrUrl ? <img src={qrUrl} alt="QR Contact Card" className="w-48 h-48 rounded border border-slate-200" /> : <div className="text-rose-600">Enter a name to generate QR code.</div>}
          <div className="flex gap-2">
            <button type="button" onClick={downloadPng} disabled={!qrUrl} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Download PNG</button>
            {vc.ok && <button type="button" onClick={() => downloadText(vc.vcf, 'contact.vcf', 'text/vcard')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Download .vcf</button>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #668 Social Bio Formatter
const SocialBioFormatterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type BioRec = {id: string; kind: 'b7_social_bio'; label: string; platform: string; bio: string};
  const [saved, setSaved] = useState<BioRec[]>([]);
  const [label, setLabel] = useState('Work Profile');
  const [platform, setPlatform] = useState('Instagram (150)');
  const [bio, setBio] = useState('Product Engineer ⚙️\nBuilding calm offline tools ✨\nTokyo / Remote 🌏');

  useEffect(() => {
    dbGetAll<BioRec>('toolState').then((all) => setSaved(all.filter((x) => x.kind === 'b7_social_bio')));
  }, []);

  const limits: Record<string, number> = {'Instagram (150)': 150, 'X / Twitter (160)': 160, 'TikTok (80)': 80, 'LinkedIn Headline (220)': 220};
  const maxLen = limits[platform] ?? 150;
  const charCount = Array.from(bio).length;

  const saveBio = async () => {
    const it: BioRec = {id: newCommUid('bio'), kind: 'b7_social_bio', label: label.trim() || 'Bio', platform, bio};
    await dbPut('toolState', it);
    setSaved((p) => [it, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Version Name<input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Platform Limit<select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{Object.keys(limits).map((k) => <option key={k}>{k}</option>)}</select></label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['✨', '🚀', '📌', '⚙️', '📍', '💡', '🎨', '🔗'].map((em) => (
              <button key={em} type="button" onClick={() => setBio((b) => b + em)} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-800">{em}</button>
            ))}
          </div>
          <textarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className={`font-mono font-bold ${charCount > maxLen ? 'text-rose-600' : 'text-emerald-600'}`}>{charCount} / {maxLen} characters</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => navigator.clipboard?.writeText(bio)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Copy Bio</button>
              <button type="button" onClick={saveBio} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold">Save Version</button>
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 whitespace-pre-wrap">{bio}</div>
          {saved.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {saved.map((b) => (
                <div key={b.id} className="py-1.5 flex justify-between"><button type="button" onClick={() => { setLabel(b.label); setPlatform(b.platform); setBio(b.bio); }} className="font-medium text-blue-600">{b.label} ({b.platform})</button><button type="button" onClick={async () => { await dbDelete('toolState', b.id); setSaved((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Del</button></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #669 Social Post Planner (List + Monthly Calendar Grid)
const SocialPostPlannerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type PostRec = {id: string; kind: 'b7_social_post'; platform: string; plannedDate: string; status: 'Draft' | 'Ready' | 'Posted'; hashtags: string; content: string};
  const [posts, setPosts] = useState<PostRec[]>([]);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [calMonth, setCalMonth] = useState(new Date().toISOString().slice(0, 7));
  const [platform, setPlatform] = useState('LinkedIn');
  const [plannedDate, setPlannedDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<PostRec['status']>('Draft');
  const [hashtags, setHashtags] = useState('#Productivity #Tools');
  const [content, setContent] = useState('Sharing quick time-saving workflows from this week.');

  useEffect(() => {
    dbGetAll<PostRec>('toolState').then((all) => setPosts(all.filter((x) => x.kind === 'b7_social_post').sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))));
  }, []);

  const add = async () => {
    if (!content.trim()) return;
    const it: PostRec = {id: newCommUid('spost'), kind: 'b7_social_post', platform, plannedDate, status, hashtags, content};
    await dbPut('toolState', it);
    setPosts((p) => [...p, it].sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)));
  };

  const monthDays = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({length: total}, (_, i) => `${calMonth}-${String(i + 1).padStart(2, '0')}`);
  }, [calMonth]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CommNotice text="Manual local content planner only — posts are not published automatically to social networks." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Platform<input value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Planned Date<input type="date" value={plannedDate} onChange={(e) => setPlannedDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as PostRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Draft</option><option>Ready</option><option>Posted</option></select></label>
            <label>Hashtags<input value={hashtags} onChange={(e) => setHashtags(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Add Planned Post</button>
            <div className="flex gap-1">
              <button type="button" onClick={() => setView('list')} className={`px-3 py-1.5 rounded ${view === 'list' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>List View</button>
              <button type="button" onClick={() => setView('calendar')} className={`px-3 py-1.5 rounded ${view === 'calendar' ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>Monthly Calendar</button>
            </div>
          </div>
        </div>
        {view === 'list' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
            {posts.map((p) => (
              <div key={p.id} className="py-2 flex justify-between items-start gap-2">
                <div><span className="font-mono font-bold mr-2">{p.plannedDate}</span><strong>{p.platform}</strong> · [{p.status}]<p className="mt-1">{p.content} <span className="text-blue-600">{p.hashtags}</span></p></div>
                <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPosts((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <input type="month" value={calMonth} onChange={(e) => setCalMonth(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
              {monthDays.map((ymd) => {
                const dayPosts = posts.filter((p) => p.plannedDate === ymd);
                return (
                  <div key={ymd} className="p-2 min-h-[70px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                    <div className="font-mono font-bold text-[11px]">{ymd.slice(-2)}</div>
                    {dayPosts.map((dp) => <div key={dp.id} className="mt-1 px-1 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-[10px] truncate">{dp.platform}: {dp.content}</div>)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #670 Hashtag Organiser
const HashtagOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type TagGroup = {id: string; kind: 'b7_hashtag_group'; category: string; tags: string[]};
  const [groups, setGroups] = useState<TagGroup[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Tech & Design');
  const [rawTags, setRawTags] = useState('#DesignSystems, UI Design, FrontendDev, DesignSystems');

  useEffect(() => {
    dbGetAll<TagGroup>('toolState').then((all) => setGroups(all.filter((x) => x.kind === 'b7_hashtag_group')));
  }, []);

  const add = async () => {
    const clean = formatHashtags(rawTags, 'preserve');
    if (!clean.length) return;
    const it: TagGroup = {id: newCommUid('htg'), kind: 'b7_hashtag_group', category: cat.trim() || 'General', tags: clean};
    await dbPut('toolState', it);
    setGroups((p) => [it, ...p]);
  };

  const visible = q.trim() ? groups.filter((g) => `${g.category} ${g.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase())) : groups;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Group / Category name" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea rows={2} value={rawTags} onChange={(e) => setRawTags(e.target.value)} placeholder="Comma or newline separated tags..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Deduplicated Group</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hashtag groups..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {visible.map((g) => (
            <div key={g.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-start gap-2">
              <div><strong>{g.category}</strong><div className="mt-1 font-mono text-blue-600">{g.tags.join(' ')}</div></div>
              <div className="flex gap-2 shrink-0"><button type="button" onClick={() => navigator.clipboard?.writeText(g.tags.join(' '))} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copy</button><button type="button" onClick={async () => { await dbDelete('toolState', g.id); setGroups((p) => p.filter((x) => x.id !== g.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #671 Hashtag Formatter
const HashtagFormatterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('Smart Home Ideas\nSolar Power 2026\nDIY Workshop\nCafé Culture');
  const [style, setStyle] = useState<'camel' | 'lower' | 'preserve'>('camel');
  const formatted = formatHashtags(raw, style);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <strong>Words / Phrases (comma or line separated)</strong>
            <select value={style} onChange={(e) => setStyle(e.target.value as typeof style)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="camel">camelCase (#smartHomeIdeas)</option>
              <option value="lower">lowercase (#smarthomeideas)</option>
              <option value="preserve">Preserve Case (#SmartHomeIdeas)</option>
            </select>
          </div>
          <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-blue-600 break-words">{formatted.join(' ') || '—'}</div>
          <button type="button" onClick={() => navigator.clipboard?.writeText(formatted.join(' '))} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Copy All Hashtags ({formatted.length})</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #672 Social Caption Organiser
const SocialCaptionOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type Caption = {id: string; kind: 'b7_social_caption'; category: string; platform: string; tags: string; body: string};
  const [list, setList] = useState<Caption[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('Behind the Scenes');
  const [platform, setPlatform] = useState('Instagram');
  const [tags, setTags] = useState('#studio #making');
  const [body, setBody] = useState('From sketch to working prototype — small details add up.');

  useEffect(() => {
    dbGetAll<Caption>('toolState').then((all) => setList(all.filter((x) => x.kind === 'b7_social_caption')));
  }, []);

  const add = async () => {
    if (!body.trim()) return;
    const it: Caption = {id: newCommUid('cap'), kind: 'b7_social_caption', category, platform, tags, body};
    await dbPut('toolState', it);
    setList((p) => [it, ...p]);
  };

  const visible = q.trim() ? list.filter((c) => `${c.category} ${c.platform} ${c.tags} ${c.body}`.toLowerCase().includes(q.toLowerCase())) : list;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Platform<input value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Tags<input value={tags} onChange={(e) => setTags(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Caption</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search captions..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {visible.map((c) => (
            <div key={c.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-start gap-2">
              <div><strong>{c.category}</strong> · [{c.platform}] <span className="text-slate-500">{c.tags}</span><p className="mt-1 whitespace-pre-wrap">{c.body}</p></div>
              <div className="flex gap-2 shrink-0"><button type="button" onClick={() => navigator.clipboard?.writeText(c.body)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Copy</button><button type="button" onClick={async () => { await dbDelete('toolState', c.id); setList((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #673 Announcement Maker
const AnnouncementMakerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [category, setCategory] = useState<'School' | 'Event' | 'Business' | 'Community' | 'Personal'>('Community');
  const [headline, setHeadline] = useState('Quarterly Neighbourhood Cleanup Day');
  const [dateTime, setDateTime] = useState('Saturday, 18 Oct · 09:00 AM');
  const [location, setLocation] = useState('Oakwood Park Main Gate');
  const [body, setBody] = useState('Join neighbours for a morning park refresh. Gloves and collection bags will be provided at the pavilion.');
  const [contact, setContact] = useState('Organiser: community@oakwood.example');

  const fullText = `[${category.toUpperCase()} ANNOUNCEMENT]\n${headline}\n\nWhen: ${dateTime}\nWhere: ${location}\n\n${body}\n\nContact: ${contact}`;

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText(`${category.toUpperCase()} NOTICE`, {x: 50, y: 775, size: 11, font: bold, color: rgb(0.15, 0.35, 0.78)});
    page.drawText(headline, {x: 50, y: 745, size: 20, font: bold, color: rgb(0.08, 0.1, 0.15)});
    page.drawText(`When: ${dateTime}`, {x: 50, y: 705, size: 12, font: regular});
    page.drawText(`Where: ${location}`, {x: 50, y: 685, size: 12, font: regular});
    page.drawText(body, {x: 50, y: 640, size: 12, font: regular, maxWidth: 495, lineHeight: 18});
    page.drawText(`Contact: ${contact}`, {x: 50, y: 510, size: 11, font: bold, color: rgb(0.3, 0.35, 0.4)});
    const bytes = await doc.save();
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'announcement.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Notice Template<select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>School</option><option>Event</option><option>Business</option><option>Community</option><option>Personal</option></select></label>
          <label>Headline<input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date &amp; Time<input value={dateTime} onChange={(e) => setDateTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Location<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-2">Details<textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-2">Contact Line<input value={contact} onChange={(e) => setContact(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-sans whitespace-pre-wrap">{fullText}</pre>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Printable PDF</button>
            <button type="button" onClick={() => downloadText(fullText, 'announcement.txt')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Download .txt</button>
            <button type="button" onClick={() => navigator.clipboard?.writeText(fullText)} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Copy Text</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #674 Invitation Text Builder
const InvitationTextBuilderB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [event, setEvent] = useState('Autumn Dinner Gathering');
  const [host, setHost] = useState('Aarav & Nina');
  const [date, setDate] = useState('Saturday, 25 October');
  const [time, setTime] = useState('7:00 PM');
  const [venue, setVenue] = useState('14 Maple Terrace, Apt 3B');
  const [rsvp, setRsvp] = useState('Reply by Wednesday (+1-555-0148)');
  const [notes, setNotes] = useState('Casual attire. Let us know about dietary preferences!');

  const invite = `You're Invited: ${event}\nHosted by: ${host}\n\n📅 Date: ${date}\n🕒 Time: ${time}\n📍 Venue: ${venue}\n✉️ RSVP: ${rsvp}${notes.trim() ? `\n\nNote: ${notes.trim()}` : ''}`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Event Name<input value={event} onChange={(e) => setEvent(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Host<input value={host} onChange={(e) => setHost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Time<input value={time} onChange={(e) => setTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Venue / Link<input value={venue} onChange={(e) => setVenue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>RSVP Details<input value={rsvp} onChange={(e) => setRsvp(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-3">Extra Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-sans whitespace-pre-wrap">{invite}</pre>
          <div className="flex gap-2">
            <button type="button" onClick={() => navigator.clipboard?.writeText(invite)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Copy Invitation</button>
            <button type="button" onClick={() => downloadText(invite, 'invitation.txt')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Download .txt</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #675 Conversation Notes Organiser
const ConversationNotesB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type ConvNote = {id: string; kind: 'b7_conv_note'; contactLabel: string; dateYmd: string; topic: string; summary: string; actions: string};
  const [notes, setNotes] = useState<ConvNote[]>([]);
  const [q, setQ] = useState('');
  const [contactLabel, setContactLabel] = useState('Samira (Vendor Lead)');
  const [dateYmd, setDateYmd] = useState(new Date().toISOString().slice(0, 10));
  const [topic, setTopic] = useState('Q4 Delivery Terms');
  const [summary, setSummary] = useState('Confirmed staggered delivery batches starting Nov 1.');
  const [actions, setActions] = useState('Send revised purchase order by Tuesday');

  useEffect(() => {
    dbGetAll<ConvNote>('toolState').then((all) => setNotes(all.filter((x) => x.kind === 'b7_conv_note').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const add = async () => {
    if (!contactLabel.trim() || !topic.trim()) return;
    const it: ConvNote = {id: newCommUid('cnote'), kind: 'b7_conv_note', contactLabel, dateYmd, topic, summary, actions};
    await dbPut('toolState', it);
    setNotes((p) => [it, ...p]);
  };

  const visible = q.trim() ? notes.filter((n) => `${n.contactLabel} ${n.topic} ${n.summary} ${n.actions}`.toLowerCase().includes(q.toLowerCase())) : notes;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Contact Label<input value={contactLabel} onChange={(e) => setContactLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Topic<input value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-3">Summary<textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-3">Follow-Up Actions<input value={actions} onChange={(e) => setActions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="sm:col-span-3 flex gap-2">
            <button type="button" onClick={add} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Note</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'conversation-notes.json', 'application/json')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversation notes..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {visible.map((n) => (
              <div key={n.id} className="py-2 flex justify-between items-start gap-2">
                <div><strong>{n.contactLabel}</strong> ({n.dateYmd}) — <strong>{n.topic}</strong><p className="mt-0.5">{n.summary}</p>{n.actions && <div className="text-blue-600 mt-0.5">Follow-up: {n.actions}</div>}</div>
                <button type="button" onClick={async () => { await dbDelete('toolState', n.id); setNotes((p) => p.filter((x) => x.id !== n.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07CommPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-664': return <EmailDomainCheckerB7 {...props} />;
    case 'b7-665': return <MessageCharCounterB7 {...props} />;
    case 'b7-666': return <SmsSegmentCalcB7 {...props} />;
    case 'b7-667': return <QrContactCardDesignerB7 {...props} />;
    case 'b7-668': return <SocialBioFormatterB7 {...props} />;
    case 'b7-669': return <SocialPostPlannerB7 {...props} />;
    case 'b7-670': return <HashtagOrganiserB7 {...props} />;
    case 'b7-671': return <HashtagFormatterB7 {...props} />;
    case 'b7-672': return <SocialCaptionOrganiserB7 {...props} />;
    case 'b7-673': return <AnnouncementMakerB7 {...props} />;
    case 'b7-674': return <InvitationTextBuilderB7 {...props} />;
    case 'b7-675': return <ConversationNotesB7 {...props} />;
    default: return null;
  }
}
