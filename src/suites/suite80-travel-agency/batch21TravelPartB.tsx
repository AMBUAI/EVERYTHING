import React, {useMemo, useState} from 'react';
import {CheckCircle2, Download, ExternalLink} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseTravelSales,
  calcTravelRefund,
  detectGuideConflict,
  detectTransportConflict,
} from './batch21TravelEngines';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED', 'AUD', 'CAD', 'SGD'];

export function renderBatch21TravelPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (k === 'b21-2014') return <TravelRefundWorksheet />;
  if (k === 'b21-2015') return <HotelReservationRegister />;
  if (k === 'b21-2016') return <TourTransportPlanner />;
  if (k === 'b21-2017') return <TourGuideScheduler />;
  if (k === 'b21-2018') return <TravelDocumentChecklist />;
  if (k === 'b21-2019') return <VisaTrackingRegister />;
  if (k === 'b21-2020') return <TravellerRoomPlanner />;
  if (k === 'b21-2021') return <TourActivityBookingManager />;
  if (k === 'b21-2022') return <TourScheduleBoard />;
  if (k === 'b21-2023') return <TravelSupplierDirectory />;
  if (k === 'b21-2024') return <TravelSalesAnalyser />;
  if (k === 'b21-2025') return <TravelDashboard onOpenTool={props.onOpenTool} />;
  return null;
}

function TravelRefundWorksheet() {
  const {showToast} = useApp();
  const [bookingRef, setBookingRef] = useState('BK-2026-088');
  const [currency, setCurrency] = useState('USD');
  const [amountPaid, setAmountPaid] = useState(1800);
  const [cancellationAdminFee, setCancellationAdminFee] = useState(120);
  const [supplierPenalty, setSupplierPenalty] = useState(350);
  const [nonRefundableTaxesOrFees, setNonRefundableTaxesOrFees] = useState(85);

  const res = useMemo(
    () => calcTravelRefund({amountPaid, cancellationAdminFee, supplierPenalty, nonRefundableTaxesOrFees}),
    [amountPaid, cancellationAdminFee, supplierPenalty, nonRefundableTaxesOrFees]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `TRAVEL REFUND WORKSHEET — ${bookingRef}`,
      `User-Entered Cancellation Policy Rules · ${todayYmd()}`,
      [
        {
          heading: 'Calculation Breakdown',
          lines: [
            `Amount Paid by Customer: ${currency} ${res.amountPaid.toFixed(2)}`,
            `Agency Cancellation Fee: -${currency} ${cancellationAdminFee.toFixed(2)}`,
            `Supplier Penalty: -${currency} ${supplierPenalty.toFixed(2)}`,
            `Non-Refundable Charges: -${currency} ${nonRefundableTaxesOrFees.toFixed(2)}`,
            `Total Deductions: ${currency} ${res.totalDeductions.toFixed(2)}`,
            `Net Refundable Amount (clamped [0, Paid]): ${currency} ${res.refundableAmount.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `refund-${bookingRef}.pdf`);
    showToast('Refund worksheet PDF saved.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates refunds strictly from user-entered agency and supplier cancellation fee rules, bounded between 0 and total paid." tone="slate" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Booking Ref</span><input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Total Paid by Customer</span><input type="number" step="any" value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Agency Cancellation Fee</span><input type="number" step="any" value={cancellationAdminFee} onChange={(e) => setCancellationAdminFee(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Supplier Penalty</span><input type="number" step="any" value={supplierPenalty} onChange={(e) => setSupplierPenalty(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Non-Refundable Taxes / Permits</span><input type="number" step="any" value={nonRefundableTaxesOrFees} onChange={(e) => setNonRefundableTaxesOrFees(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-lg font-bold font-mono">Net Refundable: {currency} {res.refundableAmount.toFixed(2)}</div>
          <div className="text-slate-500">Total Deductions: {currency} {res.totalDeductions.toFixed(2)} · Retained: {res.retainedPercentage}%{res.shortfall > 0 ? ` · Uncovered fee shortfall: ${currency} ${res.shortfall.toFixed(2)}` : ''}</div>
        </div>
        <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Worksheet PDF</button>
      </div>
    </div>
  );
}

function HotelReservationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_hotel_coord"
      title="Hotel Reservation Coordination Register"
      filenamePrefix="hotel-reservations"
      fields={[
        {key: 'bookingRef', label: 'Booking Ref', required: true, placeholder: 'BK-2026-101'},
        {key: 'hotelName', label: 'Hotel / Property', required: true, placeholder: 'Hotel Krone Lucerne'},
        {key: 'checkIn', label: 'Check-In Date', type: 'date', defaultValue: todayYmd()},
        {key: 'checkOut', label: 'Check-Out Date', type: 'date', defaultValue: todayYmd()},
        {key: 'roomType', label: 'Room Category', required: true, placeholder: 'Deluxe Twin'},
        {key: 'guestsCount', label: 'Guests / Rooms', placeholder: '2 Guests / 1 Room'},
        {key: 'confirmationRef', label: 'Hotel Confirmation #', placeholder: 'HTL-77219'},
        {key: 'status', label: 'Status', type: 'select', options: ['Requested', 'Confirmed', 'Voucher Sent', 'Checked In', 'Cancelled']},
      ]}
      validateBeforeSave={(draft) => {
        if (String(draft.checkOut || '') <= String(draft.checkIn || '')) {
          return 'Check-out date must be strictly after check-in date.';
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Hotel Blocks', value: items.length},
        {label: 'Confirmed', value: items.filter((i) => ['Confirmed', 'Voucher Sent'].includes(String(i.status))).length},
        {label: 'Pending Request', value: items.filter((i) => i.status === 'Requested').length},
      ]}
    />
  );
}

function TourTransportPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_tour_transport"
      title="Tour Transport Allocation Planner"
      filenamePrefix="tour-transport"
      notice="Automatically checks for double-booked vehicle/driver time overlaps on the same date."
      noticeTone="blue"
      fields={[
        {key: 'tourRef', label: 'Tour / Group Ref', required: true, placeholder: 'GRP-2026-14'},
        {key: 'vehicleId', label: 'Vehicle / Fleet ID', required: true, placeholder: 'COACH-04 (Mercedes Sprinter)'},
        {key: 'driverName', label: 'Driver Name', required: true, placeholder: 'Suresh Nair'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '08:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '17:00'},
        {key: 'pickupZone', label: 'Pickup & Route', placeholder: 'Airport Terminal 2 -> City Hotel'},
        {key: 'status', label: 'Allocation Status', type: 'select', options: ['Scheduled', 'Dispatched', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectTransportConflict(
          {
            vehicleId: String(draft.vehicleId || ''),
            date: String(draft.date || ''),
            startTime: String(draft.startTime || ''),
            endTime: String(draft.endTime || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled') as Array<{id: string; vehicleId?: string; date?: string; startTime?: string; endTime?: string; tourRef?: string}>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Allocations', value: items.length},
        {label: 'Active Dispatches', value: items.filter((i) => ['Scheduled', 'Dispatched'].includes(String(i.status))).length},
      ]}
    />
  );
}

function TourGuideScheduler() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_tour_guide"
      title="Tour Guide Assignment Scheduler"
      filenamePrefix="tour-guides"
      notice="Prevents assigning the same tour guide to overlapping tour date ranges."
      noticeTone="blue"
      fields={[
        {key: 'guideName', label: 'Guide Name', required: true, placeholder: 'Elena Petrova'},
        {key: 'languages', label: 'Languages', required: true, placeholder: 'English, German, French'},
        {key: 'tourRef', label: 'Tour / Group Ref', required: true, placeholder: 'GRP-2026-14'},
        {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'endDate', label: 'End Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Assigned', 'Confirmed', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectGuideConflict(
          {
            guideName: String(draft.guideName || ''),
            startDate: String(draft.startDate || ''),
            endDate: String(draft.endDate || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled') as Array<{guideName?: string; startDate?: string; endDate?: string; tourRef?: string}>
        );
      }}
    />
  );
}

const DOC_PRESETS: Record<string, string[]> = {
  'International Leisure': ['Valid Passport (6+ months validity)', 'Return / Onward Flight Tickets', 'Hotel Confirmation Vouchers', 'Travel Medical Insurance', 'Local Currency / Forex Card'],
  'Visa-Required Trip': ['Valid Passport + Old Passports', 'Printed Visa Approval / e-Visa', 'Embassy Appointment Confirmation', 'Proof of Accommodation & Funds', 'Emergency Agency Contact Card'],
  'Group / Adventure Trek': ['Government Photo ID & Permits', 'Medical Fitness & Waiver Form', 'Emergency Next-of-Kin Contact', 'Baggage Tag & Coach Manifest'],
};

function TravelDocumentChecklist() {
  const {showToast} = useApp();
  const [preset, setPreset] = useState<string>('International Leisure');
  const [tripRef, setTripRef] = useState('BK-2026-101');
  const [customItem, setCustomItem] = useState('');
  const [items, setItems] = useState<Array<{label: string; done: boolean}>>(
    DOC_PRESETS['International Leisure'].map((label) => ({label, done: false}))
  );

  const completed = items.filter((i) => i.done).length;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Editable user-verified destination document checklists. Always confirm official destination entry & carrier rules prior to departure." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Trip / Booking Ref</span><input value={tripRef} onChange={(e) => setTripRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Load Preset</span>
            <select
              value={preset}
              onChange={(e) => {
                const p = e.target.value;
                setPreset(p);
                setItems((DOC_PRESETS[p] || []).map((label) => ({label, done: false})));
              }}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {Object.keys(DOC_PRESETS).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <input placeholder="Add custom doc item..." value={customItem} onChange={(e) => setCustomItem(e.target.value)} className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                if (!customItem.trim()) return;
                setItems((p) => [...p, {label: customItem.trim(), done: false}]);
                setCustomItem('');
              }}
              className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Add
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {items.map((it, idx) => (
            <label key={idx} className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={it.done} onChange={() => setItems((p) => p.map((x, i) => (i === idx ? {...x, done: !x.done} : x)))} />
                <span className={it.done ? 'line-through text-slate-400' : ''}>{it.label}</span>
              </span>
              {it.done && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="font-mono">{completed}/{items.length} verified ({items.length ? Math.round((completed / items.length) * 100) : 0}%)</span>
          <button
            type="button"
            onClick={async () => {
              const bytes = await generateStructuredPdf(
                `TRAVEL DOCUMENT CHECKLIST — ${tripRef}`,
                `${preset} · User-Verified Requirements`,
                [{heading: 'Checklist Items', lines: items.map((i) => `[${i.done ? 'VERIFIED' : 'PENDING'}] ${i.label}`)}]
              );
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `doc-checklist-${tripRef}.pdf`);
              showToast('Checklist PDF exported.', 'success');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function VisaTrackingRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_visa_tracking"
      title="Visa Application Tracking Register"
      filenamePrefix="visa-applications"
      notice="Administrative tracking register ONLY. Does NOT connect to embassies or guarantee visa issuance or approval outcomes."
      fields={[
        {key: 'applicationRef', label: 'Application Ref', required: true, placeholder: 'VFS-2026-884'},
        {key: 'travellerName', label: 'Traveller Name', required: true, placeholder: 'Rohan Mehta'},
        {key: 'country', label: 'Destination Country', required: true, placeholder: 'France (Schengen)'},
        {key: 'visaType', label: 'Visa Category', required: true, placeholder: 'Tourist Short Stay'},
        {key: 'submittedDate', label: 'Submission Date', type: 'date', defaultValue: todayYmd()},
        {key: 'biometricsDate', label: 'Appointment Date', type: 'date', defaultValue: todayYmd()},
        {key: 'expectedUpdate', label: 'Expected Update Date', type: 'date', defaultValue: todayYmd()},
        {key: 'outcome', label: 'Current Outcome', type: 'select', options: ['Preparing Docs', 'Submitted', 'Biometrics Done', 'Under Review', 'Approved', 'Refused']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Applications', value: items.length},
        {label: 'In Processing', value: items.filter((i) => !['Approved', 'Refused'].includes(String(i.outcome))).length},
        {label: 'Approved', value: items.filter((i) => i.outcome === 'Approved').length},
      ]}
    />
  );
}

function TravellerRoomPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_room_alloc"
      title="Traveller Room Allocation Planner"
      filenamePrefix="room-allocations"
      notice="Enforces maximum room bed capacity to prevent over-allocating travellers to a room."
      noticeTone="blue"
      fields={[
        {key: 'groupRef', label: 'Group / Tour Ref', required: true, placeholder: 'GRP-2026-14'},
        {key: 'hotelName', label: 'Hotel Name', required: true, placeholder: 'Hotel Krone Lucerne'},
        {key: 'roomLabel', label: 'Room Label / #', required: true, placeholder: 'Room 204 (Twin)'},
        {key: 'maxBeds', label: 'Max Bed Capacity', type: 'number', defaultValue: 2},
        {key: 'assignedCount', label: 'Assigned Travellers Count', type: 'number', defaultValue: 2},
        {key: 'occupants', label: 'Assigned Occupants', required: true, placeholder: 'Ananya Gupta, Dev Gupta'},
        {key: 'notes', label: 'Sharing / Pairing Notes', placeholder: 'Twin beds preferred'},
      ]}
      validateBeforeSave={(draft) => {
        const max = Number(draft.maxBeds || 0);
        const occ = Number(draft.assignedCount || 0);
        if (max <= 0) return 'Max bed capacity must be at least 1.';
        if (occ < 0 || occ > max) return `Over-capacity allocation blocked: ${occ} travellers exceeds room max of ${max} beds.`;
        return null;
      }}
      extraBadges={(it) => {
        const spare = Math.max(0, Number(it.maxBeds || 0) - Number(it.assignedCount || 0));
        return (
          <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${spare === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
            {String(it.assignedCount)}/{String(it.maxBeds)} beds ({spare} spare)
          </span>
        );
      }}
    />
  );
}

function TourActivityBookingManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_tour_activity"
      title="Tour Activity Booking Manager"
      filenamePrefix="tour-activities"
      fields={[
        {key: 'activityName', label: 'Activity / Excursion', required: true, placeholder: 'Mt. Titlis Cable Car Excursion'},
        {key: 'supplier', label: 'Operator / Supplier', required: true, placeholder: 'Engelberg Mountain Co.'},
        {key: 'date', label: 'Activity Date', type: 'date', defaultValue: todayYmd()},
        {key: 'time', label: 'Scheduled Time', type: 'time', defaultValue: '10:30'},
        {key: 'pax', label: 'Participants (Pax)', type: 'number', defaultValue: 4},
        {key: 'bookingRef', label: 'Supplier Voucher Ref', placeholder: 'ACT-5519'},
        {key: 'cost', label: 'Total Cost', type: 'number', defaultValue: 420},
        {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Booked', 'Confirmed', 'Completed', 'Cancelled']},
      ]}
    />
  );
}

function TourScheduleBoard() {
  const {items} = useLocalKindStore<{id: string; kind: string; tourRef?: string; direction?: string; date?: string; time?: string; pickupZone?: string; transportRef?: string; status?: string}>('business', 'b21_tour_schedule');
  const [dirFilter, setDirFilter] = useState('All');

  const board = useMemo(
    () =>
      items
        .filter((i) => dirFilter === 'All' || i.direction === dirFilter)
        .sort((a, b) => `${a.date || ''} ${a.time || ''}`.localeCompare(`${b.date || ''} ${b.time || ''}`)),
    [items, dirFilter]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div className="font-semibold">Live Sorted Schedule Board ({board.length} movements)</div>
        <select value={dirFilter} onChange={(e) => setDirFilter(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {['All', 'Departure', 'Arrival', 'Transfer'].map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b21_tour_schedule"
        title="Tour Departure & Arrival Schedule Board"
        filenamePrefix="tour-schedule-board"
        fields={[
          {key: 'tourRef', label: 'Tour / Booking Ref', required: true, placeholder: 'GRP-2026-14'},
          {key: 'direction', label: 'Movement Type', type: 'select', options: ['Departure', 'Arrival', 'Transfer']},
          {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'time', label: 'Time', type: 'time', defaultValue: '09:15'},
          {key: 'pickupZone', label: 'Location / Pickup Zone', required: true, placeholder: 'Terminal 3 Arrival Gate B'},
          {key: 'transportRef', label: 'Transport / Flight Ref', placeholder: 'COACH-04 / LH-761'},
          {key: 'status', label: 'Movement Status', type: 'select', options: ['Scheduled', 'Boarding', 'In Transit', 'Completed', 'Delayed']},
        ]}
      />
    </div>
  );
}

function TravelSupplierDirectory() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_supplier"
      title="Travel Supplier Directory"
      filenamePrefix="travel-suppliers"
      fields={[
        {key: 'supplierName', label: 'Supplier Name', required: true, placeholder: 'Alpine Coach Services AG'},
        {key: 'category', label: 'Supplier Type', type: 'select', options: ['Hotel / Resort', 'Transport / Coach', 'Tour Guide', 'Activity Operator', 'Local DMC', 'Airline / Consolidator']},
        {key: 'location', label: 'City / Region', required: true, placeholder: 'Zurich, Switzerland'},
        {key: 'contactRef', label: 'Contact Person & Phone/Email', required: true, placeholder: 'Marc Weber (+41-44-xxx)'},
        {key: 'currency', label: 'Settlement Currency', type: 'select', options: CURRENCIES},
        {key: 'slaNotes', label: 'Contract / SLA & Cancellation Notes', type: 'textarea', placeholder: 'Net 14 days · Free cancel 7 days prior'},
      ]}
    />
  );
}

function TravelSalesAnalyser() {
  const {items: enquiries} = useLocalKindStore<{id: string; kind: string; status?: string}>('business', 'b21_travel_enquiry');
  const {items: bookings} = useLocalKindStore<{id: string; kind: string; destination?: string; packageName?: string; totalAmount?: number; currency?: string; status?: string}>('business', 'b21_travel_booking');
  const [csvText, setCsvText] = useState('');

  const combinedBookings = useMemo(() => {
    const extra: Array<{packageName?: string; totalAmount?: number; status?: string}> = [];
    for (const line of csvText.split(/\r?\n/)) {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length >= 2 && Number.isFinite(Number(parts[1]))) {
        extra.push({packageName: parts[0], totalAmount: Number(parts[1]), status: parts[2] || 'Confirmed'});
      }
    }
    return [...bookings, ...extra];
  }, [bookings, csvText]);

  const stats = useMemo(() => analyseTravelSales(enquiries, combinedBookings), [enquiries, combinedBookings]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Total Sales Volume', stats.totalSales.toFixed(2)],
          ['Active Bookings', stats.activeBookingsCount],
          ['Enquiries Pipeline', stats.totalEnquiries],
          ['Conversion Rate', `${stats.conversionPct}%`],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold">Sales by Package / Destination</div>
        {stats.topPackages.length ? (
          <MiniBarSvgChart data={stats.topPackages} />
        ) : (
          <p className="text-slate-500">Add bookings in Travel Booking Register (#2007) or paste CSV rows below (`PackageName,Amount,Status`).</p>
        )}
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="Optional CSV rows to include: Alpine Tour,3200,Confirmed"
          className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
        />
      </div>
    </div>
  );
}

function TravelDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: customers} = useLocalKindStore('business', 'b21_travel_customer');
  const {items: enquiries} = useLocalKindStore('business', 'b21_travel_enquiry');
  const {items: bookings} = useLocalKindStore('business', 'b21_travel_booking');
  const {items: visas} = useLocalKindStore('business', 'b21_visa_tracking');
  const suiteTools = useMemo(() => ALL_TOOLS.filter((t) => t.suiteId === 'suite-80' && t.componentKey !== 'b21-2025'), []);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Customers', customers.length],
          ['Enquiries', enquiries.length],
          ['Bookings', bookings.length],
          ['Visa Applications', visas.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold text-sm">Travel Agency & Tour Operations Modules (#2001–#2024)</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {suiteTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
            >
              <span className="truncate font-medium">#{t.batchNumber} {t.name}</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
