import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbGetById, dbPut, encryptJsonWithPassphrase} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseSupplyInventory,
  buildEmergencySmsText,
  EMERGENCY_NUMBERS,
  exportSafetyPackPdf,
  FIRST_AID_GUIDES,
  lookupEmergencyNumbers,
  PREPAREDNESS_TEMPLATES,
  sanitizeMailtoHref,
  sanitizeSmsHref,
  sanitizeTelHref,
  type ChecklistTemplateItem,
  type SupplyItem,
} from './batch11SafetyEngines';

interface ContactRow {
  id: string;
  fullName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  ice?: boolean;
  safetyCategory?: string;
  region?: string;
  notes?: string;
}

function cryptoHex(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// #1076 Emergency SOS Contact Launcher
const EmergencySosLauncherTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [countryIso, setCountryIso] = useState('US');
  const [showAllContacts, setShowAllContacts] = useState(false);
  const [sosNote, setSosNote] = useState('I need urgent assistance. Please call me back as soon as possible.');
  const [pendingAction, setPendingAction] = useState<{label: string; href: string; kind: 'tel' | 'sms'} | null>(null);

  useEffect(() => {
    dbGetAll<ContactRow>('contacts').then(setContacts);
  }, []);

  const displayedContacts = useMemo(
    () => (showAllContacts ? contacts : contacts.filter((c) => c.ice)),
    [contacts, showAllContacts]
  );
  const countryEntry = EMERGENCY_NUMBERS.find((e) => e.iso === countryIso) || EMERGENCY_NUMBERS[0];
  const localTelHref = sanitizeTelHref(countryEntry.general.split('/')[0].trim());

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Prepares explicit user-confirmed tel: call and sms: text links to your designated ICE contacts and verified national emergency numbers. Never places silent background calls or messages."
    >
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 flex flex-wrap justify-between items-center gap-2">
          <span>
            <strong>Important:</strong> Web browsers require explicit confirmation before handing off to your phone dialer or SMS app. If in immediate danger, dial local emergency services directly.
          </span>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b11-1083-emergency-number-reference')} className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold">
              Full Emergency Numbers (#1083)
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Local Official Emergency Dispatch</h3>
            <select value={countryIso} onChange={(e) => setCountryIso(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {EMERGENCY_NUMBERS.map((e) => <option key={e.iso} value={e.iso}>{e.country} ({e.general})</option>)}
            </select>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono">
              <div><strong>{countryEntry.country}</strong> · General: <strong>{countryEntry.general}</strong></div>
              <div className="text-[11px] text-slate-500">Police: {countryEntry.police} · Ambulance: {countryEntry.ambulance} · Fire: {countryEntry.fire}</div>
            </div>
            {localTelHref && (
              <button
                type="button"
                onClick={() => setPendingAction({label: `Call ${countryEntry.country} Emergency (${countryEntry.general.split('/')[0].trim()})`, href: localTelHref, kind: 'tel'})}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-bold"
              >
                Prepare Emergency Call
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Designated ICE Contacts ({displayedContacts.length})</h3>
            <div className="flex gap-2">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={showAllContacts} onChange={(e) => setShowAllContacts(e.target.checked)} /> Show all saved contacts
              </label>
              {onOpenTool && (
                <button type="button" onClick={() => onOpenTool('b11-1082-emergency-contact-directory')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                  Manage ICE Contacts (#1082)
                </button>
              )}
            </div>
          </div>
          <input value={sosNote} onChange={(e) => setSosNote(e.target.value)} placeholder="Pre-filled SMS message..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {displayedContacts.length === 0 ? (
            <div className="text-slate-500 py-3">No ICE contacts marked yet. Open #1082 Emergency Contact Directory to add or mark ICE contacts.</div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {displayedContacts.map((c) => {
                const tel = sanitizeTelHref(c.phone);
                const sms = sanitizeSmsHref(c.phone, sosNote);
                return (
                  <div key={c.id} className="py-2.5 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      {c.ice && <span className="mr-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">ICE</span>}
                      <strong>{c.fullName}</strong> · <span className="font-mono">{c.phone || 'No phone'}</span>
                    </div>
                    <div className="flex gap-2">
                      {tel && (
                        <button type="button" onClick={() => setPendingAction({label: `Call ${c.fullName} (${c.phone})`, href: tel, kind: 'tel'})} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
                          Call
                        </button>
                      )}
                      {sms && (
                        <button type="button" onClick={() => setPendingAction({label: `Text ${c.fullName} (${c.phone})`, href: sms, kind: 'sms'})} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">
                          Prepare SMS
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {pendingAction && (
          <div className="rounded-xl border-2 border-amber-500 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2">
            <div className="font-bold text-sm">Confirm External Action</div>
            <div>Ready to open device {pendingAction.kind === 'tel' ? 'dialer' : 'SMS composer'}: <strong className="font-mono">{pendingAction.label}</strong></div>
            <div className="flex gap-2 pt-1">
              <a href={pendingAction.href} onClick={() => setPendingAction(null)} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-bold">
                Confirm &amp; Launch {pendingAction.kind.toUpperCase()}
              </a>
              <button type="button" onClick={() => setPendingAction(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1077 Emergency Information Card
interface IceCardState {
  id: string;
  kind: 'b11_ice_card';
  fullName: string;
  preferredLanguage: string;
  iceName: string;
  icePhone: string;
  altIceName: string;
  altIcePhone: string;
  bloodGroupVoluntary: string;
  allergiesVoluntary: string;
  criticalNotes: string;
}

const EmergencyInfoCardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [card, setCard] = useState<IceCardState>({
    id: 'b11_ice_card',
    kind: 'b11_ice_card',
    fullName: '',
    preferredLanguage: 'English',
    iceName: '',
    icePhone: '',
    altIceName: '',
    altIcePhone: '',
    bloodGroupVoluntary: '',
    allergiesVoluntary: '',
    criticalNotes: '',
  });
  const [savedBanner, setSavedBanner] = useState('');

  useEffect(() => {
    dbGetById<IceCardState>('toolState', 'b11_ice_card').then((saved) => {
      if (saved) setCard(saved);
    });
  }, []);

  const saveCard = async () => {
    await dbPut('toolState', card);
    setSavedBanner('Saved offline to local browser storage.');
    setTimeout(() => setSavedBanner(''), 2500);
  };

  const exportPdf = async () => {
    const bytes = await exportSafetyPackPdf('EMERGENCY INFORMATION CARD (VOLUNTARY)', [
      {
        heading: 'Identity & Language',
        lines: [`Full Name: ${card.fullName || 'Not specified'}`, `Preferred Language: ${card.preferredLanguage || 'Not specified'}`],
      },
      {
        heading: 'In Case of Emergency (ICE) Contacts',
        lines: [
          `Primary ICE: ${card.iceName || 'Not specified'} (${card.icePhone || 'No phone'})`,
          `Secondary ICE: ${card.altIceName || 'Not specified'} (${card.altIcePhone || 'No phone'})`,
        ],
      },
      {
        heading: 'Voluntary Medical & Critical Responder Notes',
        lines: [
          `Voluntary Blood Group: ${card.bloodGroupVoluntary || 'Not specified'}`,
          `Allergies / Conditions: ${card.allergiesVoluntary || 'None listed'}`,
          `Notes: ${card.criticalNotes || 'None listed'}`,
        ],
      },
    ]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'emergency-info-card.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Voluntary offline Emergency Information Card stored locally in IndexedDB with printable card preview and PDF/JSON export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Full Name<input value={card.fullName} onChange={(e) => setCard({...card, fullName: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Preferred Language<input value={card.preferredLanguage} onChange={(e) => setCard({...card, preferredLanguage: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Primary ICE Contact Name<input value={card.iceName} onChange={(e) => setCard({...card, iceName: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Primary ICE Phone<input value={card.icePhone} onChange={(e) => setCard({...card, icePhone: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Secondary ICE Name<input value={card.altIceName} onChange={(e) => setCard({...card, altIceName: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Secondary ICE Phone<input value={card.altIcePhone} onChange={(e) => setCard({...card, altIcePhone: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Voluntary Blood Group<input value={card.bloodGroupVoluntary} onChange={(e) => setCard({...card, bloodGroupVoluntary: e.target.value})} placeholder="Optional" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Voluntary Allergies / Alerts<input value={card.allergiesVoluntary} onChange={(e) => setCard({...card, allergiesVoluntary: e.target.value})} placeholder="Optional" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-2">Critical Instructions / Responder Notes<textarea value={card.criticalNotes} onChange={(e) => setCard({...card, criticalNotes: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={saveCard} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Offline</button>
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export PDF Card</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(card, null, 2), 'emergency-info-card.json', 'application/json')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
          <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Print Card</button>
          {savedBanner && <span className="text-emerald-600 font-semibold">{savedBanner}</span>}
        </div>

        <div className="rounded-xl border-2 border-rose-500 bg-white dark:bg-slate-900 p-4 space-y-1 font-mono">
          <div className="font-sans font-bold text-rose-700 dark:text-rose-400">PRINTABLE ICE CARD PREVIEW</div>
          <div><strong>{card.fullName || '[Your Name]'}</strong> · Language: {card.preferredLanguage || 'N/A'}</div>
          <div>Primary ICE: {card.iceName || '—'} ({card.icePhone || '—'})</div>
          {card.altIceName && <div>Secondary ICE: {card.altIceName} ({card.altIcePhone})</div>}
          <div>Voluntary Alerts: {card.allergiesVoluntary || 'None listed'} {card.bloodGroupVoluntary ? `· Blood: ${card.bloodGroupVoluntary}` : ''}</div>
          {card.criticalNotes && <div>Notes: {card.criticalNotes}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #1078 Emergency Message Builder
const EmergencyMessageBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const PRESETS = [
    {title: 'Need Assistance', note: 'I need assistance and would appreciate a callback or pickup if possible.'},
    {title: 'Delayed / Running Late', note: 'Sharing an update: I am delayed due to transport/weather and expect to check in shortly.'},
    {title: 'Lost / Disoriented', note: 'I have lost my bearings. Staying in a safe well-lit area while waiting to connect.'},
    {title: 'Safe Check-In', note: 'Checking in to confirm I arrived safely and all is well.'},
  ];
  const [presetTitle, setPresetTitle] = useState(PRESETS[0].title);
  const [customNote, setCustomNote] = useState(PRESETS[0].note);
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [coordsText, setCoordsText] = useState('');
  const [geoStatus, setGeoStatus] = useState('');
  const [confirmSms, setConfirmSms] = useState(false);

  const builtText = useMemo(
    () => buildEmergencySmsText({presetTitle, customNote, coordsText, contactName}),
    [presetTitle, customNote, coordsText, contactName]
  );

  const fetchLocationOnce = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('Geolocation API is unavailable in this browser.');
      return;
    }
    setGeoStatus('Requesting location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (±${Math.round(pos.coords.accuracy)}m)`;
        setCoordsText(c);
        setGeoStatus(`Included: ${c}`);
      },
      (err) => setGeoStatus(`Location unavailable: ${err.message}`),
      {enableHighAccuracy: true, timeout: 10000}
    );
  };

  const smsHref = sanitizeSmsHref(phone, builtText);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={builtText} explanation="Builds structured messages for manual copy, SMS, or Web Share. Coordinates are only requested when you explicitly click the location button.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => { setPresetTitle(p.title); setCustomNote(p.note); }}
              className={`px-3 py-1.5 rounded-lg border font-medium ${presetTitle === p.title ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {p.title}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Recipient Name (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Recipient Phone for sms: link" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <textarea value={customNote} onChange={(e) => setCustomNote(e.target.value)} rows={3} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={fetchLocationOnce} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-medium">
              Include Current Coordinates (Optional)
            </button>
            {coordsText && (
              <button type="button" onClick={() => { setCoordsText(''); setGeoStatus('Coordinates cleared.'); }} className="px-2.5 py-1.5 rounded text-rose-600">
                Clear Coordinates
              </button>
            )}
            {geoStatus && <span className="font-mono text-slate-500">{geoStatus}</span>}
          </div>
          <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap text-[11px]">{builtText}</pre>
          <div className="flex flex-wrap gap-2">
            {smsHref && (
              <button type="button" onClick={() => setConfirmSms(true)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
                Prepare SMS Hand-off
              </button>
            )}
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button type="button" onClick={() => navigator.share({title: presetTitle, text: builtText}).catch(() => {})} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">
                Share via System Sheet
              </button>
            )}
          </div>
          {confirmSms && smsHref && (
            <div className="p-3 rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap justify-between items-center gap-2">
              <span>Confirm opening SMS composer for <strong className="font-mono">{phone}</strong>?</span>
              <div className="flex gap-2">
                <a href={smsHref} onClick={() => setConfirmSms(false)} className="px-3 py-1.5 rounded bg-blue-600 text-white font-bold">Open SMS App</a>
                <button type="button" onClick={() => setConfirmSms(false)} className="px-3 py-1.5 rounded border border-slate-300">Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1079 Safety Check-In Planner
interface CheckInPlan {
  id: string;
  kind: 'b11_safety_checkin';
  title: string;
  trustedContact: string;
  dueLocal: string;
  location?: string;
  instructions?: string;
  notifiedDue?: boolean;
  status: 'Scheduled' | 'Checked In';
}

const SafetyCheckInPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plans, setPlans] = useState<CheckInPlan[]>([]);
  const [title, setTitle] = useState('Evening commute check-in');
  const [trustedContact, setTrustedContact] = useState('');
  const [dueLocal, setDueLocal] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [location, setLocation] = useState('');
  const [instructions, setInstructions] = useState('');
  const [notifPerm, setNotifPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'));

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('toolState').then((rows) =>
      setPlans(rows.filter((r) => r.kind === 'b11_safety_checkin') as CheckInPlan[])
    );
  }, []);

  useEffect(() => {
    if (plans.length === 0) return;
    const id = setInterval(() => {
      const now = Date.now();
      plans.forEach((p) => {
        if (p.status !== 'Scheduled' || p.notifiedDue || !p.dueLocal) return;
        const dueMs = new Date(p.dueLocal).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= now) {
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(`Safety Check-In Due: ${p.title}`, {
              body: `Expected by ${p.dueLocal.replace('T', ' ')} · Contact: ${p.trustedContact}`,
            });
          }
          const updated: CheckInPlan = {...p, notifiedDue: true};
          void dbPut('toolState', updated);
          setPlans((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        }
      });
    }, 5000);
    return () => clearInterval(id);
  }, [plans]);

  const addPlan = async () => {
    const rec: CheckInPlan = {
      id: `sci_${Date.now()}_${cryptoHex()}`,
      kind: 'b11_safety_checkin',
      title: title.trim() || 'Safety Check-In',
      trustedContact: trustedContact.trim() || 'Trusted contact',
      dueLocal,
      location: location.trim() || undefined,
      instructions: instructions.trim() || undefined,
      notifiedDue: false,
      status: 'Scheduled',
    };
    await dbPut('toolState', rec);
    setPlans((p) => [rec, ...p]);
    setLocation('');
    setInstructions('');
  };

  const requestNotif = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setNotifPerm(res);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
          <strong>Browser Lifecycle Limitation:</strong> Web apps cannot guarantee alarm delivery or automatic notifications if this browser tab is closed or your phone OS suspends background tabs. Always set a native phone alarm or tell a trusted contact directly for critical check-ins.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Check-in label" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={trustedContact} onChange={(e) => setTrustedContact(e.target.value)} placeholder="Trusted contact name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="datetime-local" value={dueLocal} onChange={(e) => setDueLocal(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Optional location / route" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Follow-up instructions if missed (e.g. Call sibling, check hotel front desk)..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={addPlan} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Add Check-In Plan</button>
            <button type="button" onClick={requestNotif} disabled={notifPerm === 'unsupported'} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
              Browser Notification Permission: {notifPerm}
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {plans.length === 0 ? <div className="text-slate-500">No planned check-ins saved.</div> : plans.map((p) => {
            const isOverdue = p.status === 'Scheduled' && p.dueLocal && new Date(p.dueLocal).getTime() <= Date.now();
            return (
              <div key={p.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{p.title}</strong> · Due: <span className="font-mono">{p.dueLocal.replace('T', ' ')}</span> · With: {p.trustedContact}
                  {p.location && <span> · Location: {p.location}</span>}
                  {' · '}
                  <span className={p.status === 'Checked In' ? 'text-emerald-600 font-bold' : isOverdue ? 'text-rose-600 font-bold' : 'text-amber-600 font-bold'}>
                    {p.status === 'Scheduled' && isOverdue ? 'Due Now' : p.status}
                  </span>
                  {p.instructions && <div className="text-slate-500">Follow-up: {p.instructions}</div>}
                </div>
                <div className="flex gap-2">
                  {p.status !== 'Checked In' && (
                    <button type="button" onClick={async () => { const u = {...p, status: 'Checked In' as const}; await dbPut('toolState', u); setPlans((x) => x.map((i) => (i.id === u.id ? u : i))); }} className="text-emerald-600 font-semibold">Mark Checked In</button>
                  )}
                  <button type="button" onClick={async () => { await dbDelete('toolState', p.id); setPlans((x) => x.filter((i) => i.id !== p.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1080 Personal Safety Timer
const PersonalSafetyTimerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [minutes, setMinutes] = useState(15);
  const [endMs, setEndMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [status, setStatus] = useState<'idle' | 'running' | 'overdue' | 'safe'>('idle');

  useEffect(() => {
    if (status !== 'running' || endMs === null) return;
    const id = setInterval(() => {
      const rem = Math.ceil((endMs - Date.now()) / 1000);
      if (rem <= 0) {
        setRemainingSec(0);
        setStatus('overdue');
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification('Personal Safety Timer Overdue', {body: 'Check in and press Mark Safe in EVERYTHING.'});
        }
      } else {
        setRemainingSec(rem);
      }
    }, 500);
    return () => clearInterval(id);
  }, [status, endMs]);

  const startTimer = () => {
    const target = Date.now() + Math.max(1, minutes) * 60000;
    setEndMs(target);
    setRemainingSec(Math.max(1, minutes) * 60);
    setStatus('running');
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
          <strong>Important Browser Limitation:</strong> This countdown runs only while this browser/tab stays active in memory. It does NOT automatically contact emergency services or third parties when expired.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-center space-y-4">
          <div className="font-mono text-4xl font-bold">{status === 'running' ? `${mm}:${ss}` : status === 'overdue' ? '00:00 — CHECK IN' : `${String(minutes).padStart(2, '0')}:00`}</div>
          {endMs && status === 'running' && (
            <div className="text-slate-500 font-mono">Expected finish: {new Date(endMs).toLocaleTimeString()}</div>
          )}
          {status === 'overdue' && <div className="p-3 rounded-lg bg-rose-100 text-rose-800 font-bold">Timer elapsed! Please confirm you are safe or contact a trusted person.</div>}
          {status === 'safe' && <div className="p-3 rounded-lg bg-emerald-100 text-emerald-800 font-bold">Marked Safe at {new Date().toLocaleTimeString()}.</div>}
          <div className="flex flex-wrap justify-center gap-2 items-center">
            <input type="number" min={1} max={720} value={minutes} onChange={(e) => setMinutes(Number(e.target.value) || 15)} disabled={status === 'running'} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center" />
            <button type="button" onClick={startTimer} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Start Safety Timer</button>
            <button type="button" onClick={() => { setStatus('safe'); setEndMs(null); }} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Mark Safe</button>
            <button type="button" onClick={() => { setStatus('idle'); setEndMs(null); setRemainingSec(0); }} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1081 Journey Check-In Log
interface JourneyLogEntry {
  id: string;
  kind: 'b11_journey_log';
  origin: string;
  destination: string;
  mode: string;
  expectedArrival: string;
  trustedPerson: string;
  notes?: string;
  coordsSnapshot?: string;
  status: 'In Transit' | 'Arrived Safe';
  confirmedAt?: string;
}

const JourneyCheckInLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<JourneyLogEntry[]>([]);
  const [origin, setOrigin] = useState('Home');
  const [destination, setDestination] = useState('');
  const [mode, setMode] = useState('Public Transit');
  const [expectedArrival, setExpectedArrival] = useState('');
  const [trustedPerson, setTrustedPerson] = useState('');
  const [notes, setNotes] = useState('');
  const [coordsSnapshot, setCoordsSnapshot] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('toolState').then((rows) =>
      setLogs(rows.filter((r) => r.kind === 'b11_journey_log') as JourneyLogEntry[])
    );
  }, []);

  const captureGpsOnce = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Geolocation unavailable in this browser.');
      return;
    }
    setGpsStatus('Requesting one-time coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`;
        setCoordsSnapshot(c);
        setGpsStatus(`Captured: ${c}`);
      },
      (err) => setGpsStatus(err.message),
      {enableHighAccuracy: true, timeout: 10000}
    );
  };

  const addJourney = async () => {
    if (!destination.trim()) return;
    const rec: JourneyLogEntry = {
      id: `jrn_${Date.now()}_${cryptoHex()}`,
      kind: 'b11_journey_log',
      origin: origin.trim() || 'Start',
      destination: destination.trim(),
      mode,
      expectedArrival: expectedArrival || 'Not set',
      trustedPerson: trustedPerson.trim() || 'None',
      notes: notes.trim() || undefined,
      coordsSnapshot: coordsSnapshot || undefined,
      status: 'In Transit',
    };
    await dbPut('toolState', rec);
    setLogs((p) => [rec, ...p]);
    setDestination('');
    setNotes('');
    setCoordsSnapshot('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline journey record for logging departure, route, expected arrival, notes, and optional one-click GPS checkpoint. Does NOT perform continuous background GPS tracking.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Departure" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={mode} onChange={(e) => setMode(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Public Transit</option><option>Walking</option><option>Driving</option><option>Rideshare / Taxi</option><option>Flight / Rail</option>
          </select>
          <input type="datetime-local" value={expectedArrival} onChange={(e) => setExpectedArrival(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={trustedPerson} onChange={(e) => setTrustedPerson(e.target.value)} placeholder="Notified contact" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Check-in notes (vehicle, platform, gate)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="sm:col-span-3 flex flex-wrap gap-2 items-center">
            <button type="button" onClick={captureGpsOnce} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Attach One-Shot GPS Point (Optional)</button>
            {gpsStatus && <span className="font-mono text-slate-500">{gpsStatus}</span>}
            <button type="button" onClick={addJourney} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold ml-auto">Log Journey</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {logs.length === 0 ? <div className="text-slate-500">No journeys logged.</div> : logs.map((l) => (
            <div key={l.id} className="py-2.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong>{l.origin} → {l.destination}</strong> ({l.mode}) · ETA: <span className="font-mono">{l.expectedArrival}</span> · Contact: {l.trustedPerson}
                {l.coordsSnapshot && <div className="font-mono text-[11px] text-slate-500">Start Coords: {l.coordsSnapshot}</div>}
                {l.notes && <div className="text-slate-500">Notes: {l.notes}</div>}
                <div className={l.status === 'Arrived Safe' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>{l.status}{l.confirmedAt ? ` (${l.confirmedAt.slice(0, 16).replace('T', ' ')})` : ''}</div>
              </div>
              <div className="flex gap-2">
                {l.status !== 'Arrived Safe' && (
                  <button type="button" onClick={async () => { const u = {...l, status: 'Arrived Safe' as const, confirmedAt: new Date().toISOString()}; await dbPut('toolState', u); setLogs((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold">
                    Confirm Arrival
                  </button>
                )}
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1082 Emergency Contact Directory
const EmergencyContactDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [region, setRegion] = useState('');
  const [notes, setNotes] = useState('');
  const [safetyCategory, setSafetyCategory] = useState('Family / ICE');
  const [ice, setIce] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<ContactRow>('contacts').then(setContacts);
  }, []);

  const add = async () => {
    if (!fullName.trim()) return;
    const rec: ContactRow = {
      id: `cnt_${Date.now()}_${cryptoHex()}`,
      fullName: fullName.trim(),
      org: safetyCategory,
      title: safetyCategory,
      phone: phone.trim(),
      email: email.trim(),
      region: region.trim() || undefined,
      notes: notes.trim() || undefined,
      ice,
      safetyCategory,
    };
    await dbPut('contacts', rec);
    setContacts((p) => [rec, ...p]);
    setFullName(''); setPhone(''); setEmail(''); setRegion(''); setNotes('');
  };

  const filtered = contacts.filter((c) => !search || `${c.fullName} ${c.phone} ${c.org} ${c.region || ''} ${c.notes || ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Syncs directly with your shared IndexedDB Contacts store so ICE contacts appear seamlessly in the SOS Launcher (#1076) and Contact Manager.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Contact Name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={safetyCategory} onChange={(e) => setSafetyCategory(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Family / ICE</option><option>Medical / Clinic</option><option>Local Authority</option><option>Neighbour / Trusted</option>
          </select>
          <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add Contact</button>
          <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Country / Region (optional)" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (extension, language spoken, hours)..." className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <label className="sm:col-span-5 inline-flex items-center gap-2"><input type="checkbox" checked={ice} onChange={(e) => setIce(e.target.checked)} /> Designate as Emergency (ICE) Contact</label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <strong>Emergency Contacts ({filtered.length})</strong>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((c) => {
              const tel = sanitizeTelHref(c.phone);
              const mail = sanitizeMailtoHref(c.email);
              return (
                <div key={c.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    {c.ice && <span className="mr-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">ICE</span>}
                    <strong>{c.fullName}</strong> ({c.safetyCategory || c.org || 'General'}) · <span className="font-mono">{c.phone}</span>
                    {c.region && <span className="text-slate-500"> · {c.region}</span>}
                    {c.notes && <div className="text-slate-500">{c.notes}</div>}
                  </div>
                  <div className="flex gap-3">
                    {tel && <a href={tel} className="text-blue-600 font-semibold hover:underline">Call</a>}
                    {mail && <a href={mail} className="text-blue-600 hover:underline">Email</a>}
                    <button type="button" onClick={async () => { const u = {...c, ice: !c.ice}; await dbPut('contacts', u); setContacts((p) => p.map((x) => (x.id === u.id ? u : x))); }} className="text-amber-600">
                      {c.ice ? 'Unmark ICE' : 'Mark ICE'}
                    </button>
                    <button type="button" onClick={async () => { await dbDelete('contacts', c.id); setContacts((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1083 Emergency Number Reference
const EmergencyNumberReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState('');
  const list = useMemo(() => lookupEmergencyNumbers(query), [query]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Verified offline international emergency dispatch directory. Always double-check local municipal or regional numbers before travelling.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
          If your destination country or sub-region is not listed below, regional data is intentionally marked unavailable rather than guessed — confirm with local official authorities or your embassy.
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search country, ISO code (e.g. JP, IN, DE), or number (112, 911)..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-2.5">Country / Region</th>
                <th className="p-2.5">General</th>
                <th className="p-2.5">Police</th>
                <th className="p-2.5">Ambulance</th>
                <th className="p-2.5">Fire</th>
                <th className="p-2.5">Source / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
              {list.length === 0 ? (
                <tr><td colSpan={6} className="p-4 text-center font-sans text-slate-500">Regional information unavailable for "{query}" — verify directly with local official authorities.</td></tr>
              ) : list.map((e) => (
                <tr key={e.iso}>
                  <td className="p-2.5 font-sans font-bold">{e.country} ({e.iso})</td>
                  <td className="p-2.5 font-bold text-rose-600">{e.general}</td>
                  <td className="p-2.5">{e.police}</td>
                  <td className="p-2.5">{e.ambulance}</td>
                  <td className="p-2.5">{e.fire}</td>
                  <td className="p-2.5 font-sans text-slate-500">{e.source}{e.notes ? ` · ${e.notes}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #1084 First Aid Quick Reference
const FirstAidQuickReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [selectedId, setSelectedId] = useState(FIRST_AID_GUIDES[0].id);
  const guide = FIRST_AID_GUIDES.find((g) => g.id === selectedId) || FIRST_AID_GUIDES[0];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Offline general first-aid reference. Informational only — NOT a medical diagnosis tool and NOT a substitute for certified Red Cross / St John training or emergency medical responders.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 font-semibold">
          Call local emergency services (e.g. 911 / 112 / 999 / 000) immediately in any life-threatening emergency before or alongside first aid.
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FIRST_AID_GUIDES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSelectedId(g.id)}
              className={`px-3 py-1.5 rounded-lg border font-medium ${selectedId === g.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {g.title}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-base font-bold">{guide.title}</h3>
            <span className="font-mono text-[11px] text-slate-500">Guidance reviewed: {guide.lastReviewed}</span>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-amber-800 dark:text-amber-300">{guide.severityBanner}</div>
          <div className="space-y-1.5">
            <div className="font-bold">Action Steps:</div>
            <ol className="list-decimal pl-5 space-y-1">
              {guide.steps.map((s, idx) => <li key={idx}>{s}</li>)}
            </ol>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="font-bold text-rose-700 dark:text-rose-400">What NOT to Do:</div>
            <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-300">
              {guide.doNot.map((d, idx) => <li key={idx}>{d}</li>)}
            </ul>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1085 First Aid Kit Checklist
const FirstAidKitChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<SupplyItem[]>([]);
  const [lastInspectedYmd, setLastInspectedYmd] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [minTarget, setMinTarget] = useState(2);
  const [expiryYmd, setExpiryYmd] = useState('2027-06-30');
  const [location, setLocation] = useState('Home Hallway Kit');

  useEffect(() => {
    dbGetById<{items?: SupplyItem[]; lastInspectedYmd?: string}>('toolState', 'b11_firstaid_kit').then((saved) => {
      if (saved?.items) setItems(saved.items);
      if (saved?.lastInspectedYmd) setLastInspectedYmd(saved.lastInspectedYmd);
    });
  }, []);

  const persist = async (next: SupplyItem[], inspected = lastInspectedYmd) => {
    setItems(next);
    setLastInspectedYmd(inspected);
    await dbPut('toolState', {id: 'b11_firstaid_kit', kind: 'b11_firstaid_kit', items: next, lastInspectedYmd: inspected});
  };

  const loadStarter = () => {
    persist([
      {id: `fa_${cryptoHex()}`, name: 'Sterile Adhesive Bandages (Assorted)', category: 'Wound Care', qty: 20, minTarget: 20, expiryYmd: '2028-01-01', location: 'Main Kit'},
      {id: `fa_${cryptoHex()}`, name: 'Antiseptic Wipes', category: 'Disinfectant', qty: 4, minTarget: 10, expiryYmd: '2027-03-15', location: 'Main Kit'},
      {id: `fa_${cryptoHex()}`, name: 'Disposable Nitrile Gloves (Pairs)', category: 'Protection', qty: 2, minTarget: 4, expiryYmd: '2028-06-01', location: 'Main Kit'},
      {id: `fa_${cryptoHex()}`, name: 'Saline Eyewash Pods', category: 'Eye Care', qty: 0, minTarget: 2, expiryYmd: '2026-01-01', location: 'Main Kit'},
    ]);
  };

  const summary = useMemo(() => analyseSupplyInventory(items), [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Items</div><div className="text-lg font-bold">{summary.totalItems}</div></div>
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-rose-700 dark:text-rose-300">Missing (0)</div><div className="text-lg font-bold">{summary.missing.length}</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-amber-700 dark:text-amber-300">Below Target</div><div className="text-lg font-bold">{summary.lowStock.length}</div></div>
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-rose-700 dark:text-rose-300">Expired</div><div className="text-lg font-bold">{summary.expired.length}</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-amber-700 dark:text-amber-300">Expiring (&lt;30d)</div><div className="text-lg font-bold">{summary.expiringSoon.length}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0} value={qty} onChange={(e) => setQty(Number(e.target.value))} placeholder="Qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" min={1} value={minTarget} onChange={(e) => setMinTarget(Number(e.target.value))} placeholder="Target" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Storage location" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) return;
              persist([{id: `fa_${cryptoHex()}`, name: name.trim(), category: 'Kit', qty, minTarget, expiryYmd, location: location.trim() || 'Main Kit'}, ...items]);
              setName('');
            }}
            className="sm:col-span-6 h-8 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            Add Item
          </button>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={loadStarter} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Load Starter Kit List</button>
          <button type="button" onClick={() => persist(items, new Date().toISOString().slice(0, 10))} className="px-3 py-1.5 rounded border border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold">Mark Kit Inspected Today</button>
          <span className="font-mono text-slate-500 ml-auto">Last Inspected: <strong>{lastInspectedYmd || 'Not recorded'}</strong></span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="text-slate-500">No kit items tracked yet.</div> : items.map((item) => (
            <div key={item.id} className="py-2 flex flex-wrap justify-between items-center gap-2 font-mono">
              <div>
                <strong className="font-sans">{item.name}</strong> · Qty: <strong>{item.qty}</strong>/{item.minTarget} · Loc: {item.location || 'Kit'} · Exp: {item.expiryYmd || 'N/A'}
                {summary.expired.includes(item) && <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-sans font-bold text-[10px]">EXPIRED</span>}
                {summary.expiringSoon.includes(item) && <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-sans font-bold text-[10px]">EXPIRING SOON</span>}
                {summary.missing.includes(item) && <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-sans font-bold text-[10px]">MISSING</span>}
                {summary.lowStock.includes(item) && <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-sans font-bold text-[10px]">LOW</span>}
              </div>
              <div className="flex gap-2 items-center font-sans">
                <button type="button" onClick={() => persist(items.map((x) => (x.id === item.id ? {...x, qty: Math.max(0, x.qty - 1)} : x)))} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">-</button>
                <button type="button" onClick={() => persist(items.map((x) => (x.id === item.id ? {...x, qty: x.qty + 1} : x)))} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700">+</button>
                <button type="button" onClick={() => persist(items.filter((x) => x.id !== item.id))} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1086 Medical Emergency Information Organiser
interface MedEmergencyState {
  id: string;
  kind: 'b11_med_info';
  conditions: string;
  medications: string;
  allergies: string;
  physicianContact: string;
  insuranceNote: string;
  documentRef?: string;
  iceInstructions: string;
}

const MedicalEmergencyOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<MedEmergencyState>({
    id: 'b11_med_info',
    kind: 'b11_med_info',
    conditions: '',
    medications: '',
    allergies: '',
    physicianContact: '',
    insuranceNote: '',
    documentRef: '',
    iceInstructions: '',
  });
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    dbGetById<MedEmergencyState>('toolState', 'b11_med_info').then((s) => { if (s) setInfo(s); });
  }, []);

  const saveLocal = async () => {
    await dbPut('toolState', info);
    setStatus('Saved locally in IndexedDB.');
  };

  const exportEncrypted = async () => {
    if (passphrase.length < 6) {
      setStatus('Enter an encryption passphrase of at least 6 characters.');
      return;
    }
    const payload = await encryptJsonWithPassphrase(info, passphrase);
    downloadText(payload, 'medical-emergency-info.enc.json', 'application/json');
    setStatus('Exported AES-256-GCM passphrase-encrypted backup.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Voluntary personal emergency medical organiser. Not a clinical diagnosis tool. Supports AES-256-GCM passphrase-encrypted offline JSON export.">
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300">
          <strong>Privacy &amp; Clinical Notice:</strong> Browser IndexedDB stores working drafts unencrypted in your local browser profile. Use the AES-256-GCM encrypted export option to keep portable copies protected. This organiser does not verify dosages or provide medical advice.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Allergies (Drug / Food / Environmental)<textarea value={info.allergies} onChange={(e) => setInfo({...info, allergies: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Current Medications<textarea value={info.medications} onChange={(e) => setInfo({...info, medications: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Declared Medical Conditions<textarea value={info.conditions} onChange={(e) => setInfo({...info, conditions: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Emergency Responder Instructions<textarea value={info.iceInstructions} onChange={(e) => setInfo({...info, iceInstructions: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Doctor / Clinic Contact<input value={info.physicianContact} onChange={(e) => setInfo({...info, physicianContact: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Insurance / Policy Reference<input value={info.insuranceNote} onChange={(e) => setInfo({...info, insuranceNote: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="sm:col-span-2">Medical Document / File References (Prescription copies, vaccination cards, vault path)<input value={info.documentRef || ''} onChange={(e) => setInfo({...info, documentRef: e.target.value})} placeholder="e.g. USB Encrypted Vault / Folder / Physical Binder..." className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={saveLocal} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Draft Locally</button>
          <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Passphrase (min 6 chars) for encrypted export" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-64" />
          <button type="button" onClick={exportEncrypted} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export Encrypted JSON</button>
          {status && <span className="text-emerald-600 font-semibold">{status}</span>}
        </div>
      </div>
    </ToolShell>
  );
};

// Shared Reusable Hazard Preparedness Planner (#1087, #1088, #1089, #1090, #1091, #1096)
export const PreparednessChecklistTool: React.FC<
  ToolComponentProps & {templateKey: keyof typeof PREPAREDNESS_TEMPLATES}
> = ({tool, onBack, onSelectSuite, onOpenTool, templateKey}) => {
  const tpl = PREPAREDNESS_TEMPLATES[templateKey];
  const stateId = `b11_prep_${templateKey}`;
  const [items, setItems] = useState<ChecklistTemplateItem[]>(() =>
    tpl.items.map((label, idx) => ({id: `it_${idx}`, label, done: false, note: ''}))
  );
  const [householdNotes, setHouseholdNotes] = useState('');
  const [lastTestedYmd, setLastTestedYmd] = useState('');
  const [newItemText, setNewItemText] = useState('');

  useEffect(() => {
    dbGetById<{items?: ChecklistTemplateItem[]; householdNotes?: string; lastTestedYmd?: string}>('toolState', stateId).then((s) => {
      if (s?.items && s.items.length > 0) setItems(s.items);
      if (s?.householdNotes !== undefined) setHouseholdNotes(s.householdNotes);
      if (s?.lastTestedYmd) setLastTestedYmd(s.lastTestedYmd);
    });
  }, [stateId]);

  const persist = async (nextItems: ChecklistTemplateItem[], nextNotes = householdNotes, testedYmd = lastTestedYmd) => {
    setItems(nextItems);
    setLastTestedYmd(testedYmd);
    await dbPut('toolState', {id: stateId, kind: stateId, items: nextItems, householdNotes: nextNotes, lastTestedYmd: testedYmd});
  };

  const completed = items.filter((i) => i.done).length;

  const exportPdf = async () => {
    const bytes = await exportSafetyPackPdf(tpl.title.toUpperCase(), [
      {heading: 'Safety Notice', lines: [tpl.banner]},
      {
        heading: `Checklist (${completed}/${items.length} Completed)`,
        lines: items.map((i) => `[${i.done ? 'X' : ' '}] ${i.label}`),
      },
      {heading: 'Household / Route / Shutoff Notes', lines: [householdNotes || 'No custom notes saved.', lastTestedYmd ? `Last Tested / Inspected: ${lastTestedYmd}` : '']},
    ]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${templateKey}-preparedness-plan.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 font-semibold flex flex-wrap justify-between items-center gap-2">
          <span>{tpl.banner}</span>
          {templateKey === 'travel' && onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b11-1083-emergency-number-reference')} className="px-2.5 py-1 rounded bg-rose-700 text-white">
              Destination Emergency Numbers (#1083)
            </button>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <strong>Readiness Progress: {completed} / {items.length}</strong>
            <div className="flex flex-wrap gap-2 items-center">
              {templateKey === 'outage' && (
                <label className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  Last Battery / Radio Test:
                  <input type="date" value={lastTestedYmd} onChange={(e) => persist(items, householdNotes, e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
              )}
              <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export PDF</button>
            </div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((item) => (
              <div key={item.id} className="py-2 flex justify-between items-center gap-2">
                <label className="inline-flex items-center gap-2.5 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => persist(items.map((x) => (x.id === item.id ? {...x, done: !x.done} : x)))}
                  />
                  <span className={item.done ? 'line-through text-slate-400' : ''}>{item.label}</span>
                </label>
                <button type="button" onClick={() => persist(items.filter((x) => x.id !== item.id))} className="text-rose-600">Remove</button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-2">
            <input value={newItemText} onChange={(e) => setNewItemText(e.target.value)} placeholder="Add custom preparedness step..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                if (!newItemText.trim()) return;
                persist([...items, {id: `it_${cryptoHex()}`, label: newItemText.trim(), done: false, note: ''}]);
                setNewItemText('');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Add Step
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Local Plan Specifics (Exits, Assembly Point, Safe Spots, Contacts)</div>
          <textarea
            value={householdNotes}
            onChange={(e) => {
              setHouseholdNotes(e.target.value);
              void dbPut('toolState', {id: stateId, kind: stateId, items, householdNotes: e.target.value, lastTestedYmd});
            }}
            rows={3}
            placeholder="Record specific assembly address, exit windows, gas/water valve locations, or accommodation notes..."
            className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11SafetyPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b11-1076': return <EmergencySosLauncherTool {...props} />;
    case 'b11-1077': return <EmergencyInfoCardTool {...props} />;
    case 'b11-1078': return <EmergencyMessageBuilderTool {...props} />;
    case 'b11-1079': return <SafetyCheckInPlannerTool {...props} />;
    case 'b11-1080': return <PersonalSafetyTimerTool {...props} />;
    case 'b11-1081': return <JourneyCheckInLogTool {...props} />;
    case 'b11-1082': return <EmergencyContactDirectoryTool {...props} />;
    case 'b11-1083': return <EmergencyNumberReferenceTool {...props} />;
    case 'b11-1084': return <FirstAidQuickReferenceTool {...props} />;
    case 'b11-1085': return <FirstAidKitChecklistTool {...props} />;
    case 'b11-1086': return <MedicalEmergencyOrganiserTool {...props} />;
    case 'b11-1087': return <PreparednessChecklistTool {...props} templateKey="fire" />;
    case 'b11-1088': return <PreparednessChecklistTool {...props} templateKey="earthquake" />;
    default: return null;
  }
}
