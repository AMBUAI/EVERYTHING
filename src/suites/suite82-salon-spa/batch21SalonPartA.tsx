import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2} from 'lucide-react';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcSalonServiceDuration, detectSalonResourceConflict} from './batch21SalonEngines';

export function renderBatch21SalonPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b21-2051') return <SalonCustomerProfileManager />;
  if (k === 'b21-2052') return <SalonServiceCatalogue />;
  if (k === 'b21-2053') return <SalonStaffRegister />;
  if (k === 'b21-2054') return <SalonAppointmentBookingManager />;
  if (k === 'b21-2055') return <SalonAppointmentCalendar />;
  if (k === 'b21-2056') return <SalonStaffAvailabilityPlanner />;
  if (k === 'b21-2057') return <SalonWaitingListManager />;
  if (k === 'b21-2058') return <SalonChairRoomPlanner />;
  if (k === 'b21-2059') return <SalonServiceDurationCalculator />;
  if (k === 'b21-2060') return <SalonVisitHistoryManager />;
  if (k === 'b21-2061') return <SalonMembershipPackageManager />;
  if (k === 'b21-2062') return <SalonLoyaltyPointsManager />;
  if (k === 'b21-2063') return <SalonGiftVoucherGenerator />;
  return null;
}

function SalonCustomerProfileManager() {
  return (
    <B15PrivacyPinGate
      configKey="b21_salon_customer_pin"
      label="Salon Customer Profile Manager"
      notice="Protected locally with an optional privacy PIN for client phone numbers, colour formulas, and allergy records."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_salon_customer"
        title="Salon Customer Profile Manager"
        filenamePrefix="salon-customers"
        fields={[
          {key: 'clientCode', label: 'Client Code', required: true, placeholder: 'SLN-0188'},
          {key: 'fullName', label: 'Client Name', required: true, placeholder: 'Maya Kulkarni'},
          {key: 'phone', label: 'Phone Ref', required: true, placeholder: '+91-98xxx-4410', maskDisplay: true},
          {key: 'allergies', label: 'Skin / Allergy Notes', placeholder: 'Sensitive scalp; patch test 48h prior'},
          {key: 'formulaNotes', label: 'Hair / Treatment Formula', placeholder: '6.35 warm gold + 20vol developer 35m'},
          {key: 'preferences', label: 'Preferred Stylist & Notes', placeholder: 'Stylist: Rhea · Herbal tea'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function SalonServiceCatalogue() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_service"
      title="Salon Service Catalogue Manager"
      filenamePrefix="salon-services"
      fields={[
        {key: 'serviceCode', label: 'Service Code', required: true, placeholder: 'SVC-CLR-01'},
        {key: 'serviceName', label: 'Service Name', required: true, placeholder: 'Balayage Colour & Gloss'},
        {key: 'category', label: 'Category', type: 'select', options: ['Haircut & Styling', 'Hair Colour & Treatment', 'Skincare & Facial', 'Spa & Massage', 'Nails & Manicure', 'Bridal / Package']},
        {key: 'durationMin', label: 'Duration (min)', type: 'number', defaultValue: 90},
        {key: 'basePrice', label: 'Base Price', type: 'number', defaultValue: 110},
        {key: 'status', label: 'Active Status', type: 'select', options: ['Active', 'Seasonal', 'Retired']},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.durationMin || 0) <= 0) return 'Service duration must be greater than 0 minutes.';
        if (Number(draft.basePrice || 0) < 0) return 'Base price cannot be negative.';
        return null;
      }}
    />
  );
}

function SalonStaffRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_staff"
      title="Salon Staff & Professional Profile Register"
      filenamePrefix="salon-staff"
      fields={[
        {key: 'staffId', label: 'Staff ID', required: true, placeholder: 'STF-04'},
        {key: 'staffName', label: 'Staff Name', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'role', label: 'Role', type: 'select', options: ['Senior Stylist', 'Colorist', 'Spa Therapist', 'Esthetician', 'Nail Technician', 'Reception / Manager']},
        {key: 'qualifications', label: 'Certifications / Specialities', required: true, placeholder: 'Vidal Sassoon Cut, Keratin Specialist'},
        {key: 'serviceCategories', label: 'Assigned Services', placeholder: 'Haircut, Balayage, Keratin'},
        {key: 'status', label: 'Employment Status', type: 'select', options: ['Active', 'On Leave', 'Inactive']},
      ]}
    />
  );
}

function SalonAppointmentBookingManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_appts"
      title="Salon Appointment Booking Manager"
      filenamePrefix="salon-appointments"
      notice="Prevents overlapping appointment time slots for the same stylist/therapist on the same date."
      noticeTone="blue"
      fields={[
        {key: 'apptRef', label: 'Appt Ref', required: true, placeholder: 'APT-2026-401'},
        {key: 'customerName', label: 'Client Name', required: true, placeholder: 'Maya Kulkarni'},
        {key: 'staffName', label: 'Staff / Stylist', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'serviceName', label: 'Service', required: true, placeholder: 'Balayage Colour & Gloss'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '11:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '12:30'},
        {key: 'status', label: 'Status', type: 'select', options: ['Booked', 'Confirmed', 'Checked In', 'Completed', 'No-Show', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectSalonResourceConflict(
          'staffName',
          {
            resourceValue: String(draft.staffName || ''),
            date: String(draft.date || ''),
            startTime: String(draft.startTime || ''),
            endTime: String(draft.endTime || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled')
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Total Appointments', value: items.length},
        {label: 'Today', value: items.filter((i) => i.date === todayYmd() && i.status !== 'Cancelled').length},
        {label: 'Completed', value: items.filter((i) => i.status === 'Completed').length},
      ]}
    />
  );
}

function SalonAppointmentCalendar() {
  const {items} = useLocalKindStore<{id: string; kind: string; apptRef?: string; customerName?: string; staffName?: string; serviceName?: string; date?: string; startTime?: string; endTime?: string; status?: string}>('business', 'b21_salon_appts');
  const [rangeMode, setRangeMode] = useState<'day' | 'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(todayYmd());
  const [staffFilter, setStaffFilter] = useState('');

  const visible = useMemo(() => {
    const anchorMs = Date.parse(`${anchorDate}T00:00:00Z`);
    const spanDays = rangeMode === 'day' ? 0 : rangeMode === 'week' ? 6 : 30;
    return items
      .filter((a) => {
        if (staffFilter.trim() && !String(a.staffName || '').toLowerCase().includes(staffFilter.trim().toLowerCase())) return false;
        const dMs = Date.parse(`${a.date || ''}T00:00:00Z`);
        if (!Number.isFinite(dMs) || !Number.isFinite(anchorMs)) return true;
        const diffDays = Math.floor((dMs - anchorMs) / 86400000);
        return diffDays >= 0 && diffDays <= spanDays;
      })
      .sort((a, b) => `${a.date || ''} ${a.startTime || ''}`.localeCompare(`${b.date || ''} ${b.startTime || ''}`));
  }, [items, rangeMode, anchorDate, staffFilter]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(['day', 'week', 'month'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setRangeMode(m)} className={`h-8 px-3 rounded-lg border capitalize font-semibold ${rangeMode === m ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              {m}ly View
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input placeholder="Filter by staff..." value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {visible.length === 0 ? (
          <div className="py-6 text-center text-slate-500">No appointments match the selected window. Create bookings in #2054 Salon Appointment Booking Manager.</div>
        ) : (
          visible.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 gap-2">
              <div>
                <div className="font-semibold">{a.date} · {a.startTime}–{a.endTime} · {a.customerName}</div>
                <div className="text-slate-500">{a.serviceName} · Stylist: {a.staffName} ({a.apptRef})</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">{a.status}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SalonStaffAvailabilityPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_availability"
      title="Salon Staff Availability Planner"
      filenamePrefix="salon-staff-availability"
      fields={[
        {key: 'staffName', label: 'Staff Member', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'slotType', label: 'Block Type', type: 'select', options: ['Working Shift', 'Lunch / Break', 'Training Block', 'Leave / Unavailable']},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '09:30'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '18:30'},
        {key: 'notes', label: 'Availability Notes', placeholder: 'Available for colour & bridal appointments'},
      ]}
      validateBeforeSave={(draft) => (String(draft.endTime || '') <= String(draft.startTime || '') ? 'End time must be after start time.' : null)}
    />
  );
}

function SalonWaitingListManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_waitlist"
      title="Salon Waiting List Manager"
      filenamePrefix="salon-waitlist"
      fields={[
        {key: 'customerName', label: 'Client Name', required: true, placeholder: 'Sonia Roy'},
        {key: 'serviceName', label: 'Requested Service', required: true, placeholder: 'Gel Manicure & Pedicure'},
        {key: 'preferredWindow', label: 'Preferred Date / Window', required: true, placeholder: `${todayYmd()} 14:00–17:00`},
        {key: 'priority', label: 'Priority', type: 'select', options: ['Normal', 'High', 'VIP / Urgent']},
        {key: 'status', label: 'Follow-Up Status', type: 'select', options: ['Waiting', 'Slot Offered', 'Booked', 'Removed']},
      ]}
    />
  );
}

function SalonChairRoomPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_rooms"
      title="Salon Chair & Treatment Room Allocation Planner"
      filenamePrefix="salon-room-allocations"
      notice="Detects overlapping reservations on the same styling chair or spa treatment room."
      noticeTone="blue"
      fields={[
        {key: 'roomOrChair', label: 'Chair / Room', type: 'select', options: ['Styling Chair 1', 'Styling Chair 2', 'Styling Chair 3', 'Wash Station A', 'Spa Suite 1', 'Facial Room 2', 'Manicure Station 1']},
        {key: 'apptRef', label: 'Booking / Client Ref', required: true, placeholder: 'APT-2026-401 (Maya)'},
        {key: 'staffName', label: 'Assigned Staff', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '11:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '12:30'},
        {key: 'status', label: 'Status', type: 'select', options: ['Allocated', 'In Use', 'Cleaned & Ready', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectSalonResourceConflict(
          'roomOrChair',
          {
            resourceValue: String(draft.roomOrChair || ''),
            date: String(draft.date || ''),
            startTime: String(draft.startTime || ''),
            endTime: String(draft.endTime || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled')
        );
      }}
    />
  );
}

function SalonServiceDurationCalculator() {
  const [startTime, setStartTime] = useState('10:30');
  const [prepMinutes, setPrepMinutes] = useState(10);
  const [processingMinutes, setProcessingMinutes] = useState(25);
  const [cleanupMinutes, setCleanupMinutes] = useState(10);
  const [services, setServices] = useState<Array<{name: string; minutes: number}>>([
    {name: 'Root Colour Application', minutes: 45},
    {name: 'Signature Haircut & Blowdry', minutes: 50},
  ]);

  const calc = useMemo(
    () =>
      calcSalonServiceDuration({
        startTime,
        serviceMinutes: services.map((s) => s.minutes),
        prepMinutes,
        processingMinutes,
        cleanupMinutes,
      }),
    [startTime, services, prepMinutes, processingMinutes, cleanupMinutes]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Start Time</span><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Prep Buffer (min)</span><input type="number" min={0} value={prepMinutes} onChange={(e) => setPrepMinutes(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Processing Hold (min)</span><input type="number" min={0} value={processingMinutes} onChange={(e) => setProcessingMinutes(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Sanitise/Cleanup (min)</span><input type="number" min={0} value={cleanupMinutes} onChange={(e) => setCleanupMinutes(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="space-y-2">
          {services.map((s, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input value={s.name} onChange={(e) => setServices((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={0} value={s.minutes} onChange={(e) => setServices((p) => p.map((x, i) => (i === idx ? {...x, minutes: Number(e.target.value || 0)} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <span className="text-slate-500">min</span>
              <button type="button" onClick={() => setServices((p) => p.filter((_, i) => i !== idx))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono font-bold text-sm">
            Total Slot: {calc.totalMinutes} min ({calc.servicesSum}m services + {calc.bufferTotal}m buffers) · Est. End: {calc.endTime}
          </div>
          <button type="button" onClick={() => setServices((p) => [...p, {name: 'Add-on Service', minutes: 30}])} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add Service
          </button>
        </div>
      </div>
    </div>
  );
}

function SalonVisitHistoryManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_visits"
      title="Salon Customer Visit & Service History"
      filenamePrefix="salon-visit-history"
      fields={[
        {key: 'visitDate', label: 'Visit Date', type: 'date', defaultValue: todayYmd()},
        {key: 'customerName', label: 'Client Name', required: true, placeholder: 'Maya Kulkarni'},
        {key: 'servicesPerformed', label: 'Services Delivered', required: true, placeholder: 'Balayage + Olaplex Treatment'},
        {key: 'staffName', label: 'Stylist / Therapist', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'amountPaid', label: 'Total Paid', type: 'number', defaultValue: 145},
        {key: 'formulaFollowUp', label: 'Formula / Follow-up Notes', type: 'textarea', placeholder: 'Recommended purple mask; 8-week gloss touchup'},
      ]}
    />
  );
}

function SalonMembershipPackageManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_packages"
      title="Salon Membership & Package Manager"
      filenamePrefix="salon-memberships"
      fields={[
        {key: 'packageTitle', label: 'Membership / Package', required: true, placeholder: '6-Session Deep Tissue Spa Pack'},
        {key: 'customerName', label: 'Client Name', required: true, placeholder: 'Arjun Menon'},
        {key: 'totalSessions', label: 'Included Visits / Credits', type: 'number', defaultValue: 6},
        {key: 'usedSessions', label: 'Used Visits', type: 'number', defaultValue: 2},
        {key: 'expiryDate', label: 'Expiry Date', type: 'date', defaultValue: todayYmd()},
        {key: 'pricePaid', label: 'Package Price', type: 'number', defaultValue: 360},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.totalSessions || 0) <= 0) return 'Included visits must be at least 1.';
        if (Number(draft.usedSessions || 0) < 0 || Number(draft.usedSessions || 0) > Number(draft.totalSessions || 0)) {
          return 'Used visits cannot be negative or exceed included visits.';
        }
        return null;
      }}
      extraBadges={(it) => {
        const rem = Math.max(0, Number(it.totalSessions || 0) - Number(it.usedSessions || 0));
        return <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${rem === 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{rem} visits left</span>;
      }}
    />
  );
}

function SalonLoyaltyPointsManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_loyalty"
      title="Salon Loyalty Points Manager"
      filenamePrefix="salon-loyalty-points"
      notice="Tracks client points balance locally and prevents redemptions from dropping balance below 0."
      noticeTone="blue"
      fields={[
        {key: 'clientCode', label: 'Client Code / Name', required: true, placeholder: 'SLN-0188 · Maya'},
        {key: 'openingBalance', label: 'Previous Balance (pts)', type: 'number', defaultValue: 250},
        {key: 'earnedPoints', label: 'Points Earned (+)', type: 'number', defaultValue: 120},
        {key: 'redeemedPoints', label: 'Points Redeemed (-)', type: 'number', defaultValue: 50},
        {key: 'txDate', label: 'Transaction Date', type: 'date', defaultValue: todayYmd()},
        {key: 'notes', label: 'Transaction Reference', placeholder: 'Visit APT-2026-401'},
      ]}
      validateBeforeSave={(draft) => {
        const bal = Number(draft.openingBalance || 0) + Number(draft.earnedPoints || 0) - Number(draft.redeemedPoints || 0);
        if (bal < 0) return 'Insufficient loyalty points: redemption would create a negative balance.';
        return null;
      }}
      extraBadges={(it) => {
        const bal = Number(it.openingBalance || 0) + Number(it.earnedPoints || 0) - Number(it.redeemedPoints || 0);
        return <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-blue-100 text-blue-800">Bal: {bal} pts</span>;
      }}
    />
  );
}

function SalonGiftVoucherGenerator() {
  const {showToast} = useApp();
  const [voucherCode, setVoucherCode] = useState('GIFT-SPA-2026-88');
  const [recipient, setRecipient] = useState('Anika Sharma');
  const [currency, setCurrency] = useState('USD');
  const [value, setValue] = useState(150);
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [expiryDate, setExpiryDate] = useState('2027-12-31');

  const exportHtml = () => {
    const html = `<div style="border:2px dashed #0f172a;padding:24px;border-radius:12px">
      <h1>Salon & Spa Gift Voucher</h1>
      <p><b>Voucher Code:</b> ${escHtml(voucherCode)}</p>
      <p><b>Presented To:</b> ${escHtml(recipient)}</p>
      <p style="font-size:22px;font-weight:800">${escHtml(currency)} ${value.toFixed(2)}</p>
      <p class="muted">Issued: ${escHtml(issueDate)} · Valid Until: ${escHtml(expiryDate)}</p>
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`Gift Voucher ${voucherCode}`, html), `gift-voucher-${voucherCode}.html`);
    showToast('Gift voucher HTML downloaded.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `SALON & SPA GIFT VOUCHER — ${voucherCode}`,
      `Presented to ${recipient}`,
      [{heading: 'Voucher Terms', lines: [`Value: ${currency} ${value.toFixed(2)}`, `Issue Date: ${issueDate}`, `Expiry Date: ${expiryDate}`]}]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `gift-voucher-${voucherCode}.pdf`);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Unique Voucher Code</span><input value={voucherCode} onChange={(e) => setVoucherCode(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Recipient Name</span><input value={recipient} onChange={(e) => setRecipient(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency & Value</span><div className="grid grid-cols-2 gap-2"><input value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} value={value} onChange={(e) => setValue(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Issue Date</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Expiry Date</span><input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="flex items-end gap-2">
          <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> HTML</button>
          <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b21_salon_vouchers"
        title="Issued Gift Voucher Register"
        filenamePrefix="salon-gift-vouchers"
        fields={[
          {key: 'voucherCode', label: 'Voucher Code', required: true, placeholder: 'GIFT-SPA-2026-88'},
          {key: 'recipient', label: 'Recipient', required: true, placeholder: 'Anika Sharma'},
          {key: 'value', label: 'Face Value', type: 'number', defaultValue: 150},
          {key: 'expiryDate', label: 'Expiry Date', type: 'date', defaultValue: '2027-12-31'},
          {key: 'status', label: 'Status', type: 'select', options: ['Issued', 'Partially Redeemed', 'Fully Redeemed', 'Expired']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const code = String(draft.voucherCode || '').trim().toUpperCase();
          if (existing.some((x) => String(x.voucherCode || '').trim().toUpperCase() === code)) {
            return `Voucher code "${code}" already exists.`;
          }
          return null;
        }}
      />
    </div>
  );
}
