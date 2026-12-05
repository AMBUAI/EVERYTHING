import React, {useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, daysBetweenYmd, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {checkDuplicatePatientRef, detectClinicSlotOverlap, evaluateInventoryStatus} from './batch18ClinicEngines';

const CLINIC_ADMIN_NOTICE =
  'Administrative & operational clinic recordkeeping ONLY — does NOT diagnose medical conditions, prescribe treatment, make clinical triage decisions, or replace certified EHR/EMR systems.';

const ClinicProfileTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; clinicName: string; phone: string; address: string; operatingHours: string; departments: string; serviceCategories: string}>('business', 'b18_cli_profile');
  const [clinicName, setClinicName] = useState('Community Care Outpatient Clinic');
  const [phone, setPhone] = useState('+1-555-0140');
  const [address, setAddress] = useState('420 Oak Avenue, Suite 200');
  const [operatingHours, setOperatingHours] = useState('Mon–Sat 08:00–18:00');
  const [departments, setDepartments] = useState('General Reception, Outpatients, Diagnostics Admin, Pharmacy Counter');
  const [serviceCategories, setServiceCategories] = useState('Scheduled Visits, Follow-ups, Lab Admin, Certificates');

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={CLINIC_ADMIN_NOTICE} tone="amber" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!clinicName.trim()) { showToast('Clinic name is required.', 'error'); return; }
        await saveItem({clinicName, phone, address, operatingHours, departments, serviceCategories});
        showToast('Clinic administrative profile saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Clinic Name *</span><input value={clinicName} onChange={(e) => setClinicName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Reception Contact</span><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Address</span><input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Operating Hours</span><input value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Departments</span><input value={departments} onChange={(e) => setDepartments(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Admin Service Categories</span><input value={serviceCategories} onChange={(e) => setServiceCategories(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="sm:col-span-2 flex flex-wrap gap-2">
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Profile</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf(clinicName, 'Clinic Operational Summary', [{heading: address, lines: [`Contact: ${phone}`, `Hours: ${operatingHours}`, `Departments: ${departments}`, `Services: ${serviceCategories}`]}]);
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'clinic-profile.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
          <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob(clinicName, `<h1>${escHtml(clinicName)}</h1><p>${escHtml(address)} · ${escHtml(phone)}</p><p><strong>Hours:</strong> ${escHtml(operatingHours)}</p><p><strong>Departments:</strong> ${escHtml(departments)}</p>`), 'clinic-profile.html')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">HTML Summary</button>
        </div>
      </form>
      {items.map((p) => (
        <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center">
          <div><strong>{p.clinicName}</strong> — {p.operatingHours} ({p.departments})</div>
          <button type="button" onClick={() => void removeItem(p.id)} className="text-rose-600">Remove</button>
        </div>
      ))}
    </div>
  );
};

export function renderBatch18ClinicPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  const {showToast} = useApp();
  if (!['b18-1751', 'b18-1752', 'b18-1753', 'b18-1754', 'b18-1755', 'b18-1756', 'b18-1757', 'b18-1758', 'b18-1759', 'b18-1760', 'b18-1761', 'b18-1762', 'b18-1763'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1751' && <ClinicProfileTool />}
      {k === 'b18-1752' && (
        <B15PrivacyPinGate configKey="pin_b18_cli_patients" label="Patient Registration Administration" notice="Stores administrative contact & internal reference records ONLY — omit clinical/diagnostic details. Protected by local PIN.">
          <GenericCrudRegister
            store="contacts"
            kind="b18_cli_patients"
            title="Patient Registration Administration"
            filenamePrefix="patient-admin-registry"
            fields={[
              {key: 'patientRef', label: 'Internal Patient Ref #', required: true},
              {key: 'fullName', label: 'Administrative Name', required: true},
              {key: 'phone', label: 'Contact Phone', maskDisplay: true},
              {key: 'regDate', label: 'Registered Date', type: 'date', defaultValue: todayYmd()},
              {key: 'status', label: 'Record Status', type: 'select', options: ['Active', 'Inactive', 'Archived']},
              {key: 'auditNote', label: 'Correction / Admin Audit Note', placeholder: 'e.g. Updated phone per request'},
            ]}
            validateBeforeSave={(draft, existing) =>
              checkDuplicatePatientRef(
                {patientRef: String(draft.patientRef), phone: String(draft.phone || '')},
                existing.map((e) => ({id: e.id, patientRef: String(e.patientRef || ''), phone: String(e.phone || '')}))
              )
            }
          />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1753' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_appts"
          title="Patient Appointment Scheduler"
          filenamePrefix="clinic-appointments"
          notice={CLINIC_ADMIN_NOTICE}
          fields={[
            {key: 'patientRef', label: 'Patient Admin Ref #', required: true},
            {key: 'clinicianOrDept', label: 'Clinician / Department', required: true},
            {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Start (HH:MM)', type: 'time', required: true, defaultValue: '09:00'},
            {key: 'endHm', label: 'End (HH:MM)', type: 'time', required: true, defaultValue: '09:30'},
            {key: 'status', label: 'Status', type: 'select', options: ['Booked', 'Checked In', 'Completed', 'Cancelled']},
          ]}
          validateBeforeSave={(draft, existing) =>
            detectClinicSlotOverlap(
              {resourceName: String(draft.clinicianOrDept), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.filter((x) => x.status !== 'Cancelled').map((e) => ({id: e.id, resourceName: String(e.clinicianOrDept || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            )
          }
          extraBadges={(it) => (
            <button type="button" onClick={() => { void createSharedReminderB14({title: `Clinic Appt: ${it.patientRef}`, description: String(it.clinicianOrDept), date: String(it.dateYmd || todayYmd()), time: String(it.startHm || '09:00')}); showToast('Appointment reminder added.', 'success'); }} className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">
              +Rem
            </button>
          )}
        />
      )}
      {k === 'b18-1754' && (
        <GenericCrudRegister
          store="contacts"
          kind="b18_cli_doc_avail"
          title="Doctor Availability Planner"
          filenamePrefix="doctor-availability"
          fields={[
            {key: 'clinicianName', label: 'Clinician / Practitioner', required: true},
            {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Available From', type: 'time', required: true, defaultValue: '08:30'},
            {key: 'endHm', label: 'Available To', type: 'time', required: true, defaultValue: '16:30'},
            {key: 'recurringPattern', label: 'Recurrence', type: 'select', options: ['One-off', 'Weekly Recurring', 'Biweekly']},
            {key: 'availabilityType', label: 'Block Type', type: 'select', options: ['Available Clinic Window', 'Unavailable / Leave']},
          ]}
          validateBeforeSave={(draft, existing) =>
            detectClinicSlotOverlap(
              {resourceName: String(draft.clinicianName), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceName: String(e.clinicianName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            )
          }
        />
      )}
      {k === 'b18-1755' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_queue"
          title="Clinic Queue Management Board"
          filenamePrefix="clinic-queue"
          notice="Front-desk administrative queue ONLY — strictly staff-ordered and must NOT determine medical urgency or clinical triage priority."
          fields={[
            {key: 'queueNo', label: 'Queue Token #', required: true},
            {key: 'patientRef', label: 'Patient Admin Ref #', required: true},
            {key: 'department', label: 'Counter / Dept', required: true},
            {key: 'checkInHm', label: 'Check-In (HH:MM)', type: 'time', defaultValue: '09:05'},
            {key: 'status', label: 'Queue State', type: 'select', options: ['Waiting', 'Called', 'In Consultation Room', 'Completed']},
          ]}
        />
      )}
      {k === 'b18-1756' && (
        <GenericCrudRegister store="business" kind="b18_cli_depts" title="Clinic Department Register" filenamePrefix="clinic-departments" fields={[
          {key: 'deptCode', label: 'Dept Code', required: true},
          {key: 'deptName', label: 'Department Name', required: true},
          {key: 'location', label: 'Floor / Wing'},
          {key: 'extension', label: 'Contact Ext'},
          {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive']},
        ]} />
      )}
      {k === 'b18-1757' && (
        <GenericCrudRegister
          store="contacts"
          kind="b18_cli_roster"
          title="Clinic Staff Roster Planner"
          filenamePrefix="clinic-staff-roster"
          fields={[
            {key: 'staffName', label: 'Staff Member', required: true},
            {key: 'role', label: 'Role', type: 'select', options: ['Receptionist', 'Nurse Coordinator', 'Admin Officer', 'Lab Tech', 'Facility Support']},
            {key: 'department', label: 'Department', required: true},
            {key: 'dateYmd', label: 'Shift Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Shift Start', type: 'time', required: true, defaultValue: '08:00'},
            {key: 'endHm', label: 'Shift End', type: 'time', required: true, defaultValue: '16:00'},
            {key: 'recurring', label: 'Recurring Weekly?', type: 'checkbox'},
          ]}
          validateBeforeSave={(draft, existing) =>
            detectClinicSlotOverlap(
              {resourceName: String(draft.staffName), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceName: String(e.staffName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            )
          }
        />
      )}
      {k === 'b18-1758' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_rooms"
          title="Clinic Room Allocation Planner"
          filenamePrefix="clinic-rooms"
          fields={[
            {key: 'roomName', label: 'Consultation / Procedure Room', required: true},
            {key: 'assignedTo', label: 'Assigned Clinician / Service', required: true},
            {key: 'dateYmd', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'From (HH:MM)', type: 'time', required: true, defaultValue: '09:00'},
            {key: 'endHm', label: 'To (HH:MM)', type: 'time', required: true, defaultValue: '12:00'},
          ]}
          validateBeforeSave={(draft, existing) =>
            detectClinicSlotOverlap(
              {resourceName: String(draft.roomName), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceName: String(e.roomName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            )
          }
        />
      )}
      {k === 'b18-1759' && (
        <GenericCrudRegister store="business" kind="b18_cli_equip" title="Clinic Equipment Register" filenamePrefix="clinic-equipment" fields={[
          {key: 'assetTag', label: 'Asset Tag / ID', required: true},
          {key: 'equipName', label: 'Equipment Name', required: true},
          {key: 'makeModel', label: 'Manufacturer / Model'},
          {key: 'department', label: 'Department', required: true},
          {key: 'warrantyRef', label: 'Purchase / Warranty Ref'},
          {key: 'status', label: 'Operational Status', type: 'select', options: ['Operational', 'Calibration Due', 'Out of Service']},
        ]} />
      )}
      {k === 'b18-1760' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_eq_maint"
          title="Medical Equipment Maintenance Scheduler"
          filenamePrefix="medical-equipment-maintenance"
          notice="Maintenance schedule log ONLY — does NOT provide regulatory biomedical safety or calibration certification."
          fields={[
            {key: 'assetTag', label: 'Equipment Asset Tag', required: true},
            {key: 'equipName', label: 'Device Name', required: true},
            {key: 'serviceProvider', label: 'Biomedical Service Provider', required: true},
            {key: 'nextServiceDate', label: 'Next Service Due', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Overdue', 'Completed']},
          ]}
          extraBadges={(it) => {
            const d = daysBetweenYmd(todayYmd(), String(it.nextServiceDate || todayYmd()));
            return <span className={`px-2 py-0.5 rounded font-mono ${d <= 14 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{d}d</span>;
          }}
        />
      )}
      {k === 'b18-1761' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_inv"
          title="Clinic Inventory Register"
          filenamePrefix="clinic-inventory"
          notice="Administrative stock count register ONLY — does NOT make clinical product suitability or prescribing decisions."
          fields={[
            {key: 'itemName', label: 'Consumable Item', required: true},
            {key: 'unit', label: 'Unit', defaultValue: 'Box'},
            {key: 'qtyOnHand', label: 'Current Stock Qty', type: 'number', required: true, defaultValue: 20},
            {key: 'reorderThreshold', label: 'Low Stock Threshold', type: 'number', defaultValue: 8},
            {key: 'batchRef', label: 'Batch Ref'},
          ]}
          extraBadges={(it) => {
            const ev = evaluateInventoryStatus({qtyOnHand: Number(it.qtyOnHand || 0), reorderThreshold: Number(it.reorderThreshold || 0), todayYmd: todayYmd()});
            return <span className={`px-2 py-0.5 rounded ${ev.lowStock ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{ev.lowStock ? 'Low Stock' : 'Stock OK'}</span>;
          }}
        />
      )}
      {k === 'b18-1762' && (
        <GenericCrudRegister
          store="business"
          kind="b18_cli_expiry"
          title="Medical Supply Expiry Tracker"
          filenamePrefix="medical-supply-expiry"
          notice="Batch rotation (FIFO/FEFO) administrative monitor ONLY — inspect physical packaging prior to clinical dispensing."
          fields={[
            {key: 'supplyName', label: 'Supply Item', required: true},
            {key: 'batchId', label: 'Batch / Lot ID', required: true},
            {key: 'qty', label: 'Quantity', type: 'number', defaultValue: 10},
            {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'rotationRule', label: 'Stock Rotation', type: 'select', options: ['FEFO (First Expired First Out)', 'FIFO (First In First Out)']},
          ]}
          extraBadges={(it) => {
            const ev = evaluateInventoryStatus({qtyOnHand: 10, reorderThreshold: 1, expiryYmd: String(it.expiryDate || todayYmd()), todayYmd: todayYmd()});
            return <span className={`px-2 py-0.5 rounded font-mono ${ev.expiryState === 'Expired' ? 'bg-rose-100 text-rose-700' : ev.expiryState.startsWith('Expiring') ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{ev.daysToExpiry}d · {ev.expiryState}</span>;
          }}
        />
      )}
      {k === 'b18-1763' && (
        <GenericCrudRegister
          store="finance"
          kind="b18_cli_req"
          title="Clinic Purchase Requisition Manager"
          filenamePrefix="clinic-requisitions"
          fields={[
            {key: 'reqRef', label: 'Requisition #', required: true},
            {key: 'department', label: 'Requesting Dept', required: true},
            {key: 'itemSummary', label: 'Requested Items', required: true},
            {key: 'qty', label: 'Quantity', type: 'number', defaultValue: 1},
            {key: 'status', label: 'Approval Status', type: 'select', options: ['Pending', 'Approved', 'Ordered', 'Declined']},
            {key: 'approvalRef', label: 'Approval / PO Reference'},
          ]}
          headerActions={props.onOpenTool ? (
            <button type="button" onClick={() => props.onOpenTool?.('b9-804-purchase-order-generator')} className="h-8 px-2.5 rounded border border-blue-300 text-blue-700">
              Open PO Generator
            </button>
          ) : undefined}
        />
      )}
    </ToolShell>
  );
}
