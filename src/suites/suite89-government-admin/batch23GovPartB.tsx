import React, {useMemo, useState} from 'react';
import {Bell, Landmark} from 'lucide-react';
import {createSharedReminderB14, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseBudgetUtilisation,
  analyseInfoRequestDeadline,
  calcRecordRetention,
  type BudgetLineInput,
} from './batch23GovEngines';

const GOV_DISCLAIMER =
  'Administrative record-keeping tool only. Does NOT impersonate official portals, issue official government certificates, or verify statutory compliance automatically.';

export function renderBatch23GovPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b23-2238') return <PublicNoticeCircularManager />;
  if (k === 'b23-2239') return <GovSchemeCatalogueManager />;
  if (k === 'b23-2240') return <GovSchemeBeneficiaryRegister />;
  if (k === 'b23-2241') return <PublicFundAllocationRegister />;
  if (k === 'b23-2242') return <GovBudgetUtilisationAnalyser />;
  if (k === 'b23-2243') return <PublicProcurementTenderRegister />;
  if (k === 'b23-2244') return <GovContractManagementRegister />;
  if (k === 'b23-2245') return <PublicAssetRegister />;
  if (k === 'b23-2246') return <GovInspectionVisitPlanner />;
  if (k === 'b23-2247') return <PublicInfrastructureComplaintRegister />;
  if (k === 'b23-2248') return <GovRecordRetentionPlanner />;
  if (k === 'b23-2249') return <PublicInformationRequestTracker />;
  if (k === 'b23-2250') return <GovAdminDashboard onOpenTool={onOpenTool} />;
  return null;
}

function PublicNoticeCircularManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_notice"
      title="Public Notice & Circular Manager"
      filenamePrefix="gov-public-notices"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'circularNo', label: 'Notice / Circular #', required: true, placeholder: 'CIR-2026-029'},
        {key: 'issueDate', label: 'Issue Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'department', label: 'Issuing Dept', required: true, placeholder: 'Municipal Health Dept'},
        {key: 'title', label: 'Subject / Heading', required: true, placeholder: 'Water Tank Cleaning Schedule'},
        {key: 'audience', label: 'Target Audience', placeholder: 'Ward Residents & Staff'},
        {key: 'bodyText', label: 'Notice Content', type: 'textarea', required: true, hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Drafted Notices & Circulars', value: items.length}]}
    />
  );
}

function GovSchemeCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_scheme"
      title="Government Scheme Catalogue Manager"
      filenamePrefix="gov-scheme-catalogue"
      notice="User-maintained reference catalogue ONLY. Enter current official scheme eligibility notes, source URLs, and verification dates from authorised publications; do NOT rely on unverified or fabricated scheme details."
      noticeTone="amber"
      fields={[
        {key: 'schemeCode', label: 'Scheme Ref', required: true, placeholder: 'SCH-EDU-2026'},
        {key: 'schemeName', label: 'Scheme Title', required: true, placeholder: 'Post-Matric Scholarship Support'},
        {key: 'department', label: 'Administering Dept', required: true, placeholder: 'Social Welfare Office'},
        {key: 'sourceUrl', label: 'Official Source URL', placeholder: 'https://example.gov/scheme'},
        {key: 'verifiedDate', label: 'Last Verified Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'eligibilityRef', label: 'User-Entered Eligibility Notes', type: 'textarea', hideInTable: true},
      ]}
      summaryMetrics={(items) => [{label: 'Catalogued Schemes', value: items.length}]}
    />
  );
}

function GovSchemeBeneficiaryRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b23_gov_ben_pin"
      label="Government Scheme Beneficiary Register"
      notice="Protected locally with an optional privacy PIN to safeguard beneficiary names and masked ID references."
    >
      <GenericCrudRegister
        store="business"
        kind="b23_gov_beneficiary"
        title="Government Scheme Beneficiary Register"
        filenamePrefix="gov-beneficiaries"
        notice={GOV_DISCLAIMER}
        noticeTone="amber"
        fields={[
          {key: 'benRef', label: 'Beneficiary Reg #', required: true, placeholder: 'BEN-2026-091'},
          {key: 'fullName', label: 'Beneficiary Name', required: true, placeholder: 'K. Devi'},
          {key: 'idRef', label: 'Masked National / Card ID', required: true, placeholder: 'XXXX-XXXX-4419', maskDisplay: true},
          {key: 'schemeName', label: 'Enrolled Scheme', required: true, placeholder: 'Rural Housing Grant'},
          {key: 'verificationStatus', label: 'Verification Status', type: 'select', options: ['Submitted', 'Field Verified', 'Approved', 'Disbursed', 'On Hold']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const ref = String(draft.benRef || '').trim().toUpperCase();
          if (existing.some((x) => String(x.benRef || '').trim().toUpperCase() === ref)) {
            return `Beneficiary Reg # "${ref}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Beneficiaries', value: items.length},
          {label: 'Verified / Approved', value: items.filter((i) => i.verificationStatus === 'Field Verified' || i.verificationStatus === 'Approved' || i.verificationStatus === 'Disbursed').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function PublicFundAllocationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_fund_alloc"
      title="Public Fund Allocation Register"
      filenamePrefix="gov-fund-allocations"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'budgetHead', label: 'Budget Head / Code', required: true, placeholder: 'BH-402-ROADS'},
        {key: 'projectName', label: 'Project / Programme', required: true, placeholder: 'Ward 8 Culvert Rehabilitation'},
        {key: 'department', label: 'Executing Dept', required: true, placeholder: 'Public Works'},
        {key: 'fiscalYear', label: 'Fiscal Year', required: true, placeholder: 'FY 2026-27'},
        {key: 'allocatedAmount', label: 'Allocated Amount', type: 'number', required: true, defaultValue: 250000},
        {key: 'releaseStatus', label: 'Release Status', type: 'select', options: ['Sanctioned', 'Tranche 1 Released', 'Fully Released', 'Reallocated']},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.allocatedAmount || 0) < 0) return 'Allocated amount cannot be negative.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Budget Heads', value: items.length},
        {label: 'Total Allocated', value: items.reduce((s, i) => s + Number(i.allocatedAmount || 0), 0).toLocaleString()},
      ]}
    />
  );
}

function GovBudgetUtilisationAnalyser() {
  const [lines, setLines] = useState<BudgetLineInput[]>([
    {id: 'b1', department: 'Water Supply & Drainage', allocated: 500000, expended: 385000},
    {id: 'b2', department: 'Primary Education Infra', allocated: 320000, expended: 290000},
    {id: 'b3', department: 'Public Health Clinics', allocated: 280000, expended: 295000},
  ]);
  const [dept, setDept] = useState('');
  const [alloc, setAlloc] = useState('100000');
  const [exp, setExp] = useState('45000');

  const analysis = useMemo(() => analyseBudgetUtilisation(lines), [lines]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={dept} onChange={(e) => setDept(e.target.value)} placeholder="Department / Programme" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0} value={alloc} onChange={(e) => setAlloc(e.target.value)} placeholder="Allocated" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0} value={exp} onChange={(e) => setExp(e.target.value)} placeholder="Expended" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!dept.trim()) return;
              setLines((p) => [...p, {id: makeB14Id('bdg'), department: dept.trim(), allocated: Number(alloc) || 0, expended: Number(exp) || 0}]);
              setDept('');
            }}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Add Budget Line
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.totalAllocated.toLocaleString()}</div><div className="text-[11px] text-slate-500">Total Allocated</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.totalExpended.toLocaleString()}</div><div className="text-[11px] text-slate-500">Total Expended</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.totalRemaining.toLocaleString()}</div><div className="text-[11px] text-slate-500">Remaining Balance</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold font-mono">{analysis.overallUtilisationPct}%</div><div className="text-[11px] text-slate-500">Overall Utilisation</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={analysis.items.map((i) => ({
            label: i.department,
            value: i.utilisationPct,
            color: i.overBudget ? '#dc2626' : '#2563eb',
          }))}
          unit="%"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Department</th>
              <th className="py-2 pr-3">Allocated</th>
              <th className="py-2 pr-3">Expended</th>
              <th className="py-2 pr-3">Remaining</th>
              <th className="py-2 pr-3">Utilisation</th>
              <th className="py-2 text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {analysis.items.map((i) => (
              <tr key={i.id}>
                <td className="py-2 pr-3 font-medium">{i.department}</td>
                <td className="py-2 pr-3 font-mono">{i.allocated.toLocaleString()}</td>
                <td className="py-2 pr-3 font-mono">{i.expended.toLocaleString()}</td>
                <td className={`py-2 pr-3 font-mono ${i.overBudget ? 'text-rose-600 font-semibold' : ''}`}>{i.remaining.toLocaleString()}</td>
                <td className="py-2 pr-3 font-mono">{i.utilisationPct}% {i.overBudget ? '(Over Budget)' : ''}</td>
                <td className="py-2 text-right">
                  <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== i.id))} className="text-rose-600 hover:underline">Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PublicProcurementTenderRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_tender"
      title="Public Procurement Tender Register"
      filenamePrefix="gov-tenders"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'tenderRef', label: 'Tender Ref #', required: true, placeholder: 'TND-2026-077'},
        {key: 'title', label: 'Procurement Title', required: true, placeholder: 'LED Streetlight Supply & Fit'},
        {key: 'department', label: 'Procuring Dept', required: true, placeholder: 'Electrical Wing'},
        {key: 'estimatedValue', label: 'Est. Value', type: 'number', defaultValue: 85000},
        {key: 'closingDate', label: 'Submission Deadline', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'awardedVendor', label: 'Awarded Vendor', placeholder: 'Pending Evaluation'},
        {key: 'stage', label: 'Tender Stage', type: 'select', options: ['Published', 'Pre-Bid Open', 'Technical Eval', 'Financial Eval', 'Awarded', 'Cancelled']},
      ]}
      summaryMetrics={(items) => [{label: 'Tenders Tracked', value: items.length}]}
    />
  );
}

function GovContractManagementRegister() {
  const {showToast} = useApp();
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_contract"
      title="Government Contract Management Register"
      filenamePrefix="gov-contracts"
      notice={GOV_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'contractNo', label: 'Contract #', required: true, placeholder: 'CNT-2026-012'},
        {key: 'vendorName', label: 'Contractor / Vendor', required: true, placeholder: 'Metro Civic Infra Ltd'},
        {key: 'department', label: 'Department', required: true, placeholder: 'Sanitation'},
        {key: 'contractValue', label: 'Contract Value', type: 'number', defaultValue: 120000},
        {key: 'endDate', label: 'End / Renewal Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Expiring Soon', 'Renewed', 'Closed']},
      ]}
      extraBadges={(item) => (
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({
              title: `Contract Renewal: ${String(item.contractNo)}`,
              date: String(item.endDate || todayYmd()),
              description: `Vendor: ${String(item.vendorName)} (${String(item.department)})`,
            });
            showToast('Contract renewal reminder created.', 'success');
          }}
          className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300 font-semibold inline-flex items-center gap-1"
        >
          <Bell className="w-3 h-3" /> Remind
        </button>
      )}
      summaryMetrics={(items) => [{label: 'Managed Contracts', value: items.length}]}
    />
  );
}

function PublicAssetRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_asset"
      title="Public Asset Register"
      filenamePrefix="gov-public-assets"
      notice={GOV_DISCLAIMER}
      noticeTone="slate"
      fields={[
        {key: 'assetTag', label: 'Asset Tag #', required: true, placeholder: 'GOV-AST-509'},
        {key: 'assetName', label: 'Asset Description', required: true, placeholder: 'Municipal Water Tanker #4'},
        {key: 'department', label: 'Custodian Dept', required: true, placeholder: 'Water Works'},
        {key: 'location', label: 'Location / Depot', placeholder: 'Zone 2 Yard'},
        {key: 'condition', label: 'Condition', type: 'select', options: ['Serviceable', 'Needs Repair', 'Under Maintenance', 'Condemned']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const tag = String(draft.assetTag || '').trim().toUpperCase();
        if (existing.some((x) => String(x.assetTag || '').trim().toUpperCase() === tag)) {
          return `Asset Tag "${tag}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [{label: 'Public Assets', value: items.length}]}
    />
  );
}

function GovInspectionVisitPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_inspection"
      title="Government Inspection Visit Planner"
      filenamePrefix="gov-inspections"
      notice="Schedule site inspections across wards/facilities while preventing overlapping bookings for the same inspector."
      noticeTone="blue"
      fields={[
        {key: 'visitRef', label: 'Visit Ref', required: true, placeholder: 'INSP-2026-18'},
        {key: 'inspectorName', label: 'Inspecting Officer', required: true, placeholder: 'Inspector D. Bose'},
        {key: 'siteName', label: 'Site / Facility', required: true, placeholder: 'Primary School Ward 6'},
        {key: 'visitDate', label: 'Inspection Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', required: true, defaultValue: '10:00'},
        {key: 'endTime', label: 'End Time', type: 'time', required: true, defaultValue: '12:00'},
        {key: 'status', label: 'Visit Status', type: 'select', options: ['Scheduled', 'Completed', 'Follow-Up Required', 'Rescheduled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const s = String(draft.startTime || '');
        const e = String(draft.endTime || '');
        if (e <= s) return 'End Time must be later than Start Time.';
        const conflict = existing.find(
          (x) =>
            String(x.inspectorName).trim().toLowerCase() === String(draft.inspectorName).trim().toLowerCase() &&
            String(x.visitDate) === String(draft.visitDate) &&
            String(x.startTime) < e &&
            s < String(x.endTime)
        );
        if (conflict) return `${String(draft.inspectorName)} already has an inspection scheduled during this window.`;
        return null;
      }}
      summaryMetrics={(items) => [{label: 'Scheduled Inspections', value: items.length}]}
    />
  );
}

function PublicInfrastructureComplaintRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_infra_complaint"
      title="Public Infrastructure Complaint Register"
      filenamePrefix="gov-infra-complaints"
      notice={GOV_DISCLAIMER}
      noticeTone="slate"
      fields={[
        {key: 'issueRef', label: 'Issue Ref #', required: true, placeholder: 'INF-2026-224'},
        {key: 'assetType', label: 'Infrastructure Type', type: 'select', options: ['Road / Pothole', 'Drainage / Culvert', 'Streetlight', 'Water Pipeline', 'Public Building', 'Park / Bridge']},
        {key: 'location', label: 'Ward / Street Location', required: true, placeholder: 'Market Cross Rd, Ward 3'},
        {key: 'severity', label: 'Severity', type: 'select', options: ['Critical Hazard', 'High', 'Moderate', 'Minor']},
        {key: 'status', label: 'Remediation Status', type: 'select', options: ['Reported', 'Inspected', 'Repair Dispatched', 'Fixed']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Infra Issues', value: items.length},
        {label: 'Open Repairs', value: items.filter((i) => i.status !== 'Fixed').length},
      ]}
    />
  );
}

function GovRecordRetentionPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_retention"
      title="Government Record Retention Planner"
      filenamePrefix="gov-record-retention"
      notice="Track record creation dates and configured retention periods (years) to determine review and disposal eligibility dates locally."
      noticeTone="blue"
      fields={[
        {key: 'recordSeries', label: 'Record Series / File #', required: true, placeholder: 'REC-FIN-2019-04'},
        {key: 'department', label: 'Department', required: true, placeholder: 'Treasury & Accounts'},
        {key: 'recordDate', label: 'Record Closure Date', type: 'date', required: true, defaultValue: '2020-01-15'},
        {key: 'retentionYears', label: 'Retention Period (Years)', type: 'number', required: true, defaultValue: 7},
        {key: 'disposition', label: 'Disposition Rule', type: 'select', options: ['Archive Permanently', 'Review for Disposal', 'Destroy After Audit']},
      ]}
      extraBadges={(item) => {
        const res = calcRecordRetention(String(item.recordDate || ''), Number(item.retentionYears || 0), todayYmd());
        return (
          <span className={`px-2 py-0.5 rounded font-semibold ${res.eligibleForReview ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
            {res.eligibleForReview ? `Review Eligible (${res.eligibleDateYmd})` : `Retain until ${res.eligibleDateYmd}`}
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Record Series', value: items.length},
        {
          label: 'Eligible for Review',
          value: items.filter((i) => calcRecordRetention(String(i.recordDate || ''), Number(i.retentionYears || 0), todayYmd()).eligibleForReview).length,
        },
      ]}
    />
  );
}

function PublicInformationRequestTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b23_gov_foia"
      title="Public Information Request Tracker"
      filenamePrefix="gov-info-requests"
      notice="Tracks receipt dates, working-day response targets, and disclosure notes locally. Does NOT automatically certify statutory legal or FOIA/RTI compliance—verify legal exemptions with qualified officers."
      noticeTone="amber"
      fields={[
        {key: 'reqRef', label: 'Request Ref #', required: true, placeholder: 'FOI-2026-109'},
        {key: 'subject', label: 'Information Requested', required: true, placeholder: 'Ward 5 Road Resurfacing Tender Copy'},
        {key: 'receivedDate', label: 'Date Received', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'targetWorkingDays', label: 'Target Working Days', type: 'number', required: true, defaultValue: 20},
        {key: 'assignedOfficer', label: 'PIO / Information Officer', required: true, placeholder: 'S. Chatterjee'},
        {key: 'status', label: 'Disclosure Status', type: 'select', options: ['Logged', 'Compiling Records', 'Partially Disclosed', 'Responded', 'Closed']},
      ]}
      extraBadges={(item) => {
        const res = analyseInfoRequestDeadline(
          String(item.receivedDate || todayYmd()),
          Number(item.targetWorkingDays || 20),
          todayYmd()
        );
        return (
          <span className={`px-2 py-0.5 rounded font-semibold ${res.overdue && item.status !== 'Responded' && item.status !== 'Closed' ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800'}`}>
            Due {res.dueDateYmd}
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Info Requests', value: items.length},
        {label: 'Open Requests', value: items.filter((i) => i.status !== 'Responded' && i.status !== 'Closed').length},
      ]}
    />
  );
}

const SUITE_89_SHORTCUTS: Array<[string, string]> = [
  ['b23-2226-government-department-directory-manager', '2226 · Department Directory'],
  ['b23-2227-public-office-employee-directory', '2227 · Employee Directory'],
  ['b23-2228-government-file-movement-register', '2228 · File Movement Register'],
  ['b23-2229-government-correspondence-inward-register', '2229 · Correspondence Inward'],
  ['b23-2230-government-correspondence-outward-register', '2230 · Correspondence Outward'],
  ['b23-2231-public-grievance-intake-manager', '2231 · Grievance Intake Manager'],
  ['b23-2232-public-grievance-resolution-tracker', '2232 · Grievance Resolution Tracker'],
  ['b23-2233-government-application-workflow-manager', '2233 · Application Workflow Manager'],
  ['b23-2234-public-service-application-checklist-builder', '2234 · Service Checklist Builder'],
  ['b23-2235-government-service-deadline-tracker', '2235 · Service Deadline Tracker'],
  ['b23-2236-government-meeting-and-proceedings-register', '2236 · Meeting Proceedings'],
  ['b23-2237-government-resolution-and-decision-register', '2237 · Resolution Register'],
  ['b23-2238-public-notice-and-circular-manager', '2238 · Notice & Circular Manager'],
  ['b23-2239-government-scheme-catalogue-manager', '2239 · Scheme Catalogue Manager'],
  ['b23-2240-government-scheme-beneficiary-register', '2240 · Beneficiary Register'],
  ['b23-2241-public-fund-allocation-register', '2241 · Fund Allocation Register'],
  ['b23-2242-government-budget-utilisation-analyser', '2242 · Budget Utilisation Analyser'],
  ['b23-2243-public-procurement-tender-register', '2243 · Procurement Tender Register'],
  ['b23-2244-government-contract-management-register', '2244 · Contract Management Register'],
  ['b23-2245-public-asset-register', '2245 · Public Asset Register'],
  ['b23-2246-government-inspection-visit-planner', '2246 · Inspection Visit Planner'],
  ['b23-2247-public-infrastructure-complaint-register', '2247 · Infra Complaint Register'],
  ['b23-2248-government-record-retention-planner', '2248 · Record Retention Planner'],
  ['b23-2249-public-information-request-tracker', '2249 · Public Info Request Tracker'],
];

function GovAdminDashboard({onOpenTool}: {onOpenTool?: (toolId: string) => void}) {
  const files = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_gov_file_move');
  const grievances = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_gov_grievance');
  const tenders = useLocalKindStore<{id: string; kind: string}>('business', 'b23_gov_tender');
  const infoReqs = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b23_gov_foia');

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={GOV_DISCLAIMER} tone="amber" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{files.items.length}</div><div className="text-[11px] text-slate-500">Active Dak Files</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{grievances.items.filter((i) => i.status !== 'Closed').length}</div><div className="text-[11px] text-slate-500">Open Grievances</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{tenders.items.length}</div><div className="text-[11px] text-slate-500">Tracked Tenders</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-2xl font-bold font-mono">{infoReqs.items.length}</div><div className="text-[11px] text-slate-500">Info Requests</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h3 className="font-semibold mb-3 inline-flex items-center gap-1.5">
          <Landmark className="w-4 h-4 text-blue-600" /> Government & Public Administration Shortcuts (#2226–#2249)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SUITE_89_SHORTCUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTool?.(id)}
              className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 font-medium transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
