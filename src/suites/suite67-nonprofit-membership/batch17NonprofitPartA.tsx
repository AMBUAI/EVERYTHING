import React, {useMemo, useState} from 'react';
import {Bell, Download, Plus, Printer} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, createSharedReminderB14, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calcFundraisingProgress,
  checkDuplicateMember,
  detectVolunteerShiftOverlaps,
} from './batch17NonprofitEngines';

interface NpMemberRow extends Record<string, unknown> {
  id: string;
  kind: string;
  memberId: string;
  fullName: string;
  email: string;
  tier: string;
  status: string;
  joinedDate: string;
  notes: string;
}

interface NpRenewalRow extends Record<string, unknown> {
  id: string;
  kind: string;
  memberId: string;
  memberName: string;
  tier: string;
  startDate: string;
  expiryDate: string;
  status: string;
  notes: string;
}

interface NpShiftRow extends Record<string, unknown> {
  id: string;
  kind: string;
  volunteerName: string;
  roleTitle: string;
  eventOrProject: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  status: string;
}

interface NpVolHoursRow extends Record<string, unknown> {
  id: string;
  kind: string;
  volunteerName: string;
  projectTitle: string;
  dateYmd: string;
  hours: number;
  correctionNote: string;
}

interface NpDonationRow extends Record<string, unknown> {
  id: string;
  kind: string;
  donorName: string;
  anonymous: boolean;
  campaignName: string;
  amount: number;
  currency: string;
  dateYmd: string;
  method: string;
  notes: string;
}

interface NpCampaignRow extends Record<string, unknown> {
  id: string;
  kind: string;
  campaignName: string;
  category: string;
  targetAmount: number;
  deadlineDate: string;
  status: string;
  notes: string;
}

interface NpReceiptRow extends Record<string, unknown> {
  id: string;
  kind: string;
  receiptNo: string;
  donorDisplay: string;
  campaignName: string;
  amount: number;
  currency: string;
  dateYmd: string;
  orgName: string;
  note: string;
}

const DonationReceiptTool: React.FC = () => {
  const {showToast} = useApp();
  const {items: donations} = useLocalKindStore<NpDonationRow>('finance', 'b17_np_donation');
  const {items: receipts, saveItem: saveReceipt} = useLocalKindStore<NpReceiptRow>('finance', 'b17_np_receipt');
  const [selectedDonationId, setSelectedDonationId] = useState('');
  const [receiptNo, setReceiptNo] = useState(`RCP-${new Date().getFullYear()}-001`);
  const [orgName, setOrgName] = useState('Community Care Foundation');
  const [donorDisplay, setDonorDisplay] = useState('A. Patel');
  const [campaignName, setCampaignName] = useState('Annual Literacy Fund');
  const [amount, setAmount] = useState(250);
  const [currency, setCurrency] = useState('USD');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [note, setNote] = useState('Acknowledged with gratitude for charitable programme support.');

  const applyDonation = (id: string) => {
    setSelectedDonationId(id);
    const d = donations.find((x) => x.id === id);
    if (!d) return;
    setDonorDisplay(d.anonymous ? 'Anonymous Donor' : d.donorName || 'Donor');
    setCampaignName(d.campaignName || 'General Fund');
    setAmount(Number(d.amount || 0));
    setCurrency(d.currency || 'USD');
    setDateYmd(d.dateYmd || todayYmd());
  };

  const handleSaveAndExportPdf = async () => {
    if (!receiptNo.trim() || amount <= 0) {
      showToast('Enter receipt number and positive amount.', 'error');
      return;
    }
    await saveReceipt({receiptNo, donorDisplay, campaignName, amount, currency, dateYmd, orgName, note});
    const bytes = await generateStructuredPdf(
      `Donation Receipt — ${receiptNo}`,
      `${orgName} | Date: ${dateYmd}`,
      [
        {
          heading: 'Acknowledgement Details',
          lines: [
            `Receipt Number: ${receiptNo}`,
            `Donor: ${donorDisplay}`,
            `Campaign / Purpose: ${campaignName}`,
            `Amount Received: ${currency} ${amount.toFixed(2)}`,
            `Statement: ${note}`,
            'Notice: Local administrative acknowledgement template only — verify local statutory tax-deductible receipt rules before filing.',
          ],
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `receipt-${receiptNo}.pdf`);
    showToast('Receipt saved & PDF downloaded.', 'success');
  };

  const handleExportHtml = async () => {
    await saveReceipt({receiptNo, donorDisplay, campaignName, amount, currency, dateYmd, orgName, note});
    const html = buildHtmlDocumentBlob(
      `Donation Receipt ${receiptNo}`,
      `<h1>${escHtml(orgName)}</h1><h2>Donation Acknowledgement Receipt #${escHtml(receiptNo)}</h2>
      <table>
        <tr><th>Date</th><td>${escHtml(dateYmd)}</td></tr>
        <tr><th>Donor</th><td>${escHtml(donorDisplay)}</td></tr>
        <tr><th>Campaign</th><td>${escHtml(campaignName)}</td></tr>
        <tr><th>Amount</th><td><strong>${escHtml(currency)} ${amount.toFixed(2)}</strong></td></tr>
        <tr><th>Notes</th><td>${escHtml(note)}</td></tr>
      </table>
      <p class="muted">Generated locally as a record acknowledgement template. Not a legally certified statutory tax receipt unless countersigned per local charity regulation.</p>`
    );
    downloadBlob(html, `receipt-${receiptNo}.html`);
    showToast('Receipt HTML downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Generates local donation acknowledgement receipts (PDF/HTML). Does NOT certify tax deductibility under any statutory jurisdiction — confirm official charity registration phrasing locally." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        {donations.length > 0 && (
          <label className="block space-y-1">
            <span className="text-slate-500">Prefill from Saved Donation Record (optional)</span>
            <select value={selectedDonationId} onChange={(e) => applyDonation(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">-- Enter custom receipt details --</option>
              {donations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.dateYmd} · {d.anonymous ? 'Anonymous' : d.donorName} · {d.currency} {d.amount} ({d.campaignName})
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="text-slate-500">Receipt Number</span><input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-slate-500">Organisation Name</span><input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Receipt Date</span><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Donor Display Name</span><input value={donorDisplay} onChange={(e) => setDonorDisplay(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Campaign / Fund</span><input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1"><span className="text-slate-500">Currency</span><input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="col-span-2 space-y-1"><span className="text-slate-500">Amount</span><input type="number" step="0.01" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="sm:col-span-3 space-y-1"><span className="text-slate-500">Acknowledgement Statement</span><input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleSaveAndExportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Save & Export PDF</button>
          <button type="button" onClick={() => void handleExportHtml()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5"><Printer className="w-3.5 h-3.5" /> Export Printable HTML</button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Issued Local Receipt History ({receipts.length})</div>
        {receipts.length === 0 ? (
          <div className="text-slate-500">No receipts generated yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {receipts.map((r) => (
              <div key={r.id} className="py-2 flex justify-between items-center">
                <div><span className="font-mono font-semibold">{r.receiptNo}</span> — {r.donorDisplay} ({r.campaignName})</div>
                <div className="font-mono">{r.currency} {Number(r.amount).toFixed(2)} · {r.dateYmd}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const FundraisingTargetTrackerTool: React.FC = () => {
  const {items: campaigns} = useLocalKindStore<NpCampaignRow>('business', 'b17_np_campaign');
  const {items: donations} = useLocalKindStore<NpDonationRow>('finance', 'b17_np_donation');

  const progress = useMemo(
    () =>
      calcFundraisingProgress(
        campaigns.map((c) => ({id: c.id, campaignName: c.campaignName, targetAmount: Number(c.targetAmount || 0)})),
        donations.map((d) => ({campaignName: d.campaignName, amount: Number(d.amount || 0)}))
      ),
    [campaigns, donations]
  );

  const totalGoal = progress.reduce((s, r) => s + r.targetAmount, 0);
  const totalRaised = progress.reduce((s, r) => s + r.raisedAmount, 0);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Progress metrics are calculated strictly from recorded campaigns (#1686) and local donation entries (#1684) — live online pledge feeds are not connected." />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{campaigns.length}</div><div className="font-sans text-slate-500">Active Campaigns</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{totalRaised.toFixed(2)}</div><div className="font-sans text-slate-500">Recorded Donations Matched</div></div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-lg font-bold">{totalGoal > 0 ? ((totalRaised / totalGoal) * 100).toFixed(1) : '0.0'}%</div><div className="font-sans text-slate-600">Portfolio Attainment</div></div>
      </div>

      {progress.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500">
          Add campaigns in Fundraising Campaign Planner (#1686) and donations in Donation Register (#1684) to track progress automatically.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <MiniBarSvgChart data={progress.map((p) => ({label: p.campaignName, value: p.progressPct, color: p.progressPct >= 100 ? '#16a34a' : '#2563eb'}))} unit="%" />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Campaign</th><th className="py-2 pr-3">Target</th><th className="py-2 pr-3">Raised</th><th className="py-2 pr-3">Remaining</th><th className="py-2">Attainment</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {progress.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-sans font-semibold">{p.campaignName}</td>
                    <td className="py-2 pr-3">{p.targetAmount.toFixed(2)}</td>
                    <td className="py-2 pr-3 text-emerald-700 dark:text-emerald-400">{p.raisedAmount.toFixed(2)}</td>
                    <td className="py-2 pr-3">{p.remainingAmount.toFixed(2)}</td>
                    <td className="py-2">{p.progressPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export function renderBatch17NonprofitPartA({tool, onBack, onSelectSuite}: ToolComponentProps): React.ReactNode | null {
  const {showToast} = useApp();
  const {items: shifts} = useLocalKindStore<NpShiftRow>('business', 'b17_np_shift');
  const {items: renewals} = useLocalKindStore<NpRenewalRow>('contacts', 'b17_np_renewal');
  const {items: volHours} = useLocalKindStore<NpVolHoursRow>('business', 'b17_np_vol_hours');
  const shiftConflicts = useMemo(() => detectVolunteerShiftOverlaps(shifts), [shifts]);

  switch (tool.componentKey) {
    case 'b17-1676':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="business"
            kind="b17_np_org"
            title="Organisation Profile Register"
            filenamePrefix="nonprofit-org-profile"
            notice="Stores local organisation identity, registration numbers, mission, and contacts for printable administrative headers and PDF summaries."
            noticeTone="blue"
            fields={[
              {key: 'orgName', label: 'Organisation Name', required: true},
              {key: 'registrationNo', label: 'Charity / Society Reg #'},
              {key: 'category', label: 'Sector', type: 'select', options: ['Charitable Trust', 'Club / Association', 'Community NGO', 'Foundation', 'Cooperative']},
              {key: 'email', label: 'Contact Email'},
              {key: 'phone', label: 'Contact Phone'},
              {key: 'website', label: 'Website'},
              {key: 'mission', label: 'Mission Statement', type: 'textarea', hideInTable: true},
              {key: 'address', label: 'Registered Address', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1677':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <B15PrivacyPinGate configKey="b17_np_member_pin" label="Member Register" notice="Protected local member registry with optional PIN guard and duplicate ID/email prevention.">
            <GenericCrudRegister<NpMemberRow>
              store="contacts"
              kind="b17_np_member"
              title="Member Registration Manager"
              filenamePrefix="nonprofit-members"
              validateBeforeSave={(draft, existing) => {
                const res = checkDuplicateMember(existing, {
                  memberId: String(draft.memberId || ''),
                  email: String(draft.email || ''),
                });
                return res.duplicate ? res.reason || 'Duplicate member detected.' : null;
              }}
              summaryMetrics={(items) => [
                {label: 'Total Members', value: items.length},
                {label: 'Active', value: items.filter((i) => i.status === 'Active').length},
                {label: 'Pending', value: items.filter((i) => i.status === 'Pending').length},
                {label: 'Suspended/Inactive', value: items.filter((i) => i.status === 'Suspended' || i.status === 'Inactive').length},
              ]}
              fields={[
                {key: 'memberId', label: 'Member ID', required: true, placeholder: 'MEM-1001'},
                {key: 'fullName', label: 'Full Name', required: true},
                {key: 'email', label: 'Email'},
                {key: 'tier', label: 'Membership Tier', type: 'select', options: ['Individual', 'Family', 'Student', 'Patron', 'Life Member']},
                {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Pending', 'Suspended', 'Inactive']},
                {key: 'joinedDate', label: 'Joined Date', type: 'date', defaultValue: todayYmd()},
                {key: 'notes', label: 'Notes', type: 'textarea', hideInTable: true},
              ]}
            />
          </B15PrivacyPinGate>
        </ToolShell>
      );

    case 'b17-1678':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister<NpRenewalRow>
            store="contacts"
            kind="b17_np_renewal"
            title="Membership Renewal Tracker"
            filenamePrefix="membership-renewals"
            notice="Tracks membership commencement and expiry dates locally. Push overdue items to the shared in-app Reminder Center below."
            noticeTone="blue"
            headerActions={
              <button
                type="button"
                onClick={async () => {
                  const overdue = renewals.filter((r) => r.expiryDate && r.expiryDate < todayYmd() && r.status !== 'Renewed');
                  const target = overdue[0] || renewals[0];
                  if (!target) {
                    showToast('Add a membership renewal record first.', 'info');
                    return;
                  }
                  await createSharedReminderB14({
                    title: `Membership Renewal: ${target.memberName}`,
                    description: `Member ID ${target.memberId} (${target.tier}) expiry ${target.expiryDate}`,
                    date: target.expiryDate || todayYmd(),
                  });
                  showToast('Added renewal alert to shared in-app Reminders.', 'success');
                }}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Bell className="w-3.5 h-3.5" /> Add Shared Reminder
              </button>
            }
            extraBadges={(it) =>
              it.expiryDate && it.expiryDate < todayYmd() && it.status !== 'Renewed' ? (
                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 font-semibold">Overdue</span>
              ) : (
                <span className="text-slate-500">{it.status}</span>
              )
            }
            fields={[
              {key: 'memberId', label: 'Member ID', required: true},
              {key: 'memberName', label: 'Member Name', required: true},
              {key: 'tier', label: 'Tier', type: 'select', options: ['Individual', 'Family', 'Student', 'Patron']},
              {key: 'startDate', label: 'Commencement Date', type: 'date', defaultValue: todayYmd()},
              {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true},
              {key: 'status', label: 'Status', type: 'select', options: ['Current', 'Due Soon', 'Overdue', 'Renewed', 'Lapsed']},
              {key: 'notes', label: 'Renewal Notes', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1679':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="finance"
            kind="b17_np_fee"
            title="Membership Fee Register"
            filenamePrefix="membership-fees"
            notice="Manual membership fee & dues ledger — tracks due vs paid vs balance locally. Does NOT process live online payments or card transactions."
            summaryMetrics={(items) => {
              const due = items.reduce((s, r) => s + Number(r.feeDue || 0), 0);
              const paid = items.reduce((s, r) => s + Number(r.amountPaid || 0), 0);
              return [
                {label: 'Fee Records', value: items.length},
                {label: 'Total Billed', value: due.toFixed(2)},
                {label: 'Total Collected', value: paid.toFixed(2)},
                {label: 'Outstanding', value: Math.max(0, due - paid).toFixed(2)},
              ];
            }}
            fields={[
              {key: 'memberName', label: 'Member Name', required: true},
              {key: 'periodLabel', label: 'Fee Period', required: true, placeholder: 'FY 2026-27'},
              {key: 'feeDue', label: 'Fee Due', type: 'number', required: true},
              {key: 'amountPaid', label: 'Amount Paid', type: 'number', defaultValue: 0},
              {key: 'paymentStatus', label: 'Status', type: 'select', options: ['Paid', 'Partially Paid', 'Outstanding', 'Waived']},
              {key: 'paymentDate', label: 'Payment Date', type: 'date', defaultValue: todayYmd()},
              {key: 'reference', label: 'Receipt / Transfer Ref', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1680':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="contacts"
            kind="b17_np_attend"
            title="Member Attendance Register"
            filenamePrefix="member-attendance"
            notice="Event-by-event member attendance log with correction remarks for transparent governance auditing."
            fields={[
              {key: 'eventTitle', label: 'Meeting / Event Title', required: true},
              {key: 'eventDate', label: 'Event Date', type: 'date', defaultValue: todayYmd()},
              {key: 'memberName', label: 'Member Name', required: true},
              {key: 'attendanceStatus', label: 'Attendance', type: 'select', options: ['Present', 'Excused / Proxy', 'Absent']},
              {key: 'correctionNote', label: 'Audit / Correction Note', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1681':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <B15PrivacyPinGate configKey="b17_np_vol_pin" label="Volunteer Register" notice="Volunteer profiles, skills, availability, and project assignments stored privately on this device.">
            <GenericCrudRegister
              store="contacts"
              kind="b17_np_volunteer"
              title="Volunteer Registration Manager"
              filenamePrefix="volunteer-register"
              fields={[
                {key: 'volunteerName', label: 'Volunteer Name', required: true},
                {key: 'skills', label: 'Skills / Certifications', required: true, placeholder: 'First Aid, Logistics, Teaching'},
                {key: 'availability', label: 'Availability', placeholder: 'Weekends / Evenings'},
                {key: 'assignedProject', label: 'Assigned Project'},
                {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Onboarding', 'Standby', 'Inactive']},
                {key: 'contactRef', label: 'Contact Reference', hideInTable: true},
              ]}
            />
          </B15PrivacyPinGate>
        </ToolShell>
      );

    case 'b17-1682':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <div className="space-y-3">
            {shiftConflicts.length > 0 && (
              <SuiteNotice text={`Detected ${shiftConflicts.length} overlapping shift assignment(s) for the same volunteer on the same date: ${shiftConflicts.map((c) => `${c.volunteerName} (${c.dateYmd})`).join(', ')}`} />
            )}
            <GenericCrudRegister<NpShiftRow>
              store="business"
              kind="b17_np_shift"
              title="Volunteer Shift Scheduler"
              filenamePrefix="volunteer-shifts"
              fields={[
                {key: 'volunteerName', label: 'Volunteer Name', required: true},
                {key: 'roleTitle', label: 'Shift Role', required: true},
                {key: 'eventOrProject', label: 'Event / Project'},
                {key: 'dateYmd', label: 'Shift Date', type: 'date', defaultValue: todayYmd(), required: true},
                {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '09:00', required: true},
                {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '13:00', required: true},
                {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Confirmed', 'Completed', 'Cancelled']},
              ]}
            />
          </div>
        </ToolShell>
      );

    case 'b17-1683':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister<NpVolHoursRow>
            store="business"
            kind="b17_np_vol_hours"
            title="Volunteer Hours Register"
            filenamePrefix="volunteer-hours"
            notice="Logs verified volunteer service hours with optional audit correction notes and printable PDF service summaries."
            noticeTone="blue"
            headerActions={
              <button
                type="button"
                onClick={() => {
                  const csv = buildCsv(['Volunteer', 'Project', 'Date', 'Hours', 'Audit Note'], volHours.map((v) => [v.volunteerName, v.projectTitle, v.dateYmd, v.hours, v.correctionNote]));
                  downloadText(csv, 'volunteer-hours-report.csv', 'text/csv;charset=utf-8');
                  showToast('Volunteer hours CSV downloaded.', 'success');
                }}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Export Service Log
              </button>
            }
            summaryMetrics={(items) => [
              {label: 'Entries', value: items.length},
              {label: 'Total Hours', value: items.reduce((s, x) => s + Number(x.hours || 0), 0).toFixed(1)},
              {label: 'Unique Volunteers', value: new Set(items.map((x) => x.volunteerName.trim().toLowerCase())).size},
            ]}
            fields={[
              {key: 'volunteerName', label: 'Volunteer Name', required: true},
              {key: 'projectTitle', label: 'Project / Programme', required: true},
              {key: 'dateYmd', label: 'Service Date', type: 'date', defaultValue: todayYmd()},
              {key: 'hours', label: 'Hours Logged', type: 'number', required: true},
              {key: 'correctionNote', label: 'Audit / Correction Remark', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1684':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <B15PrivacyPinGate configKey="b17_np_donor_pin" label="Donation Register" notice="Sensitive donor records protected with optional local PIN guard. Anonymous toggle masks donor identity in tables where desired.">
            <GenericCrudRegister<NpDonationRow>
              store="finance"
              kind="b17_np_donation"
              title="Donation Register"
              filenamePrefix="nonprofit-donations"
              summaryMetrics={(items) => [
                {label: 'Donations', value: items.length},
                {label: 'Total Recorded', value: items.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)},
                {label: 'Anonymous Gifts', value: items.filter((r) => Boolean(r.anonymous)).length},
                {label: 'Campaigns Funded', value: new Set(items.map((r) => r.campaignName)).size},
              ]}
              extraBadges={(it) => (it.anonymous ? <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Anonymous</span> : 'Named')}
              fields={[
                {key: 'donorName', label: 'Donor Name', required: true, placeholder: 'Enter name or label'},
                {key: 'anonymous', label: 'Anonymous Gift?', type: 'checkbox', placeholder: 'Keep anonymous in public lists'},
                {key: 'campaignName', label: 'Campaign / Fund', required: true},
                {key: 'amount', label: 'Amount', type: 'number', required: true},
                {key: 'currency', label: 'Currency', defaultValue: 'USD'},
                {key: 'dateYmd', label: 'Date Received', type: 'date', defaultValue: todayYmd()},
                {key: 'method', label: 'Method', type: 'select', options: ['Bank Transfer', 'Cheque', 'Cash', 'Card / Portal Ref', 'In-Kind']},
                {key: 'notes', label: 'Restrictions / Notes', type: 'textarea', hideInTable: true},
              ]}
            />
          </B15PrivacyPinGate>
        </ToolShell>
      );

    case 'b17-1685':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <DonationReceiptTool />
        </ToolShell>
      );

    case 'b17-1686':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister<NpCampaignRow>
            store="business"
            kind="b17_np_campaign"
            title="Fundraising Campaign Planner"
            filenamePrefix="fundraising-campaigns"
            notice="Define fundraising appeals, monetary targets, categories, and target deadlines locally."
            noticeTone="blue"
            fields={[
              {key: 'campaignName', label: 'Campaign Name', required: true},
              {key: 'category', label: 'Focus Area', type: 'select', options: ['Education', 'Healthcare', 'Emergency Relief', 'General Operating', 'Capital Building']},
              {key: 'targetAmount', label: 'Target Goal Amount', type: 'number', required: true},
              {key: 'deadlineDate', label: 'Campaign Deadline', type: 'date'},
              {key: 'status', label: 'Status', type: 'select', options: ['Planning', 'Active', 'Extended', 'Completed']},
              {key: 'notes', label: 'Appeal Strategy Notes', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1687':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <FundraisingTargetTrackerTool />
        </ToolShell>
      );

    default:
      return null;
  }
}
