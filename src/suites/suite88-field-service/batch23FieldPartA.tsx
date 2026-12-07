import React, {useMemo, useState} from 'react';
import {Bell, Download, ExternalLink, MapPin, Plus, Printer, Trash2} from 'lucide-react';
import {createSharedReminderB14, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {
  buildHtmlDocumentBlob,
  GenericCrudRegister,
  MiniBarSvgChart,
  SuiteNotice,
  useLocalKindStore,
} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcWarrantyStatus,
  planFieldRoute,
  type RouteStopInput,
} from './batch23FieldEngines';

export function renderBatch23FieldPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2201') return <FieldCustomerRegister />;
  if (k === 'b23-2202') return <ServiceRequestManager />;
  if (k === 'b23-2203') return <FieldTechnicianProfileManager />;
  if (k === 'b23-2204') return <TechnicianAssignmentPlanner />;
  if (k === 'b23-2205') return <FieldDispatchBoard />;
  if (k === 'b23-2206') return <FieldAppointmentScheduler />;
  if (k === 'b23-2207') return <FieldRoutePlanner />;
  if (k === 'b23-2208') return <TechnicianDailyWorkPlanner />;
  if (k === 'b23-2209') return <ServiceJobCardGenerator />;
  if (k === 'b23-2210') return <ServiceWorkOrderManager />;
  if (k === 'b23-2211') return <EquipmentServiceHistoryRegister />;
  if (k === 'b23-2212') return <EquipmentWarrantyClaimTracker />;
  return null;
}

function FieldCustomerRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b23_fs_cust_pin"
      label="Field Service Customer Register"
      notice="Protected locally with an optional privacy PIN to safeguard customer addresses and masked contact numbers."
    >
      <GenericCrudRegister
        store="business"
        kind="b23_fs_customer"
        title="Field Service Customer Register"
        filenamePrefix="fs-customer-register"
        notice="Stores customer account references, site addresses, equipment summary, and masked contact details locally."
        noticeTone="blue"
        fields={[
          {key: 'custRef', label: 'Customer ID', required: true, placeholder: 'CUST-204'},
          {key: 'customerName', label: 'Customer / Site Name', required: true, placeholder: 'Apex Cold Storage Ltd'},
          {key: 'contactPhone', label: 'Phone / Contact', required: true, placeholder: '+44 7700 900123', maskDisplay: true},
          {key: 'serviceAddress', label: 'Service Address', required: true, placeholder: 'Unit 4, Harlow Industrial Park'},
          {key: 'equipmentSummary', label: 'Primary Equipment', placeholder: 'Chiller Carrier 30XA'},
          {key: 'historyNotes', label: 'Service Notes', type: 'textarea', hideInTable: true},
        ]}
        validateBeforeSave={(draft, existing) => {
          const id = String(draft.custRef || '').trim().toUpperCase();
          if (existing.some((x) => String(x.custRef || '').trim().toUpperCase() === id)) {
            return `Customer ID "${id}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [{label: 'Registered Customers', value: items.length}]}
      />
    </B15PrivacyPinGate>
  );
}

function ServiceRequestManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_request"
      title="Field Service Request Manager"
      filenamePrefix="fs-service-requests"
      notice="Log customer service requests with unique reference numbers, issue descriptions, priority levels, and dispatch statuses."
      noticeTone="blue"
      fields={[
        {key: 'requestRef', label: 'Request Number', required: true, placeholder: 'SR-2202-01'},
        {key: 'customerName', label: 'Customer / Site', required: true, placeholder: 'Apex Cold Storage'},
        {key: 'category', label: 'Category', type: 'select', options: ['HVAC / Refrigeration', 'Electrical', 'Plumbing', 'IT / Hardware', 'Machinery', 'Appliance', 'General']},
        {key: 'priority', label: 'Priority', type: 'select', options: ['Emergency', 'High', 'Normal', 'Low']},
        {key: 'location', label: 'Service Location', required: true, placeholder: 'Harlow Unit 4'},
        {key: 'requestDate', label: 'Request Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Pending', 'Assigned', 'Dispatched', 'In Progress', 'Completed']},
        {key: 'description', label: 'Issue Description', type: 'textarea', required: true, hideInTable: true},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.requestRef || '').trim().toUpperCase();
        if (existing.some((x) => String(x.requestRef || '').trim().toUpperCase() === ref)) {
          return `Request Number "${ref}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Requests', value: items.length},
        {label: 'Open / Pending', value: items.filter((i) => i.status !== 'Completed').length},
        {label: 'Emergency / High', value: items.filter((i) => i.priority === 'Emergency' || i.priority === 'High').length},
      ]}
    />
  );
}

function FieldTechnicianProfileManager() {
  return (
    <B15PrivacyPinGate
      configKey="b23_fs_tech_pin"
      label="Field Technician Profile Manager"
      notice="Protected locally with an optional privacy PIN to safeguard technician contact numbers and certifications."
    >
      <GenericCrudRegister
        store="business"
        kind="b23_fs_tech"
        title="Field Technician Profile Manager"
        filenamePrefix="fs-technicians"
        notice="Maintain technician IDs, technical certifications, service zones, and active availability locally."
        noticeTone="blue"
        fields={[
          {key: 'techId', label: 'Technician ID', required: true, placeholder: 'TECH-07'},
          {key: 'fullName', label: 'Technician Name', required: true, placeholder: 'Rohan Deshmukh'},
          {key: 'skills', label: 'Skills & Trades', required: true, placeholder: 'HVAC, Electrical, PLC'},
          {key: 'qualifications', label: 'Certifications / Licences', placeholder: 'F-Gas Cat 1, Safe Isolation'},
          {key: 'serviceArea', label: 'Service Zone', placeholder: 'North & East Zone'},
          {key: 'contactRef', label: 'Phone / Radio Contact', placeholder: '+44 7700 900777', maskDisplay: true},
          {key: 'availability', label: 'Availability', type: 'select', options: ['Available', 'On Job', 'Standby', 'Off Duty']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const id = String(draft.techId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.techId || '').trim().toUpperCase() === id)) {
            return `Technician ID "${id}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Technicians', value: items.length},
          {label: 'Available Now', value: items.filter((i) => i.availability === 'Available').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function TechnicianAssignmentPlanner() {
  const {showToast} = useApp();
  const requests = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_request');
  const techs = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_tech');
  const assignments = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_assignment');

  const [selectedReq, setSelectedReq] = useState('');
  const [selectedTech, setSelectedTech] = useState('');
  const [assignDate, setAssignDate] = useState(todayYmd());
  const [notes, setNotes] = useState('');

  const workloadData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of techs.items) counts.set(String(t.fullName || t.techId), 0);
    for (const a of assignments.items) {
      if (a.status !== 'Completed') {
        const tn = String(a.techName || 'Unassigned');
        counts.set(tn, (counts.get(tn) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([label, value]) => ({label, value, color: '#2563eb'}));
  }, [techs.items, assignments.items]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const reqObj = requests.items.find((r) => String(r.requestRef) === selectedReq || r.id === selectedReq);
    const reqLabel = reqObj ? `${String(reqObj.requestRef)} — ${String(reqObj.customerName)}` : selectedReq.trim();
    if (!reqLabel || !selectedTech.trim()) {
      showToast('Select or enter both a Service Request and a Technician.', 'error');
      return;
    }
    await assignments.saveItem({
      requestRef: reqObj ? String(reqObj.requestRef) : selectedReq.trim(),
      customerName: reqObj ? String(reqObj.customerName) : 'Direct Assignment',
      techName: selectedTech.trim(),
      assignDate,
      status: 'Assigned',
      notes,
    });
    if (reqObj && reqObj.status === 'Pending') {
      await requests.saveItem({...reqObj, status: 'Assigned'});
    }
    setNotes('');
    showToast('Technician assigned locally.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Assign logged service requests (#2202) to field technicians (#2203) while reviewing open technician workloads visually."
        tone="blue"
      />
      <form onSubmit={handleAssign} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Service Request *</span>
            {requests.items.length > 0 ? (
              <select
                value={selectedReq}
                onChange={(e) => setSelectedReq(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Choose request...</option>
                {requests.items.map((r) => (
                  <option key={r.id} value={String(r.requestRef)}>
                    {String(r.requestRef)} · {String(r.customerName)} ({String(r.priority)})
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={selectedReq}
                onChange={(e) => setSelectedReq(e.target.value)}
                placeholder="SR-2202-01"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            )}
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Technician *</span>
            {techs.items.length > 0 ? (
              <select
                value={selectedTech}
                onChange={(e) => setSelectedTech(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Choose technician...</option>
                {techs.items.map((t) => (
                  <option key={t.id} value={String(t.fullName)}>
                    {String(t.fullName)} ({String(t.availability)})
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={selectedTech}
                onChange={(e) => setSelectedTech(e.target.value)}
                placeholder="Rohan Deshmukh"
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            )}
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Dispatch Date</span>
            <input
              type="date"
              value={assignDate}
              onChange={(e) => setAssignDate(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Dispatch Notes</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bring gauge manifold"
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>
        </div>
        <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Assign Technician
        </button>
      </form>

      {workloadData.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h3 className="font-semibold mb-2">Active Technician Job Workload</h3>
          <MiniBarSvgChart data={workloadData} unit="jobs" />
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Request #</th>
              <th className="py-2 pr-3">Customer</th>
              <th className="py-2 pr-3">Technician</th>
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {assignments.items.map((a) => (
              <tr key={a.id}>
                <td className="py-2 pr-3 font-mono font-semibold">{String(a.requestRef)}</td>
                <td className="py-2 pr-3">{String(a.customerName)}</td>
                <td className="py-2 pr-3">{String(a.techName)}</td>
                <td className="py-2 pr-3">{String(a.assignDate)}</td>
                <td className="py-2 pr-3">{String(a.status)}</td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    onClick={() => void assignments.removeItem(a.id)}
                    className="text-rose-600 hover:underline inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FieldDispatchBoard() {
  const requests = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_request');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const stages = ['Pending', 'Assigned', 'Dispatched', 'In Progress', 'Completed'];

  const filtered = requests.items.filter(
    (r) =>
      (statusFilter === 'ALL' || String(r.status) === statusFilter) &&
      (priorityFilter === 'ALL' || String(r.priority) === priorityFilter)
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Live dispatch board synced with Service Requests (#2202). Filter by priority or stage and transition jobs directly across stages."
        tone="blue"
      />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {stages.map((st) => (
          <div key={st} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{requests.items.filter((i) => i.status === st).length}</div>
            <div className="text-[11px] text-slate-500">{st}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Dispatch Stages</option>
          {stages.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Priorities</option>
          {['Emergency', 'High', 'Normal', 'Low'].map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="text-slate-500 py-4 text-center">No dispatch jobs match the selected filters. Log jobs in Service Request Manager (#2202).</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Request #</th>
                <th className="py-2 pr-3">Customer / Site</th>
                <th className="py-2 pr-3">Priority</th>
                <th className="py-2 pr-3">Location</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-mono font-semibold">{String(r.requestRef)}</td>
                  <td className="py-2 pr-3">{String(r.customerName)}</td>
                  <td className="py-2 pr-3">{String(r.priority)}</td>
                  <td className="py-2 pr-3">{String(r.location)}</td>
                  <td className="py-2 pr-3">{String(r.requestDate)}</td>
                  <td className="py-2 pr-3">
                    <select
                      value={String(r.status || 'Pending')}
                      onChange={(e) => void requests.saveItem({...r, status: e.target.value})}
                      className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {stages.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function FieldAppointmentScheduler() {
  const {showToast} = useApp();
  const appts = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_fs_appt');
  const [customerName, setCustomerName] = useState('');
  const [jobRef, setJobRef] = useState('');
  const [techName, setTechName] = useState('');
  const [visitDate, setVisitDate] = useState(todayYmd());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !techName.trim() || !visitDate) {
      showToast('Customer, technician, and date are required.', 'error');
      return;
    }
    if (endTime <= startTime) {
      showToast('Window End time must be later than Start time.', 'error');
      return;
    }
    const overlap = appts.items.find(
      (a) =>
        String(a.techName).trim().toLowerCase() === techName.trim().toLowerCase() &&
        String(a.visitDate) === visitDate &&
        String(a.startTime) < endTime &&
        startTime < String(a.endTime)
    );
    if (overlap) {
      showToast(`${techName} already has an overlapping appointment (${String(overlap.startTime)}–${String(overlap.endTime)}) on ${visitDate}.`, 'error');
      return;
    }
    await appts.saveItem({
      customerName: customerName.trim(),
      jobRef: jobRef.trim() || 'APPT',
      techName: techName.trim(),
      visitDate,
      startTime,
      endTime,
      status: 'Confirmed',
    });
    setCustomerName('');
    setJobRef('');
    showToast('Field appointment scheduled.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Schedule customer site arrival windows while automatically preventing overlapping technician time slots." tone="blue" />
      <form onSubmit={handleBook} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer Name *" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={jobRef} onChange={(e) => setJobRef(e.target.value)} placeholder="Job / Request Ref" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={techName} onChange={(e) => setTechName(e.target.value)} placeholder="Technician Name *" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Book Appointment</button>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {appts.items.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
            <div>
              <span className="font-semibold">{String(a.customerName)}</span> · <span className="font-mono">{String(a.visitDate)} {String(a.startTime)}–{String(a.endTime)}</span> · Tech: {String(a.techName)}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await createSharedReminderB14({
                    title: `Site visit: ${String(a.customerName)}`,
                    date: String(a.visitDate),
                    time: String(a.startTime),
                    description: `Tech: ${String(a.techName)} | Ref: ${String(a.jobRef)}`,
                  });
                  showToast('Reminder saved to Notification Center.', 'success');
                }}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Bell className="w-3 h-3" /> Remind
              </button>
              <button type="button" onClick={() => void appts.removeItem(a.id)} className="text-rose-600 hover:underline">Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FieldRoutePlanner() {
  const [stops, setStops] = useState<RouteStopInput[]>([
    {id: 's1', label: 'Depot (Start)', address: 'Central Workshop', lat: 51.5074, lon: -0.1278},
    {id: 's2', label: 'Stop A - North Clinic', address: 'Camden High St', lat: 51.539, lon: -0.1426},
    {id: 's3', label: 'Stop B - East Cold Store', address: 'Stratford Ind Estate', lat: 51.5416, lon: -0.0033},
    {id: 's4', label: 'Stop C - South Retail', address: 'Brixton Rd', lat: 51.4613, lon: -0.1156},
  ]);
  const [avgSpeed, setAvgSpeed] = useState(32);
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('51.5200');
  const [lon, setLon] = useState('-0.0900');

  const route = useMemo(() => planFieldRoute(stops, avgSpeed), [stops, avgSpeed]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Local Coordinate Route Ordering: Uses entered latitude/longitude coordinates with Haversine straight-line distances and nearest-neighbour ordering. Not live street/traffic navigation; use the external map link when online for road turn-by-turn directions."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Stop Label" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street Address" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" step="0.0001" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Latitude" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" step="0.0001" value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Longitude" className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!label.trim()) return;
              setStops((prev) => [
                ...prev,
                {id: makeB14Id('stop'), label: label.trim(), address: address.trim(), lat: Number(lat) || 0, lon: Number(lon) || 0},
              ]);
              setLabel('');
              setAddress('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"
          >
            <MapPin className="w-3.5 h-3.5" /> Add Stop
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2">
            <span className="text-slate-500">Assumed Avg Speed (km/h):</span>
            <input type="number" min={5} value={avgSpeed} onChange={(e) => setAvgSpeed(Number(e.target.value) || 30)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          {route.osmDirectionsUrl && (
            <a
              href={route.osmDirectionsUrl}
              target="_blank"
              rel="noreferrer"
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open in OpenStreetMap (Online)
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{route.orderedStops.length}</div>
          <div className="text-[11px] text-slate-500">Route Stops</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{route.totalDistanceKm} km</div>
          <div className="text-[11px] text-slate-500">Straight-Line Haversine Total</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{route.totalEstimatedMinutes} min</div>
          <div className="text-[11px] text-slate-500">Est. Travel Time (@ {avgSpeed} km/h)</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Order</th>
              <th className="py-2 pr-3">Stop</th>
              <th className="py-2 pr-3">Coordinates</th>
              <th className="py-2 pr-3">Leg Dist</th>
              <th className="py-2 pr-3">Cumulative</th>
              <th className="py-2 pr-3">Est. Leg Time</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {route.orderedStops.map((s, idx) => (
              <tr key={s.id}>
                <td className="py-2 pr-3 font-mono font-semibold">#{idx + 1}</td>
                <td className="py-2 pr-3">{s.label} <span className="text-slate-400">({s.address})</span></td>
                <td className="py-2 pr-3 font-mono">{s.lat.toFixed(4)}, {s.lon.toFixed(4)}</td>
                <td className="py-2 pr-3 font-mono">{s.legDistanceKm} km</td>
                <td className="py-2 pr-3 font-mono">{s.cumulativeDistanceKm} km</td>
                <td className="py-2 pr-3 font-mono">{s.estimatedLegMinutes} min</td>
                <td className="py-2 text-right">
                  {stops.length > 1 && (
                    <button type="button" onClick={() => setStops((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600 hover:underline">
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TechnicianDailyWorkPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_daily_plan"
      title="Field Technician Daily Work Planner"
      filenamePrefix="fs-daily-work-plan"
      notice="Organise daily service visits, estimated travel time, visit hours, priorities, and completion states per technician."
      noticeTone="blue"
      fields={[
        {key: 'techName', label: 'Technician', required: true, placeholder: 'Rohan Deshmukh'},
        {key: 'workDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'jobRef', label: 'Job / Call Ref', required: true, placeholder: 'WO-8812'},
        {key: 'siteName', label: 'Customer Site', required: true, placeholder: 'Apex Cold Store'},
        {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '08:30'},
        {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '10:30'},
        {key: 'travelMinutes', label: 'Travel Time (min)', type: 'number', defaultValue: 25},
        {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'En Route', 'Completed', 'Deferred']},
      ]}
      validateBeforeSave={(draft) => {
        if (String(draft.endTime || '') <= String(draft.startTime || '')) {
          return 'End Time must be later than Start Time.';
        }
        if (Number(draft.travelMinutes || 0) < 0) {
          return 'Travel minutes cannot be negative.';
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Daily Stops', value: items.length},
        {label: 'Completed', value: items.filter((i) => i.status === 'Completed').length},
        {label: 'Total Travel (min)', value: items.reduce((s, i) => s + Number(i.travelMinutes || 0), 0)},
      ]}
    />
  );
}

function ServiceJobCardGenerator() {
  const {showToast} = useApp();
  const [jobRef, setJobRef] = useState('JC-2209-01');
  const [customer, setCustomer] = useState('Apex Cold Storage Ltd');
  const [address, setAddress] = useState('Unit 4, Harlow Industrial Park');
  const [equipment, setEquipment] = useState('Carrier 30XA Chiller · S/N CH-99402');
  const [technician, setTechnician] = useState('Rohan Deshmukh');
  const [serviceDate, setServiceDate] = useState(todayYmd());
  const [tasks, setTasks] = useState('Inspect compressor oil level\nVerify suction & discharge pressures\nClean condenser coils\nTest safety cutouts');
  const [partsNotes, setPartsNotes] = useState('1x Filter Drier DCL-163; 2kg Refrigerant recovery check');

  const exportHtml = () => {
    const html = `
      <h1>Field Service Job Card — ${escHtml(jobRef)}</h1>
      <p class="muted">Service Date: ${escHtml(serviceDate)} · Technician: ${escHtml(technician)}</p>
      <table>
        <tr><th>Customer</th><td>${escHtml(customer)}</td><th>Equipment</th><td>${escHtml(equipment)}</td></tr>
        <tr><th>Site Address</th><td colspan="3">${escHtml(address)}</td></tr>
      </table>
      <h2>Work Instructions</h2>
      <ul>${tasks.split('\n').filter(Boolean).map((t) => `<li>[ ] ${escHtml(t)}</li>`).join('')}</ul>
      <h2>Required Parts & Notes</h2>
      <p>${escHtml(partsNotes)}</p>
      <p style="margin-top:28px;">Technician Sign-off: ______________________ &nbsp;&nbsp; Customer Sign-off: ______________________</p>
    `;
    downloadBlob(buildHtmlDocumentBlob(`Job Card ${jobRef}`, html), `${jobRef}-job-card.html`);
    showToast('HTML job card exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(`Field Service Job Card: ${jobRef}`, `${customer} · ${serviceDate}`, [
      {heading: 'Assignment & Site', lines: [`Customer: ${customer}`, `Address: ${address}`, `Equipment: ${equipment}`, `Technician: ${technician}`]},
      {heading: 'Tasks & Instructions', lines: tasks.split('\n').filter(Boolean)},
      {heading: 'Parts & Notes', lines: [partsNotes]},
    ]);
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${jobRef}-job-card.pdf`);
    showToast('PDF job card exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={jobRef} onChange={(e) => setJobRef(e.target.value)} placeholder="Job Card #" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer Name" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Site Address" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <input value={technician} onChange={(e) => setTechnician(e.target.value)} placeholder="Technician" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Equipment & Serial #" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-3" />
        </div>
        <textarea rows={4} value={tasks} onChange={(e) => setTasks(e.target.value)} placeholder="One task per line" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={partsNotes} onChange={(e) => setPartsNotes(e.target.value)} placeholder="Parts & Tooling Notes" className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportPdf} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Export Job Card PDF
          </button>
          <button type="button" onClick={exportHtml} className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold inline-flex items-center gap-1.5">
            <Printer className="w-4 h-4" /> Export Printable HTML
          </button>
        </div>
      </div>
    </div>
  );
}

function ServiceWorkOrderManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_workorder"
      title="Field Service Work Order Manager"
      filenamePrefix="fs-work-orders"
      notice="Track active and completed field work orders, labour hours, materials used, assigned technicians, and outcomes."
      noticeTone="blue"
      fields={[
        {key: 'woNumber', label: 'Work Order #', required: true, placeholder: 'WO-8812'},
        {key: 'requestRef', label: 'Linked Request #', placeholder: 'SR-2202-01'},
        {key: 'technician', label: 'Technician', required: true, placeholder: 'Rohan Deshmukh'},
        {key: 'labourHours', label: 'Labour Hours', type: 'number', defaultValue: 2.5},
        {key: 'materialsUsed', label: 'Materials / Parts Used', placeholder: '1x Thermostat, 2m Copper Pipe'},
        {key: 'completionDate', label: 'Target / Completion Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Work Order Status', type: 'select', options: ['Open', 'In Progress', 'Awaiting Parts', 'Completed', 'Closed']},
        {key: 'notes', label: 'Completion Notes', type: 'textarea', hideInTable: true},
      ]}
      validateBeforeSave={(draft, existing) => {
        const wo = String(draft.woNumber || '').trim().toUpperCase();
        if (existing.some((x) => String(x.woNumber || '').trim().toUpperCase() === wo)) {
          return `Work Order # "${wo}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Work Orders', value: items.length},
        {label: 'Completed / Closed', value: items.filter((i) => i.status === 'Completed' || i.status === 'Closed').length},
        {label: 'Total Labour Hrs', value: items.reduce((s, i) => s + Number(i.labourHours || 0), 0).toFixed(1)},
      ]}
    />
  );
}

function EquipmentServiceHistoryRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_equip_history"
      title="Equipment Service History Register"
      filenamePrefix="fs-equipment-history"
      notice="Maintain a complete repair and maintenance timeline per equipment serial number and customer site."
      noticeTone="slate"
      fields={[
        {key: 'serialNumber', label: 'Serial Number', required: true, placeholder: 'SN-CH-99402'},
        {key: 'equipmentName', label: 'Equipment / Model', required: true, placeholder: 'Carrier 30XA Chiller'},
        {key: 'customerRef', label: 'Customer / Site', required: true, placeholder: 'Apex Cold Storage'},
        {key: 'installDate', label: 'Installation Date', type: 'date'},
        {key: 'serviceDate', label: 'Last Service Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'outcome', label: 'Service Outcome', type: 'select', options: ['Repaired & Verified', 'Routine Service Completed', 'Parts Replaced', 'Decommissioned']},
        {key: 'repairSummary', label: 'Previous Repairs / Findings', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Service History Logs', value: items.length}]}
    />
  );
}

function EquipmentWarrantyClaimTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_fs_warranty"
      title="Equipment Warranty Claim Tracker"
      filenamePrefix="fs-warranty-claims"
      notice="Track equipment warranty claims with automatic warranty-expiry verification calculated from purchase date and warranty months."
      noticeTone="blue"
      fields={[
        {key: 'claimRef', label: 'Claim Ref', required: true, placeholder: 'WAR-1042'},
        {key: 'serialNumber', label: 'Equipment Serial #', required: true, placeholder: 'SN-CH-99402'},
        {key: 'purchaseDate', label: 'Purchase Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'warrantyMonths', label: 'Warranty Months', type: 'number', required: true, defaultValue: 24},
        {key: 'faultDesc', label: 'Reported Fault', required: true, placeholder: 'Control PCB fault code E4'},
        {key: 'outcome', label: 'Claim Outcome', type: 'select', options: ['Submitted', 'Under Review', 'Approved', 'Replaced', 'Rejected']},
      ]}
      extraBadges={(item) => {
        const st = calcWarrantyStatus(String(item.purchaseDate || ''), Number(item.warrantyMonths || 0), todayYmd());
        return (
          <span
            className={`px-2 py-0.5 rounded font-semibold ${
              st.inWarranty
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
            }`}
          >
            {st.inWarranty ? `In Warranty (Exp ${st.expiryYmd})` : `Expired (${st.expiryYmd})`}
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Claims Logged', value: items.length},
        {
          label: 'Active In-Warranty',
          value: items.filter((i) => calcWarrantyStatus(String(i.purchaseDate || ''), Number(i.warrantyMonths || 0), todayYmd()).inWarranty).length,
        },
      ]}
    />
  );
}
