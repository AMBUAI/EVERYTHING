import React, {useMemo, useState} from 'react';
import {Download, Plus, Trash2} from 'lucide-react';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcAgencyCommission,
  calcPaymentBalance,
  calcTourPackageCost,
  calcTravelQuotation,
  type QuoteLineItem,
} from './batch21TravelEngines';

const TRAVEL_NOTICE =
  'Offline agency operations record & estimation aid only. Does NOT process live GDS bookings, card payments, or guarantee visa approval.';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED', 'AUD', 'CAD', 'SGD', 'JPY'];

export function renderBatch21TravelPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b21-2001') return <TravelCustomerRegister />;
  if (k === 'b21-2002') return <TravelEnquiryWorkspace />;
  if (k === 'b21-2003') return <TravelPackageCatalogue />;
  if (k === 'b21-2004') return <TourItineraryBuilder />;
  if (k === 'b21-2005') return <TourGroupRegistration />;
  if (k === 'b21-2006') return <TravellerInfoManager />;
  if (k === 'b21-2007') return <TravelBookingRegister />;
  if (k === 'b21-2008') return <TravelConfirmationGenerator />;
  if (k === 'b21-2009') return <TravelQuotationBuilder />;
  if (k === 'b21-2010') return <TourPackageCostCalculator />;
  if (k === 'b21-2011') return <TravelCommissionCalculator />;
  if (k === 'b21-2012') return <TravelPaymentTracker />;
  if (k === 'b21-2013') return <TravelCancellationManager />;
  return null;
}

function TravelCustomerRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b21_travel_customer_pin"
      label="Travel Agency Customer Register"
      notice="Protected locally with an optional privacy PIN to safeguard customer contact records and preferences."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_travel_customer"
        title="Travel Agency Customer Register"
        filenamePrefix="travel-customers"
        notice="Stores local CRM customer profiles, preferences, and linked traveller references in browser IndexedDB."
        noticeTone="blue"
        fields={[
          {key: 'customerCode', label: 'Customer Code', required: true, placeholder: 'CUST-1001'},
          {key: 'fullName', label: 'Customer / Account Name', required: true, placeholder: 'Aarav & Meera Shah'},
          {key: 'phone', label: 'Phone Ref', required: true, placeholder: '+91-98xxx-1122', maskDisplay: true},
          {key: 'email', label: 'Email Ref', placeholder: 'client@example.com', maskDisplay: true},
          {key: 'segment', label: 'Segment', type: 'select', options: ['Leisure', 'Corporate', 'Honeymoon', 'Group / MICE', 'VIP']},
          {key: 'preferences', label: 'Travel Preferences', placeholder: 'Window seats, veg meals, 4-star boutique'},
          {key: 'linkedTravellers', label: 'Linked Traveller Refs', placeholder: 'TRV-01, TRV-02'},
        ]}
        validateBeforeSave={(draft, existing) => {
          const code = String(draft.customerCode || '').trim().toUpperCase();
          if (existing.some((x) => String(x.customerCode || '').trim().toUpperCase() === code)) {
            return `Customer code "${code}" already exists.`;
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Total Customers', value: items.length},
          {label: 'Corporate / MICE', value: items.filter((i) => ['Corporate', 'Group / MICE'].includes(String(i.segment))).length},
          {label: 'VIP Accounts', value: items.filter((i) => i.segment === 'VIP').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function TravelEnquiryWorkspace() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_enquiry"
      title="Travel Enquiry Management Workspace"
      filenamePrefix="travel-enquiries"
      notice="Track customer enquiries from initial destination request to quotation and conversion."
      noticeTone="slate"
      fields={[
        {key: 'enquiryNo', label: 'Enquiry Ref', required: true, placeholder: 'ENQ-2026-081'},
        {key: 'customerName', label: 'Customer Name', required: true, placeholder: 'Rohan Mehta'},
        {key: 'destination', label: 'Destination', required: true, placeholder: 'Kyoto & Tokyo'},
        {key: 'travelDate', label: 'Target Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'pax', label: 'Travellers (Pax)', type: 'number', defaultValue: 2},
        {key: 'currency', label: 'Budget Currency', type: 'select', options: CURRENCIES},
        {key: 'budget', label: 'Estimated Budget', type: 'number', defaultValue: 3500},
        {key: 'services', label: 'Requested Services', placeholder: 'Flights, Hotels, Rail Pass, City Guide'},
        {key: 'status', label: 'Enquiry Status', type: 'select', options: ['New', 'Quoted', 'Follow-Up', 'Converted', 'Lost']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Open Enquiries', value: items.filter((i) => !['Converted', 'Lost'].includes(String(i.status))).length},
        {label: 'Converted', value: items.filter((i) => i.status === 'Converted').length},
        {label: 'Quoted', value: items.filter((i) => i.status === 'Quoted').length},
        {label: 'Total Pax Pipeline', value: items.reduce((s, i) => s + Number(i.pax || 0), 0)},
      ]}
    />
  );
}

function TravelPackageCatalogue() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_package"
      title="Travel Package Catalogue Manager"
      filenamePrefix="travel-packages"
      fields={[
        {key: 'packageCode', label: 'Package Code', required: true, placeholder: 'PKG-ALP-07'},
        {key: 'packageName', label: 'Package Title', required: true, placeholder: 'Swiss Alps Scenic Explorer'},
        {key: 'destination', label: 'Destination', required: true, placeholder: 'Zurich, Lucerne & Interlaken'},
        {key: 'durationDays', label: 'Duration (Days)', type: 'number', defaultValue: 7},
        {key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES},
        {key: 'basePrice', label: 'Base Price / Pax', type: 'number', defaultValue: 1850},
        {key: 'availability', label: 'Availability', type: 'select', options: ['Available', 'Seasonal', 'Waitlist', 'Discontinued']},
        {key: 'inclusions', label: 'Inclusions', type: 'textarea', placeholder: '4-star stay, daily breakfast, rail transfers, guided excursions'},
        {key: 'exclusions', label: 'Exclusions', type: 'textarea', placeholder: 'International airfare, travel insurance, personal expenses'},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.durationDays || 0) <= 0) return 'Duration must be at least 1 day.';
        if (Number(draft.basePrice || 0) < 0) return 'Base price cannot be negative.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Catalogued Packages', value: items.length},
        {label: 'Active Available', value: items.filter((i) => i.availability === 'Available').length},
        {label: 'Avg Days', value: items.length ? (items.reduce((s, i) => s + Number(i.durationDays || 0), 0) / items.length).toFixed(1) : '0'},
      ]}
    />
  );
}

interface DayPlan {
  day: number;
  title: string;
  timing: string;
  transport: string;
  accommodation: string;
  estCost: number;
  notes: string;
}

interface StoredItinerary {
  id: string;
  kind: 'b21_tour_itinerary';
  title: string;
  destination: string;
  currency: string;
  days: DayPlan[];
  totalCost: number;
  updatedAt: string;
}

function TourItineraryBuilder() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<StoredItinerary>('business', 'b21_tour_itinerary');
  const [title, setTitle] = useState('Classic Kerala Backwaters & Hills');
  const [destination, setDestination] = useState('Kochi · Munnar · Alleppey');
  const [currency, setCurrency] = useState('USD');
  const [days, setDays] = useState<DayPlan[]>([
    {day: 1, title: 'Arrival in Kochi & Fort Walk', timing: '10:00–18:00', transport: 'Private Sedan', accommodation: 'Fort Heritage Hotel', estCost: 180, notes: 'Airport pickup & sunset Chinese nets walk.'},
    {day: 2, title: 'Drive to Munnar Tea Estates', timing: '08:30–17:00', transport: 'Innova Coach', accommodation: 'Munnar Ridge Resort', estCost: 210, notes: 'Cheeyappara falls stop & tea museum.'},
  ]);

  const totalCost = useMemo(() => days.reduce((s, d) => s + Number(d.estCost || 0), 0), [days]);

  const addDay = () => {
    setDays((prev) => [
      ...prev,
      {day: prev.length + 1, title: '', timing: '09:00–17:00', transport: '', accommodation: '', estCost: 0, notes: ''},
    ]);
  };

  const updateDay = (idx: number, patch: Partial<DayPlan>) => {
    setDays((prev) => prev.map((d, i) => (i === idx ? {...d, ...patch} : d)));
  };

  const handleSave = async () => {
    if (!title.trim()) {
      showToast('Itinerary title is required.', 'error');
      return;
    }
    await saveItem({title, destination, currency, days, totalCost, updatedAt: todayYmd()});
    showToast('Itinerary saved locally.', 'success');
  };

  const exportHtml = () => {
    const rows = days
      .map(
        (d) => `<tr><td>Day ${d.day}</td><td><b>${escHtml(d.title)}</b><div class="muted">${escHtml(d.notes)}</div></td><td>${escHtml(d.timing)}</td><td>${escHtml(d.transport)}</td><td>${escHtml(d.accommodation)}</td><td>${escHtml(currency)} ${d.estCost.toFixed(2)}</td></tr>`
      )
      .join('');
    const html = `<h1>${escHtml(title)}</h1><p class="muted">Destination: ${escHtml(destination)} · Estimated Total: ${escHtml(currency)} ${totalCost.toFixed(2)}</p><table><thead><tr><th>Day</th><th>Plan</th><th>Timing</th><th>Transport</th><th>Stay</th><th>Est. Cost</th></tr></thead><tbody>${rows}</tbody></table>`;
    downloadBlob(buildHtmlDocumentBlob(title, html), `itinerary-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`);
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      title,
      `${destination} · ${days.length} Days · Total Est. ${currency} ${totalCost.toFixed(2)}`,
      days.map((d) => ({
        heading: `Day ${d.day}: ${d.title || 'Activity'} (${d.timing})`,
        lines: [`Transport: ${d.transport || '—'}`, `Stay: ${d.accommodation || '—'}`, `Est. Cost: ${currency} ${d.estCost.toFixed(2)}`, `Notes: ${d.notes || '—'}`],
      }))
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `itinerary-${todayYmd()}.pdf`);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-500">Itinerary Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-500">Destinations</span>
            <input value={destination} onChange={(e) => setDestination(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-500">Currency</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>

        <div className="space-y-2.5">
          {days.map((d, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-100">Day {d.day}</span>
                {days.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDays((p) => p.filter((_, i) => i !== idx).map((x, k) => ({...x, day: k + 1})))}
                    className="text-rose-600 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <input placeholder="Day headline" value={d.title} onChange={(e) => updateDay(idx, {title: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input placeholder="Timing" value={d.timing} onChange={(e) => updateDay(idx, {timing: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input placeholder="Transport" value={d.transport} onChange={(e) => updateDay(idx, {transport: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input placeholder="Accommodation" value={d.accommodation} onChange={(e) => updateDay(idx, {accommodation: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
                <input type="number" step="any" placeholder="Est. cost" value={d.estCost} onChange={(e) => updateDay(idx, {estCost: Number(e.target.value || 0)})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
              </div>
              <input placeholder="Day highlights & operational notes..." value={d.notes} onChange={(e) => updateDay(idx, {notes: e.target.value})} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="font-mono font-bold text-sm">
            {days.length} Days · Estimated Total: {currency} {totalCost.toFixed(2)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addDay} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Day
            </button>
            <button type="button" onClick={() => void handleSave()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Locally</button>
            <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> HTML</button>
            <button type="button" onClick={() => void exportPdf()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Saved Itineraries ({items.length})</div>
          {items.map((it) => (
            <div key={it.id} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <div>
                <div className="font-semibold">{it.title}</div>
                <div className="text-slate-500">{it.destination} · {it.days.length} days · {it.currency} {Number(it.totalCost).toFixed(2)}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {setTitle(it.title); setDestination(it.destination); setCurrency(it.currency); setDays(it.days);}} className="text-blue-600 hover:underline">Load</button>
                <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TourGroupRegistration() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_tour_group"
      title="Tour Group Registration Manager"
      filenamePrefix="tour-groups"
      fields={[
        {key: 'groupId', label: 'Group ID', required: true, placeholder: 'GRP-2026-14'},
        {key: 'groupName', label: 'Group Title', required: true, placeholder: 'Autumn Heritage Departure'},
        {key: 'leaderName', label: 'Group Leader', required: true, placeholder: 'Dr. Kavita Rao'},
        {key: 'participantCount', label: 'Participants', type: 'number', defaultValue: 18},
        {key: 'bookingRefs', label: 'Linked Booking Refs', placeholder: 'BK-201, BK-202, BK-203'},
        {key: 'startDate', label: 'Departure Date', type: 'date', defaultValue: todayYmd()},
        {key: 'endDate', label: 'Return Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Group Status', type: 'select', options: ['Forming', 'Confirmed', 'Departed', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft) => {
        if (String(draft.endDate || '') < String(draft.startDate || '')) return 'Return date cannot precede departure date.';
        if (Number(draft.participantCount || 0) <= 0) return 'Participant count must be at least 1.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Registered Groups', value: items.length},
        {label: 'Total Travellers', value: items.reduce((s, i) => s + Number(i.participantCount || 0), 0)},
        {label: 'Confirmed / Active', value: items.filter((i) => ['Confirmed', 'Departed'].includes(String(i.status))).length},
      ]}
    />
  );
}

function TravellerInfoManager() {
  return (
    <B15PrivacyPinGate
      configKey="b21_traveller_pii_pin"
      label="Traveller Information Collection Manager"
      notice="Protected locally with an optional privacy PIN for traveller passport references, dates of birth, and emergency contacts."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_traveller_info"
        title="Traveller Information Collection Manager"
        filenamePrefix="traveller-info"
        notice="Stores masked passport/ID references and emergency contacts locally only. Always double-check physical documents prior to ticketing."
        fields={[
          {key: 'travellerId', label: 'Traveller Ref', required: true, placeholder: 'TRV-0042'},
          {key: 'fullName', label: 'Full Name (as per ID)', required: true, placeholder: 'Neha Verma'},
          {key: 'nationality', label: 'Nationality', required: true, placeholder: 'Indian'},
          {key: 'passportRef', label: 'Passport / ID Ref', required: true, placeholder: 'Z4921804', maskDisplay: true},
          {key: 'passportExpiry', label: 'ID Expiry Date', type: 'date', defaultValue: todayYmd()},
          {key: 'emergencyContact', label: 'Emergency Contact', required: true, placeholder: 'Vikram Verma (+91-98xxx)', maskDisplay: true},
          {key: 'bookingRef', label: 'Booking Ref', placeholder: 'BK-2026-101'},
          {key: 'notes', label: 'Dietary / Mobility Notes', placeholder: 'Vegetarian meal; aisle seat'},
        ]}
        summaryMetrics={(items) => [
          {label: 'Traveller Profiles', value: items.length},
          {label: 'Expiring <= 180d', value: items.filter((i) => String(i.passportExpiry || '') <= new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)).length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function TravelBookingRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_booking"
      title="Travel Booking Register"
      filenamePrefix="travel-bookings"
      notice={TRAVEL_NOTICE}
      fields={[
        {key: 'bookingRef', label: 'Booking Ref', required: true, placeholder: 'BK-2026-101'},
        {key: 'customerName', label: 'Customer Name', required: true, placeholder: 'Ananya Gupta'},
        {key: 'packageName', label: 'Package / Tour', required: true, placeholder: 'Swiss Alps Scenic Explorer'},
        {key: 'destination', label: 'Destination', required: true, placeholder: 'Switzerland'},
        {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'endDate', label: 'End Date', type: 'date', defaultValue: todayYmd()},
        {key: 'pax', label: 'Pax', type: 'number', defaultValue: 2},
        {key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES},
        {key: 'totalAmount', label: 'Total Amount', type: 'number', defaultValue: 3700},
        {key: 'paymentRef', label: 'Payment Ref', placeholder: 'TXN-LOCAL-901'},
        {key: 'status', label: 'Booking Status', type: 'select', options: ['Provisional', 'Confirmed', 'Ticketed', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.bookingRef || '').trim().toUpperCase();
        if (existing.some((x) => String(x.bookingRef || '').trim().toUpperCase() === ref)) {
          return `Booking reference "${ref}" already exists.`;
        }
        if (String(draft.endDate || '') < String(draft.startDate || '')) {
          return 'Booking end date cannot precede start date.';
        }
        if (Number(draft.totalAmount || 0) < 0) return 'Total amount cannot be negative.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Bookings', value: items.length},
        {label: 'Confirmed / Ticketed', value: items.filter((i) => ['Confirmed', 'Ticketed'].includes(String(i.status))).length},
        {label: 'Total Pax', value: items.reduce((s, i) => s + Number(i.pax || 0), 0)},
      ]}
    />
  );
}

function TravelConfirmationGenerator() {
  const {showToast} = useApp();
  const [agencyName, setAgencyName] = useState('Meridian Horizons Travel');
  const [bookingRef, setBookingRef] = useState('BK-2026-101');
  const [customerName, setCustomerName] = useState('Ananya & Dev Gupta');
  const [travellers, setTravellers] = useState('Ananya Gupta (Adult), Dev Gupta (Adult)');
  const [itinerarySummary, setItinerarySummary] = useState('Day 1 Arrival Zurich -> Day 2-4 Lucerne -> Day 5-7 Interlaken');
  const [hotelSummary, setHotelSummary] = useState('Hotel Krone Lucerne (3N BB) · Alpine Lodge Interlaken (3N BB)');
  const [transportSummary, setTransportSummary] = useState('Swiss Travel Pass 7-Day + Private Airport Sedan');
  const [currency, setCurrency] = useState('USD');
  const [totalAmount, setTotalAmount] = useState(3700);
  const [paidAmount, setPaidAmount] = useState(1500);
  const balance = Math.max(0, totalAmount - paidAmount);

  const exportHtml = () => {
    const html = `<h1>Booking Confirmation — ${escHtml(bookingRef)}</h1>
    <p class="muted">Issued by ${escHtml(agencyName)} · Date: ${escHtml(todayYmd())}</p>
    <table><tbody>
      <tr><th>Customer</th><td>${escHtml(customerName)}</td></tr>
      <tr><th>Travellers</th><td>${escHtml(travellers)}</td></tr>
      <tr><th>Itinerary Summary</th><td>${escHtml(itinerarySummary)}</td></tr>
      <tr><th>Accommodation</th><td>${escHtml(hotelSummary)}</td></tr>
      <tr><th>Transport</th><td>${escHtml(transportSummary)}</td></tr>
      <tr><th>Financial Summary</th><td>Total: ${escHtml(currency)} ${totalAmount.toFixed(2)} · Paid: ${escHtml(currency)} ${paidAmount.toFixed(2)} · Balance: <b>${escHtml(currency)} ${balance.toFixed(2)}</b></td></tr>
    </tbody></table>`;
    downloadBlob(buildHtmlDocumentBlob(`Confirmation ${bookingRef}`, html), `booking-confirmation-${bookingRef}.html`);
    showToast('HTML confirmation downloaded.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `TRAVEL BOOKING CONFIRMATION — ${bookingRef}`,
      `${agencyName} · ${todayYmd()}`,
      [
        {heading: 'Client & Travellers', lines: [`Primary Client: ${customerName}`, `Travellers: ${travellers}`]},
        {heading: 'Services Confirmed', lines: [`Itinerary: ${itinerarySummary}`, `Hotels: ${hotelSummary}`, `Transport: ${transportSummary}`]},
        {heading: 'Payment Summary', lines: [`Total: ${currency} ${totalAmount.toFixed(2)}`, `Paid: ${currency} ${paidAmount.toFixed(2)}`, `Balance Due: ${currency} ${balance.toFixed(2)}`]},
      ],
      TRAVEL_NOTICE
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `confirmation-${bookingRef}.pdf`);
    showToast('PDF confirmation downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={TRAVEL_NOTICE} tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Agency Name</span><input value={agencyName} onChange={(e) => setAgencyName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Booking Ref</span><input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Customer Name</span><input value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1 sm:col-span-3"><span className="text-[11px] font-medium text-slate-500">Travellers</span><input value={travellers} onChange={(e) => setTravellers(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1 sm:col-span-3"><span className="text-[11px] font-medium text-slate-500">Itinerary Summary</span><textarea rows={2} value={itinerarySummary} onChange={(e) => setItinerarySummary(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1 sm:col-span-2"><span className="text-[11px] font-medium text-slate-500">Accommodation Summary</span><input value={hotelSummary} onChange={(e) => setHotelSummary(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Transport Summary</span><input value={transportSummary} onChange={(e) => setTransportSummary(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Currency</span><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Total Amount</span><input type="number" step="any" value={totalAmount} onChange={(e) => setTotalAmount(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Amount Paid</span><input type="number" step="any" value={paidAmount} onChange={(e) => setPaidAmount(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono font-bold">Balance Remaining: {currency} {balance.toFixed(2)}</div>
          <div className="flex gap-2">
            <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> HTML</button>
            <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Voucher</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TravelQuotationBuilder() {
  const {showToast} = useApp();
  const [quoteRef, setQuoteRef] = useState('QT-2026-019');
  const [customer, setCustomer] = useState('Rohan Mehta');
  const [currency, setCurrency] = useState('USD');
  const [discountPct, setDiscountPct] = useState(0);
  const [taxPct, setTaxPct] = useState(5);
  const [lines, setLines] = useState<QuoteLineItem[]>([
    {category: 'Accommodation', description: '6 Nights 4-Star Hotel (BB)', qty: 6, unitPrice: 180},
    {category: 'Transport', description: 'Airport Transfers & Private Van', qty: 1, unitPrice: 420},
    {category: 'Activities', description: 'Guided Heritage & Boat Tour', qty: 2, unitPrice: 95},
    {category: 'Service Fees', description: 'Agency Planning & Coordination Fee', qty: 1, unitPrice: 120},
  ]);

  const totals = useMemo(() => calcTravelQuotation(lines, discountPct, taxPct), [lines, discountPct, taxPct]);

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `TRAVEL QUOTATION — ${quoteRef}`,
      `Prepared for ${customer} · Currency: ${currency}`,
      [
        {
          heading: 'Itemised Breakdown',
          lines: lines.map((l) => `[${l.category}] ${l.description} — ${l.qty} × ${currency} ${l.unitPrice.toFixed(2)} = ${currency} ${(l.qty * l.unitPrice).toFixed(2)}`),
        },
        {
          heading: 'Quotation Totals',
          lines: [
            `Subtotal: ${currency} ${totals.subtotal.toFixed(2)}`,
            `Discount (${discountPct}%): -${currency} ${totals.discountAmount.toFixed(2)}`,
            `Tax (${taxPct}%): +${currency} ${totals.taxAmount.toFixed(2)}`,
            `Grand Total: ${currency} ${totals.grandTotal.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `quotation-${quoteRef}.pdf`);
    showToast('Quotation PDF generated.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Quotation Ref</span><input value={quoteRef} onChange={(e) => setQuoteRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Customer</span><input value={customer} onChange={(e) => setCustomer(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Currency</span><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Disc %</span><input type="number" step="any" value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="space-y-1"><span className="text-[11px] font-medium text-slate-500">Tax %</span><input type="number" step="any" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>

        <div className="space-y-2">
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <select value={l.category} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, category: e.target.value as QuoteLineItem['category']} : x)))} className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Accommodation', 'Transport', 'Activities', 'Meals', 'Taxes', 'Service Fees'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input value={l.description} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, description: e.target.value} : x)))} className="sm:col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" step="any" value={l.qty} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value || 0)} : x)))} className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="any" value={l.unitPrice} onChange={(e) => setLines((p) => p.map((x, i) => (i === idx ? {...x, unitPrice: Number(e.target.value || 0)} : x)))} className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setLines((p) => p.filter((_, i) => i !== idx))} className="sm:col-span-1 text-rose-600 justify-self-end"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="space-x-3 font-mono">
            <span>Subtotal: {currency} {totals.subtotal.toFixed(2)}</span>
            <span>Tax: {currency} {totals.taxAmount.toFixed(2)}</span>
            <span className="font-bold text-sm">Grand Total: {currency} {totals.grandTotal.toFixed(2)}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setLines((p) => [...p, {category: 'Activities', description: 'New Item', qty: 1, unitPrice: 0}])} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Line</button>
            <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Quote</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TourPackageCostCalculator() {
  const [currency, setCurrency] = useState('USD');
  const [pax, setPax] = useState(12);
  const [fixedCoachCost, setFixedCoachCost] = useState(1400);
  const [fixedGuideCost, setFixedGuideCost] = useState(900);
  const [fixedPermitsCost, setFixedPermitsCost] = useState(250);
  const [varHotelPerPax, setVarHotelPerPax] = useState(640);
  const [varTicketsPerPax, setVarTicketsPerPax] = useState(190);
  const [varMealsPerPax, setVarMealsPerPax] = useState(210);
  const [markupPct, setMarkupPct] = useState(18);

  const res = useMemo(
    () => calcTourPackageCost({pax, fixedCoachCost, fixedGuideCost, fixedPermitsCost, varHotelPerPax, varTicketsPerPax, varMealsPerPax, markupPct}),
    [pax, fixedCoachCost, fixedGuideCost, fixedPermitsCost, varHotelPerPax, varTicketsPerPax, varMealsPerPax, markupPct]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Group Size (Pax)</span><input type="number" min={1} value={pax} onChange={(e) => setPax(Number(e.target.value || 1))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Agency Markup %</span><input type="number" step="any" value={markupPct} onChange={(e) => setMarkupPct(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Fixed Coach / Transport</span><input type="number" step="any" value={fixedCoachCost} onChange={(e) => setFixedCoachCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Fixed Tour Guide Cost</span><input type="number" step="any" value={fixedGuideCost} onChange={(e) => setFixedGuideCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Fixed Permits / Admin</span><input type="number" step="any" value={fixedPermitsCost} onChange={(e) => setFixedPermitsCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Variable Hotel / Pax</span><input type="number" step="any" value={varHotelPerPax} onChange={(e) => setVarHotelPerPax(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Variable Tickets / Pax</span><input type="number" step="any" value={varTicketsPerPax} onChange={(e) => setVarTicketsPerPax(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Variable Meals / Pax</span><input type="number" step="any" value={varMealsPerPax} onChange={(e) => setVarMealsPerPax(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Net Cost / Pax', `${currency} ${res.netCostPerPax.toFixed(2)}`],
          ['Sell Price / Pax', `${currency} ${res.sellPerPax.toFixed(2)}`],
          ['Group Sell Total', `${currency} ${res.sellGroupTotal.toFixed(2)}`],
          ['Gross Margin', `${currency} ${res.grossMarginTotal.toFixed(2)} (BE: ${res.breakEvenPax ?? '—'} pax)`],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-base font-bold font-mono">{val}</div>
            <div className="text-[11px] text-slate-500">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TravelCommissionCalculator() {
  const [mode, setMode] = useState<'gross' | 'net'>('gross');
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState(5000);
  const [commissionPct, setCommissionPct] = useState(10);
  const [tieredBonusThreshold, setTieredBonusThreshold] = useState(4000);
  const [tieredBonusPct, setTieredBonusPct] = useState(2);
  const [taxOnCommissionPct, setTaxOnCommissionPct] = useState(5);

  const res = useMemo(
    () => calcAgencyCommission({mode, amount, commissionPct, tieredBonusThreshold, tieredBonusPct, taxOnCommissionPct}),
    [mode, amount, commissionPct, tieredBonusThreshold, tieredBonusPct, taxOnCommissionPct]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Rate Basis</span><select value={mode} onChange={(e) => setMode(e.target.value as 'gross' | 'net')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="gross">Gross Client Price (Supplier Commission Deducted)</option><option value="net">Net Supplier Cost (+ Agency Markup Commission)</option></select></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">{mode === 'gross' ? 'Gross Client Total' : 'Net Supplier Total'}</span><input type="number" step="any" value={amount} onChange={(e) => setAmount(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Base Commission %</span><input type="number" step="any" value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Tier Bonus Threshold</span><input type="number" step="any" value={tieredBonusThreshold} onChange={(e) => setTieredBonusThreshold(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Bonus % + Tax Withholding %</span><div className="grid grid-cols-2 gap-2"><input type="number" step="any" value={tieredBonusPct} onChange={(e) => setTieredBonusPct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" value={taxOnCommissionPct} onChange={(e) => setTaxOnCommissionPct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Client Price', `${currency} ${res.grossToCustomer.toFixed(2)}`],
          ['Supplier Payable', `${currency} ${res.supplierPayable.toFixed(2)}`],
          [`Gross Comm. (${res.effectivePct}%)`, `${currency} ${res.grossCommission.toFixed(2)}`],
          ['Net Agency Margin', `${currency} ${res.netCommission.toFixed(2)} (${res.netMarginPct}%)`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-base font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TravelPaymentTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_payment"
      title="Travel Booking Payment Tracker"
      filenamePrefix="travel-payments"
      notice="Local deposit and instalment ledger ONLY. Does NOT connect to banks, cards, or payment gateways."
      fields={[
        {key: 'bookingRef', label: 'Booking Ref', required: true, placeholder: 'BK-2026-101'},
        {key: 'customerName', label: 'Customer Name', required: true, placeholder: 'Ananya Gupta'},
        {key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES},
        {key: 'totalAmount', label: 'Total Booking Value', type: 'number', defaultValue: 3700},
        {key: 'paidAmount', label: 'Deposits / Paid', type: 'number', defaultValue: 1500},
        {key: 'dueDate', label: 'Balance Due Date', type: 'date', defaultValue: todayYmd()},
        {key: 'paymentMethod', label: 'Method Ref', type: 'select', options: ['Bank Transfer', 'Card Terminal Ref', 'Cash Receipt', 'Cheque', 'Other']},
        {key: 'status', label: 'Ledger Status', type: 'select', options: ['Deposit Received', 'Instalment Paid', 'Settled Full', 'Overdue']},
      ]}
      extraBadges={(it) => {
        const calc = calcPaymentBalance(Number(it.totalAmount || 0), Number(it.paidAmount || 0));
        const isOverdue = calc.balanceDue > 0 && String(it.dueDate || '') < todayYmd();
        return (
          <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${isOverdue ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
            Bal: {String(it.currency || 'USD')} {calc.balanceDue.toFixed(2)}{isOverdue ? ' · OVERDUE' : ''}
          </span>
        );
      }}
      summaryMetrics={(items) => [
        {label: 'Payment Records', value: items.length},
        {label: 'Outstanding Balance', value: items.reduce((s, i) => s + calcPaymentBalance(Number(i.totalAmount || 0), Number(i.paidAmount || 0)).balanceDue, 0).toFixed(2)},
        {label: 'Overdue Items', value: items.filter((i) => calcPaymentBalance(Number(i.totalAmount || 0), Number(i.paidAmount || 0)).balanceDue > 0 && String(i.dueDate || '') < todayYmd()).length},
      ]}
    />
  );
}

function TravelCancellationManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_travel_cancellation"
      title="Travel Booking Cancellation Manager"
      filenamePrefix="travel-cancellations"
      fields={[
        {key: 'cancelRef', label: 'Cancellation Ref', required: true, placeholder: 'CAN-2026-09'},
        {key: 'bookingRef', label: 'Booking Ref', required: true, placeholder: 'BK-2026-088'},
        {key: 'cancelDate', label: 'Cancellation Date', type: 'date', defaultValue: todayYmd()},
        {key: 'reason', label: 'Cancellation Reason', required: true, placeholder: 'Client medical / schedule change'},
        {key: 'supplierPenalty', label: 'Supplier Penalty', type: 'number', defaultValue: 250},
        {key: 'refundAmount', label: 'Approved Refund', type: 'number', defaultValue: 950},
        {key: 'settlementStatus', label: 'Settlement Status', type: 'select', options: ['Pending Review', 'Supplier Agreed', 'Refund Issued', 'Closed']},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.supplierPenalty || 0) < 0 || Number(draft.refundAmount || 0) < 0) {
          return 'Penalties and refunds cannot be negative.';
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Cancellations', value: items.length},
        {label: 'Pending Settlement', value: items.filter((i) => i.settlementStatus === 'Pending Review').length},
        {label: 'Total Refunds Approved', value: items.reduce((s, i) => s + Number(i.refundAmount || 0), 0).toFixed(2)},
      ]}
    />
  );
}
