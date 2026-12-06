import React, {useMemo, useState} from 'react';
import {Download, ExternalLink} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcSportsFacilityRental, detectGymTimeSlotConflict, summariseGymPerformance} from './batch21GymEngines';

export function renderBatch21GymPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (k === 'b21-2089') return <GymClassBookingManager />;
  if (k === 'b21-2090') return <GymFacilityZonePlanner />;
  if (k === 'b21-2091') return <SportsCourtReservationManager />;
  if (k === 'b21-2092') return <SportsFacilityRentalCalculator />;
  if (k === 'b21-2093') return <GymEquipmentAssetRegister />;
  if (k === 'b21-2094') return <GymEquipmentMaintenancePlanner />;
  if (k === 'b21-2095') return <GymEquipmentUsageLog />;
  if (k === 'b21-2096') return <GymStaffRosterScheduler />;
  if (k === 'b21-2097') return <GymRevenuePerformanceAnalyser />;
  if (k === 'b21-2098') return <GymOperatingExpenseRegister />;
  if (k === 'b21-2099') return <GymSafetyIncidentRegister />;
  if (k === 'b21-2100') return <GymDashboard onOpenTool={props.onOpenTool} />;
  return null;
}

function GymClassBookingManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_class_bookings"
      title="Gym Class Booking & Attendance Manager"
      filenamePrefix="gym-class-bookings"
      notice="Enforces entered class capacity limits: prevents confirming seats above max capacity unless placed as Waitlisted."
      noticeTone="blue"
      fields={[
        {key: 'classRef', label: 'Class Code / Date', required: true, placeholder: 'CLS-HIIT-07'},
        {key: 'memberId', label: 'Member ID', required: true, placeholder: 'GYM-2026-0192'},
        {key: 'memberName', label: 'Member Name', required: true, placeholder: 'Siddharth Rao'},
        {key: 'classCap', label: 'Class Max Spots', type: 'number', defaultValue: 20},
        {key: 'status', label: 'Booking Status', type: 'select', options: ['Booked', 'Attended', 'Waitlisted', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (!['Booked', 'Attended'].includes(String(draft.status))) return null;
        const cap = Math.max(1, Number(draft.classCap || 20));
        const activeInClass = existing.filter(
          (x) =>
            String(x.classRef || '').trim().toUpperCase() === String(draft.classRef || '').trim().toUpperCase() &&
            ['Booked', 'Attended'].includes(String(x.status))
        );
        if (activeInClass.length >= cap) {
          return `Class "${draft.classRef}" has reached max capacity (${cap} spots). Use "Waitlisted" instead.`;
        }
        return null;
      }}
    />
  );
}

function GymFacilityZonePlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_zones"
      title="Gym Facility & Zone Allocation Planner"
      filenamePrefix="gym-zone-allocations"
      notice="Detects overlapping time allocations for the same studio or training zone."
      noticeTone="blue"
      fields={[
        {key: 'zoneName', label: 'Facility Zone / Studio', type: 'select', options: ['Studio A (Group)', 'Studio B (Spin/Yoga)', 'Functional Turf Zone', 'Strength Platform Area', 'Swimming Pool Lanes', 'Recovery / Ice Studio']},
        {key: 'activityTitle', label: 'Activity / Event', required: true, placeholder: 'Kettlebell Conditioning Workshop'},
        {key: 'maxCapacity', label: 'Max Zone Capacity', type: 'number', defaultValue: 25},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '17:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '18:30'},
        {key: 'status', label: 'Status', type: 'select', options: ['Allocated', 'In Progress', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectGymTimeSlotConflict(
          'zoneName',
          {
            resourceValue: String(draft.zoneName || ''),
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

function SportsCourtReservationManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_courts"
      title="Sports Court Reservation Manager"
      filenamePrefix="sports-court-bookings"
      notice="Prevents double-booking the same badminton, tennis, squash, basketball, or padel court time slot."
      noticeTone="blue"
      fields={[
        {key: 'courtName', label: 'Court / Field', type: 'select', options: ['Badminton Court 1', 'Badminton Court 2', 'Tennis Court A', 'Squash Court 1', 'Basketball Half-Court', 'Padel Court 1']},
        {key: 'bookedBy', label: 'Member / Group Name', required: true, placeholder: 'Karan Malhotra'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '18:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '19:00'},
        {key: 'rentalFee', label: 'Rental Fee', type: 'number', defaultValue: 30},
        {key: 'status', label: 'Status', type: 'select', options: ['Reserved', 'Checked In', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectGymTimeSlotConflict(
          'courtName',
          {
            resourceValue: String(draft.courtName || ''),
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

function SportsFacilityRentalCalculator() {
  const {showToast} = useApp();
  const [facilityName, setFacilityName] = useState('Tennis Court A + Floodlights');
  const [currency, setCurrency] = useState('USD');
  const [hourlyRate, setHourlyRate] = useState(40);
  const [hours, setHours] = useState(2.5);
  const [equipmentHireFee, setEquipmentHireFee] = useState(15);
  const [memberDiscountPct, setMemberDiscountPct] = useState(15);
  const [taxPct, setTaxPct] = useState(8);

  const res = useMemo(
    () => calcSportsFacilityRental({hourlyRate, hours, equipmentHireFee, memberDiscountPct, taxPct}),
    [hourlyRate, hours, equipmentHireFee, memberDiscountPct, taxPct]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `SPORTS FACILITY RENTAL QUOTE — ${facilityName}`,
      `Date: ${todayYmd()} · Currency: ${currency}`,
      [
        {
          heading: 'Fee Breakdown',
          lines: [
            `Court / Field Hire (${hours}h × ${currency} ${hourlyRate}/h): ${currency} ${res.baseRental.toFixed(2)}`,
            `Equipment Hire: ${currency} ${equipmentHireFee.toFixed(2)}`,
            `Member Discount (${memberDiscountPct}%): -${currency} ${res.discountAmount.toFixed(2)}`,
            `Tax (${taxPct}%): +${currency} ${res.taxAmount.toFixed(2)}`,
            `Total Rental Payable: ${currency} ${res.totalDue.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `facility-rental-${todayYmd()}.pdf`);
    showToast('Facility rental quote PDF generated.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <label className="space-y-1 sm:col-span-2"><span className="text-[11px] text-slate-500">Court / Turf / Facility</span><input value={facilityName} onChange={(e) => setFacilityName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Hourly Rate</span><input type="number" step="any" value={hourlyRate} onChange={(e) => setHourlyRate(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Duration (Hours)</span><input type="number" step="any" value={hours} onChange={(e) => setHours(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Equipment Hire Fee</span><input type="number" step="any" value={equipmentHireFee} onChange={(e) => setEquipmentHireFee(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Member Discount %</span><input type="number" step="any" value={memberDiscountPct} onChange={(e) => setMemberDiscountPct(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Tax %</span><input type="number" step="any" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-lg font-bold font-mono">Total Rental Due: {currency} {res.totalDue.toFixed(2)}</div>
          <div className="text-slate-500">Base: {res.baseRental.toFixed(2)} · Discount: -{res.discountAmount.toFixed(2)} · Tax: +{res.taxAmount.toFixed(2)}</div>
        </div>
        <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Quote</button>
      </div>
    </div>
  );
}

function GymEquipmentAssetRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_assets"
      title="Gym Equipment Asset Register"
      filenamePrefix="gym-equipment-assets"
      fields={[
        {key: 'assetId', label: 'Serial / Asset ID', required: true, placeholder: 'EQ-RACK-04'},
        {key: 'equipmentName', label: 'Equipment Name', required: true, placeholder: 'Commercial Power Rack + Cable Tower'},
        {key: 'manufacturer', label: 'Brand / Model', required: true, placeholder: 'Technogym / Rogue'},
        {key: 'zone', label: 'Floor Zone', required: true, placeholder: 'Main Strength Floor'},
        {key: 'warrantyExpiry', label: 'Warranty Expiry', type: 'date', defaultValue: '2028-12-31'},
        {key: 'condition', label: 'Condition', type: 'select', options: ['Excellent', 'Operational', 'Minor Wear', 'Needs Maintenance', 'Decommissioned']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const id = String(draft.assetId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.assetId || '').trim().toUpperCase() === id)) {
          return `Asset ID "${id}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function GymEquipmentMaintenancePlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_maintenance"
      title="Gym Equipment Inspection & Maintenance Planner"
      filenamePrefix="gym-equipment-maintenance"
      fields={[
        {key: 'assetId', label: 'Asset ID', required: true, placeholder: 'EQ-TREAD-02'},
        {key: 'issue', label: 'Inspection / Fault Log', required: true, placeholder: 'Belt tracking drift & lubrication due'},
        {key: 'dueDate', label: 'Scheduled Service Date', type: 'date', defaultValue: todayYmd()},
        {key: 'technician', label: 'Technician / Vendor', placeholder: 'FitTech Maintenance Services'},
        {key: 'status', label: 'Maintenance Status', type: 'select', options: ['Scheduled', 'Tagged Out (Downtime)', 'In Repair', 'Completed / Cleared']},
      ]}
    />
  );
}

function GymEquipmentUsageLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_eq_usage"
      title="Gym Equipment Usage Log"
      filenamePrefix="gym-equipment-usage"
      fields={[
        {key: 'assetId', label: 'Asset ID', required: true, placeholder: 'EQ-TREAD-02'},
        {key: 'logDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'hoursLogged', label: 'Operating Hours Logged', type: 'number', defaultValue: 6.5},
        {key: 'cyclesCount', label: 'Completed Sessions / Cycles', type: 'number', defaultValue: 18},
        {key: 'wearNotes', label: 'Wear / Sound Observations', placeholder: 'Smooth operation; deck clean'},
      ]}
    />
  );
}

function GymStaffRosterScheduler() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_roster"
      title="Gym Staff Roster & Duty Scheduler"
      filenamePrefix="gym-staff-roster"
      fields={[
        {key: 'staffName', label: 'Staff Name', required: true, placeholder: 'Vikram Singh'},
        {key: 'role', label: 'Duty Role', type: 'select', options: ['Floor Trainer', 'Front Desk / Reception', 'Facility Cleaner', 'Court Marshal / Supervisor', 'Operations Manager']},
        {key: 'date', label: 'Shift Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '06:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '14:00'},
        {key: 'notes', label: 'Zone / Handover Notes', placeholder: 'Opening checklist & studio A setup'},
      ]}
      validateBeforeSave={(draft) => (String(draft.endTime || '') <= String(draft.startTime || '') ? 'Shift end time must be after start time.' : null)}
    />
  );
}

function GymRevenuePerformanceAnalyser() {
  const {items: renewals} = useLocalKindStore<{id: string; kind: string; fee?: number}>('business', 'b21_gym_renewal');
  const {items: ptPackages} = useLocalKindStore<{id: string; kind: string; price?: number}>('business', 'b21_gym_pt_packages');
  const {items: courts} = useLocalKindStore<{id: string; kind: string; rentalFee?: number; status?: string}>('business', 'b21_gym_courts');
  const {items: expenses} = useLocalKindStore<{id: string; kind: string; amount?: number; category?: string}>('business', 'b21_gym_expenses');

  const summary = useMemo(() => summariseGymPerformance({renewals, ptPackages, courts, expenses}), [renewals, ptPackages, courts, expenses]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Total Local Revenue', summary.totalRevenue.toFixed(2)],
          ['Membership Renewals', summary.membershipRev.toFixed(2)],
          ['PT + Court Bookings', (summary.ptRev + summary.courtRev).toFixed(2)],
          ['Net Operating Result', summary.netOperating.toFixed(2)],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Revenue vs Operating Expense Breakdown</div>
        <MiniBarSvgChart
          data={[
            {label: 'Membership Renewals', value: summary.membershipRev, color: '#2563eb'},
            {label: 'PT Packages', value: summary.ptRev, color: '#059669'},
            {label: 'Court Rentals', value: summary.courtRev, color: '#0891b2'},
            {label: 'Operating Expenses', value: summary.totalExpenses, color: '#e11d48'},
          ]}
        />
      </div>
    </div>
  );
}

function GymOperatingExpenseRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_expenses"
      title="Gym Operating Expense Register"
      filenamePrefix="gym-operating-expenses"
      fields={[
        {key: 'expenseDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'category', label: 'Expense Category', type: 'select', options: ['Facility Rent', 'Staff Payroll', 'Electricity & Water Utilities', 'Equipment Maintenance', 'Cleaning & Consumables', 'Marketing & Misc']},
        {key: 'vendor', label: 'Vendor / Payee', required: true, placeholder: 'City Power Utility'},
        {key: 'amount', label: 'Amount', type: 'number', defaultValue: 450},
        {key: 'notes', label: 'Invoice / Ref Notes', placeholder: 'Monthly electric bill INV-904'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Expense Entries', value: items.length},
        {label: 'Total Recorded Expenses', value: items.reduce((s, i) => s + Number(i.amount || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function GymSafetyIncidentRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_gym_safety_incidents"
      title="Gym Safety Incident & Maintenance Report Register"
      filenamePrefix="gym-safety-incidents"
      notice="Internal facility log ONLY. Does NOT contact emergency services or replace statutory health, safety, or regulatory incident reporting."
      fields={[
        {key: 'incidentRef', label: 'Incident Ref', required: true, placeholder: 'INC-2026-04'},
        {key: 'incidentDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'zone', label: 'Location / Zone', required: true, placeholder: 'Free Weights Rack #3'},
        {key: 'severity', label: 'Severity', type: 'select', options: ['Hazard / Near Miss', 'Minor Facility Issue', 'First Aid Applied', 'Serious Incident (Escalate Externally)']},
        {key: 'description', label: 'Observation & Actions Taken', required: true, type: 'textarea', placeholder: 'Loose floor mat taped & replaced immediately; no injury'},
        {key: 'status', label: 'Closure Status', type: 'select', options: ['Open', 'Corrective Action Pending', 'Verified & Closed']},
      ]}
    />
  );
}

function GymDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: members} = useLocalKindStore('business', 'b21_gym_member');
  const {items: checkins} = useLocalKindStore('business', 'b21_gym_checkin');
  const {items: pt} = useLocalKindStore('business', 'b21_gym_pt_schedule');
  const {items: courts} = useLocalKindStore('business', 'b21_gym_courts');
  const suiteTools = useMemo(() => ALL_TOOLS.filter((t) => t.suiteId === 'suite-83' && t.componentKey !== 'b21-2100'), []);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Registered Members', members.length],
          ['Logged Check-Ins', checkins.length],
          ['PT Sessions', pt.length],
          ['Court Bookings', courts.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold text-sm">Gym & Sports Facility Modules (#2076–#2099)</div>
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
