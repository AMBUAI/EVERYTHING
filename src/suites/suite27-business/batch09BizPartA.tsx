import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcDocumentTotals,
  calcPaymentBalance,
  formatMoney,
  generateStructuredPdf,
  type BizLineItem,
  type PartialPaymentEntry,
} from './batch09BizEngines';

function genId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

function csvEsc(v: string | number | undefined): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const todayYmd = () => new Date().toISOString().slice(0, 10);

export interface BizProfileRec {
  id: string;
  kind: 'b9_biz_profile';
  businessName: string;
  businessType?: string;
  description?: string;
  ownerName: string;
  address: string;
  phone: string;
  email: string;
  operatingHours?: string;
  website: string;
  socialLinks?: string;
  taxNumber: string;
  currency: string;
  notes: string;
  updatedAt: number;
}

export interface BizCustomerRec {
  id: string;
  kind: 'b9_customer';
  name: string;
  phone: string;
  email: string;
  address: string;
  customerType: 'Retail' | 'Wholesale' | 'Corporate' | 'Individual';
  tags: string;
  customFields: string;
  notes: string;
  updatedAt: number;
}

export interface BizSupplierRec {
  id: string;
  kind: 'b9_supplier';
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  suppliedItems: string;
  paymentTerms: string;
  notes: string;
  updatedAt: number;
}

export interface BizProductRec {
  id: string;
  kind: 'b9_product';
  sku: string;
  name: string;
  description: string;
  category: string;
  sellingPrice: number;
  costPrice: number;
  unit: string;
  imageDataUrl?: string;
  updatedAt: number;
}

export interface BizServiceRec {
  id: string;
  kind: 'b9_service';
  name: string;
  description: string;
  category: string;
  duration: string;
  basePrice: number;
  customPricingNote: string;
  terms: string;
  updatedAt: number;
}

export interface BizDocRec {
  id: string;
  kind: 'b9_invoice' | 'b9_quotation' | 'b9_po' | 'b9_delivery_note';
  docNumber: string;
  issueDate: string;
  dueOrValidDate: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  partyName: string;
  partyAddress: string;
  partyContact: string;
  currency: string;
  overallDiscountPct: number;
  overallTaxPct: number;
  items: BizLineItem[];
  terms: string;
  notes: string;
  receivedBy?: string;
  signatureText?: string;
  status: string;
  grandTotal: number;
  updatedAt: number;
}

export interface BizExpenseRec {
  id: string;
  kind: 'b9_expense';
  name: string;
  category: string;
  amount: number;
  currency: string;
  dateYmd: string;
  paymentMethod: string;
  supplier: string;
  notes: string;
  receiptName?: string;
  receiptDataUrl?: string;
  updatedAt: number;
}

export interface BizRevenueRec {
  id: string;
  kind: 'b9_revenue';
  customer: string;
  description: string;
  category: string;
  dateYmd: string;
  amount: number;
  currency: string;
  paymentStatus: 'Paid' | 'Pending' | 'Partial';
  method: string;
  reference: string;
  updatedAt: number;
}

export interface BizLedgerAccountRec {
  id: string;
  kind: 'b9_ar' | 'b9_ap';
  partyName: string;
  docRef: string;
  totalAmount: number;
  currency: string;
  dueDateYmd: string;
  payments: PartialPaymentEntry[];
  notes: string;
  updatedAt: number;
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY', 'SGD'];

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

// #801 Business Profile Builder
const BusinessProfileBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [profiles, setProfiles] = useState<BizProfileRec[]>([]);
  const [activeId, setActiveId] = useState('');
  const [form, setForm] = useState<Omit<BizProfileRec, 'id' | 'kind' | 'updatedAt'>>({
    businessName: '',
    businessType: '',
    description: '',
    ownerName: '',
    address: '',
    phone: '',
    email: '',
    operatingHours: '',
    website: '',
    socialLinks: '',
    taxNumber: '',
    currency: 'USD',
    notes: '',
  });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    dbGetAll<BizProfileRec>('business').then((all) => {
      const list = all.filter((x) => x.kind === 'b9_biz_profile').sort((a, b) => b.updatedAt - a.updatedAt);
      setProfiles(list);
      if (list[0]) {
        setActiveId(list[0].id);
        setForm({
          businessName: list[0].businessName,
          businessType: list[0].businessType || '',
          description: list[0].description || '',
          ownerName: list[0].ownerName,
          address: list[0].address,
          phone: list[0].phone,
          email: list[0].email,
          operatingHours: list[0].operatingHours || '',
          website: list[0].website,
          socialLinks: list[0].socialLinks || '',
          taxNumber: list[0].taxNumber,
          currency: list[0].currency || 'USD',
          notes: list[0].notes,
        });
      }
    });
  }, []);

  const saveProfile = async () => {
    if (!form.businessName.trim()) {
      setMsg('Enter a business name before saving.');
      return;
    }
    const id = activeId || genId('bp');
    const rec: BizProfileRec = {id, kind: 'b9_biz_profile', ...form, updatedAt: Date.now()};
    await dbPut('business', rec);
    setActiveId(id);
    setProfiles((p) => [rec, ...p.filter((x) => x.id !== id)]);
    setMsg('Business profile saved to local storage.');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      form.businessName || 'Business Profile',
      form.businessType ? `${form.businessType} · Small Business Profile Summary` : 'Small Business Profile Summary',
      [
        {
          heading: 'Organisation Details',
          lines: [
            `Business Type: ${form.businessType || '-'}`,
            `Description: ${form.description || '-'}`,
            `Owner / Contact: ${form.ownerName || '-'}`,
            `Address: ${form.address || '-'}`,
            `Phone: ${form.phone || '-'} | Email: ${form.email || '-'}`,
            `Operating Hours: ${form.operatingHours || '-'}`,
            `Website: ${form.website || '-'}`,
            `Social Links: ${form.socialLinks || '-'}`,
            `Tax / Registration Number: ${form.taxNumber || '-'}`,
            `Default Currency: ${form.currency}`,
          ],
        },
        {heading: 'Notes', lines: [form.notes || 'None']},
      ]
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${(form.businessName || 'business-profile').replace(/\W+/g, '_')}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Saved Profiles ({profiles.length})</h3>
            <button
              type="button"
              onClick={() => {
                setActiveId('');
                setForm({businessName: '', businessType: '', description: '', ownerName: '', address: '', phone: '', email: '', operatingHours: '', website: '', socialLinks: '', taxNumber: '', currency: 'USD', notes: ''});
                setMsg('');
              }}
              className={btnGhostCls}
            >
              + New
            </button>
          </div>
          {profiles.length === 0 ? (
            <p className="text-slate-500">No saved business profiles yet. Create one to auto-fill Invoices, Quotations, POs, and Delivery Notes.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {profiles.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(p.id);
                      setForm({
                        businessName: p.businessName,
                        businessType: p.businessType || '',
                        description: p.description || '',
                        ownerName: p.ownerName,
                        address: p.address,
                        phone: p.phone,
                        email: p.email,
                        operatingHours: p.operatingHours || '',
                        website: p.website,
                        socialLinks: p.socialLinks || '',
                        taxNumber: p.taxNumber,
                        currency: p.currency,
                        notes: p.notes,
                      });
                    }}
                    className={`text-left flex-1 ${activeId === p.id ? 'font-bold text-blue-600' : ''}`}
                  >
                    <div>{p.businessName}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{p.businessType ? `${p.businessType} · ` : ''}{p.currency} · {p.taxNumber || 'No Tax ID'}</div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await dbDelete('business', p.id);
                      setProfiles((prev) => prev.filter((x) => x.id !== p.id));
                      if (activeId === p.id) setActiveId('');
                    }}
                    className="text-rose-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold">Profile Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1"><span>Business Name *</span><input value={form.businessName} onChange={(e) => setForm({...form, businessName: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Business Type / Industry</span><input value={form.businessType || ''} onChange={(e) => setForm({...form, businessType: e.target.value})} placeholder="e.g. Retail Store, Consulting LLC" className={inputCls} /></label>
            <label className="space-y-1"><span>Owner / Contact Person</span><input value={form.ownerName} onChange={(e) => setForm({...form, ownerName: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Operating Hours</span><input value={form.operatingHours || ''} onChange={(e) => setForm({...form, operatingHours: e.target.value})} placeholder="Mon–Fri 09:00–18:00" className={inputCls} /></label>
            <label className="space-y-1 sm:col-span-2"><span>Business Description</span><input value={form.description || ''} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Short overview of products or services" className={inputCls} /></label>
            <label className="space-y-1 sm:col-span-2"><span>Business Address</span><input value={form.address} onChange={(e) => setForm({...form, address: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Phone</span><input value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Email</span><input type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Website</span><input value={form.website} onChange={(e) => setForm({...form, website: e.target.value})} className={inputCls} /></label>
            <label className="space-y-1"><span>Social Links</span><input value={form.socialLinks || ''} onChange={(e) => setForm({...form, socialLinks: e.target.value})} placeholder="LinkedIn / Instagram / X URLs" className={inputCls} /></label>
            <label className="space-y-1"><span>Tax / Registration #</span><input value={form.taxNumber} onChange={(e) => setForm({...form, taxNumber: e.target.value})} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1">
              <span>Default Currency</span>
              <select value={form.currency} onChange={(e) => setForm({...form, currency: e.target.value})} className={inputCls}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span>Notes / Footer Payment Instructions</span>
            <textarea rows={3} value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={saveProfile} className={btnPrimaryCls}>Save Business Profile</button>
            <button type="button" onClick={exportPdf} className={btnGhostCls}>Export PDF</button>
            {msg && <span className="text-emerald-600 font-medium">{msg}</span>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// Shared configurable engine-backed Commercial Doc Editor for #802 Invoice, #803 Quotation, #804 PO, #805 Delivery Note
const CommercialDocumentBuilder: React.FC<
  ToolComponentProps & {docKind: 'b9_invoice' | 'b9_quotation' | 'b9_po' | 'b9_delivery_note'}
> = ({tool, onBack, onSelectSuite, docKind}) => {
  const isDelivery = docKind === 'b9_delivery_note';
  const isQuote = docKind === 'b9_quotation';
  const isPo = docKind === 'b9_po';
  const prefix = docKind === 'b9_invoice' ? 'INV' : isQuote ? 'QUO' : isPo ? 'PO' : 'DN';
  const docTitle = docKind === 'b9_invoice' ? 'Invoice' : isQuote ? 'Quotation' : isPo ? 'Purchase Order' : 'Delivery Note';

  const [profiles, setProfiles] = useState<BizProfileRec[]>([]);
  const [customers, setCustomers] = useState<BizCustomerRec[]>([]);
  const [suppliers, setSuppliers] = useState<BizSupplierRec[]>([]);
  const [products, setProducts] = useState<BizProductRec[]>([]);
  const [services, setServices] = useState<BizServiceRec[]>([]);
  const [savedDocs, setSavedDocs] = useState<BizDocRec[]>([]);

  const [docId, setDocId] = useState('');
  const [docNumber, setDocNumber] = useState(`${prefix}-${new Date().getFullYear()}-001`);
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [dueOrValidDate, setDueOrValidDate] = useState(() => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [sellerName, setSellerName] = useState('');
  const [sellerAddress, setSellerAddress] = useState('');
  const [sellerTaxId, setSellerTaxId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyContact, setPartyContact] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [overallDiscountPct, setOverallDiscountPct] = useState('0');
  const [overallTaxPct, setOverallTaxPct] = useState('0');
  const [items, setItems] = useState<BizLineItem[]>([{id: genId('li'), description: '', qty: 1, unitPrice: 0, discountPct: 0, taxPct: 0}]);
  const [terms, setTerms] = useState(isQuote ? 'Valid for 14 days. Subject to stock availability.' : isPo ? 'Standard supplier delivery terms.' : 'Net 14 days.');
  const [notes, setNotes] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [signatureText, setSignatureText] = useState('');
  const [status, setStatus] = useState('Draft');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      const profs = all.filter((x) => x.kind === 'b9_biz_profile') as unknown as BizProfileRec[];
      setProfiles(profs);
      if (profs[0]) {
        setSellerName((p) => p || profs[0].businessName);
        setSellerAddress((p) => p || profs[0].address);
        setSellerTaxId((p) => p || profs[0].taxNumber);
        setCurrency(profs[0].currency || 'USD');
      }
      setCustomers(all.filter((x) => x.kind === 'b9_customer') as unknown as BizCustomerRec[]);
      setSuppliers(all.filter((x) => x.kind === 'b9_supplier') as unknown as BizSupplierRec[]);
      setProducts(all.filter((x) => x.kind === 'b9_product') as unknown as BizProductRec[]);
      setServices(all.filter((x) => x.kind === 'b9_service') as unknown as BizServiceRec[]);
      setSavedDocs(
        (all.filter((x) => x.kind === docKind) as unknown as BizDocRec[]).sort((a, b) => b.updatedAt - a.updatedAt)
      );
    });
  }, [docKind]);

  const totals = useMemo(
    () => calcDocumentTotals(items, Number(overallDiscountPct) || 0, Number(overallTaxPct) || 0),
    [items, overallDiscountPct, overallTaxPct]
  );

  const saveDocument = async () => {
    if (!docNumber.trim() || !partyName.trim()) {
      setFeedback(`Enter a ${docTitle} number and ${isPo ? 'supplier' : 'customer/recipient'} name.`);
      return;
    }
    if (!totals.ok && !isDelivery) {
      setFeedback(totals.error || 'Check line items.');
      return;
    }
    const id = docId || genId('doc');
    const rec: BizDocRec = {
      id,
      kind: docKind,
      docNumber: docNumber.trim(),
      issueDate,
      dueOrValidDate,
      sellerName,
      sellerAddress,
      sellerTaxId,
      partyName: partyName.trim(),
      partyAddress,
      partyContact,
      currency,
      overallDiscountPct: Number(overallDiscountPct) || 0,
      overallTaxPct: Number(overallTaxPct) || 0,
      items,
      terms,
      notes,
      receivedBy,
      signatureText,
      status,
      grandTotal: totals.grandTotal,
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setDocId(id);
    setSavedDocs((p) => [rec, ...p.filter((x) => x.id !== id)]);
    setFeedback(`${docTitle} "${rec.docNumber}" saved locally.`);
  };

  const convertQuoteToInvoice = async () => {
    if (!isQuote) return;
    const invNum = docNumber.replace(/^QUO/i, 'INV');
    const draft: BizDocRec = {
      id: genId('doc'),
      kind: 'b9_invoice',
      docNumber: invNum === docNumber ? `INV-${docNumber}` : invNum,
      issueDate: todayYmd(),
      dueOrValidDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      sellerName,
      sellerAddress,
      sellerTaxId,
      partyName: partyName.trim() || 'Customer',
      partyAddress,
      partyContact,
      currency,
      overallDiscountPct: Number(overallDiscountPct) || 0,
      overallTaxPct: Number(overallTaxPct) || 0,
      items: items.map((x) => ({...x, id: genId('li')})),
      terms: 'Converted from Quotation ' + docNumber,
      notes,
      status: 'Draft',
      grandTotal: totals.grandTotal,
      updatedAt: Date.now(),
    };
    await dbPut('business', draft);
    setFeedback(`Created Invoice Draft "${draft.docNumber}" without overwriting this quotation.`);
  };

  const exportPdf = async () => {
    const blocks: Array<{heading?: string; lines: string[]}> = [
      {
        heading: isPo ? 'Buyer & Supplier' : isDelivery ? 'Sender & Recipient' : 'Seller & Customer',
        lines: [
          `From: ${sellerName || '-'} (${sellerAddress || '-'}) ${sellerTaxId ? `| Tax ID: ${sellerTaxId}` : ''}`,
          `To: ${partyName || '-'} (${partyAddress || '-'}) ${partyContact ? `| Contact: ${partyContact}` : ''}`,
          `${docTitle} #: ${docNumber} | Issue Date: ${issueDate} | ${isQuote ? 'Valid Until' : isPo ? 'Required By' : isDelivery ? 'Dispatch Date' : 'Due Date'}: ${dueOrValidDate}`,
        ],
      },
      {
        heading: 'Line Items',
        lines: items.map((it, idx) =>
          isDelivery
            ? `${idx + 1}. ${it.description || 'Item'} — Qty: ${it.qty}`
            : `${idx + 1}. ${it.description || 'Item'} | Qty ${it.qty} x ${formatMoney(it.unitPrice, currency)} | Disc ${it.discountPct || 0}% | Tax ${it.taxPct || 0}%`
        ),
      },
    ];
    if (!isDelivery && totals.ok) {
      blocks.push({
        heading: 'Financial Summary',
        lines: [
          `Subtotal: ${formatMoney(totals.subtotal, currency)}`,
          `Line Discounts: ${formatMoney(totals.lineDiscounts, currency)} | Overall Discount (${overallDiscountPct}%): ${formatMoney(totals.overallDiscount, currency)}`,
          `Total Tax: ${formatMoney(totals.totalTax, currency)}`,
          `Grand Total: ${formatMoney(totals.grandTotal, currency)}`,
        ],
      });
    }
    if (isDelivery) {
      blocks.push({
        heading: 'Receipt & Sign-Off',
        lines: [
          `Received By: ${receivedBy || '____________________________'}`,
          `Signature / Stamp: ${signatureText || '____________________________'}`,
          'Notice: This delivery note does not constitute proof of delivery unless signed and verified by recipient.',
        ],
      });
    }
    blocks.push({heading: 'Terms & Notes', lines: [terms || '-', notes || '-']});

    const bytes = await generateStructuredPdf(`${docTitle.toUpperCase()} ${docNumber}`, `${sellerName || 'Business'} — ${issueDate}`, blocks);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${docNumber.replace(/[^\w.-]+/g, '_')}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {isDelivery && (
          <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
            <strong>Delivery Verification Notice:</strong> A generated delivery note is a dispatch record only and does not serve as proof of delivery unless signed and verified upon receipt.
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
          <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="space-y-1"><span>{docTitle} #</span><input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className={`${inputCls} font-mono`} /></label>
              <label className="space-y-1"><span>Issue Date</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
              <label className="space-y-1"><span>{isQuote ? 'Valid Until' : isPo ? 'Required Date' : isDelivery ? 'Delivery Date' : 'Due Date'}</span><input type="date" value={dueOrValidDate} onChange={(e) => setDueOrValidDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
              <label className="space-y-1">
                <span>Currency</span>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{isPo ? 'Buyer Organisation' : isDelivery ? 'Sender' : 'Seller'}</span>
                  {profiles.length > 0 && (
                    <select
                      onChange={(e) => {
                        const found = profiles.find((p) => p.id === e.target.value);
                        if (found) {
                          setSellerName(found.businessName);
                          setSellerAddress(found.address);
                          setSellerTaxId(found.taxNumber);
                          setCurrency(found.currency || 'USD');
                        }
                      }}
                      className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                      defaultValue=""
                    >
                      <option value="">Load Profile...</option>
                      {profiles.map((p) => <option key={p.id} value={p.id}>{p.businessName}</option>)}
                    </select>
                  )}
                </div>
                <input value={sellerName} onChange={(e) => setSellerName(e.target.value)} placeholder="Business Name" className={inputCls} />
                <input value={sellerAddress} onChange={(e) => setSellerAddress(e.target.value)} placeholder="Address" className={inputCls} />
                <input value={sellerTaxId} onChange={(e) => setSellerTaxId(e.target.value)} placeholder="Tax / Reg #" className={`${inputCls} font-mono`} />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{isPo ? 'Supplier' : isDelivery ? 'Recipient' : 'Customer'}</span>
                  {(isPo ? suppliers : customers).length > 0 && (
                    <select
                      onChange={(e) => {
                        if (isPo) {
                          const s = suppliers.find((x) => x.id === e.target.value);
                          if (s) { setPartyName(s.name); setPartyAddress(s.address); setPartyContact(s.email || s.phone); }
                        } else {
                          const c = customers.find((x) => x.id === e.target.value);
                          if (c) { setPartyName(c.name); setPartyAddress(c.address); setPartyContact(c.email || c.phone); }
                        }
                      }}
                      className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                      defaultValue=""
                    >
                      <option value="">Pick {isPo ? 'Supplier' : 'Customer'}...</option>
                      {isPo
                        ? suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)
                        : customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  )}
                </div>
                <input value={partyName} onChange={(e) => setPartyName(e.target.value)} placeholder={isPo ? 'Supplier Name *' : 'Recipient / Customer Name *'} className={inputCls} />
                <input value={partyAddress} onChange={(e) => setPartyAddress(e.target.value)} placeholder="Address / Delivery Address" className={inputCls} />
                <input value={partyContact} onChange={(e) => setPartyContact(e.target.value)} placeholder="Phone or Email" className={inputCls} />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">Line Items</span>
                <div className="flex flex-wrap gap-2">
                  {(products.length > 0 || services.length > 0) && (
                    <select
                      onChange={(e) => {
                        const [kind, id] = e.target.value.split(':');
                        if (kind === 'p') {
                          const prod = products.find((p) => p.id === id);
                          if (prod) setItems((prev) => [...prev, {id: genId('li'), description: `${prod.sku ? prod.sku + ' — ' : ''}${prod.name}`, qty: 1, unitPrice: prod.sellingPrice, discountPct: 0, taxPct: 0}]);
                        } else if (kind === 's') {
                          const srv = services.find((s) => s.id === id);
                          if (srv) setItems((prev) => [...prev, {id: genId('li'), description: srv.name, qty: 1, unitPrice: srv.basePrice, discountPct: 0, taxPct: 0}]);
                        }
                        e.target.value = '';
                      }}
                      className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                      defaultValue=""
                    >
                      <option value="">+ Insert from Catalogue...</option>
                      {products.map((p) => <option key={p.id} value={`p:${p.id}`}>Product: {p.name} ({formatMoney(p.sellingPrice, currency)})</option>)}
                      {services.map((s) => <option key={s.id} value={`s:${s.id}`}>Service: {s.name} ({formatMoney(s.basePrice, currency)})</option>)}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => setItems((p) => [...p, {id: genId('li'), description: '', qty: 1, unitPrice: 0, discountPct: 0, taxPct: 0}])}
                    className={btnGhostCls}
                  >
                    + Add Line
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={it.description}
                      onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, description: e.target.value} : x)))}
                      placeholder="Item or service description"
                      className={`${isDelivery ? 'col-span-9' : 'col-span-4'} h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950`}
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={it.qty}
                      onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))}
                      placeholder="Qty"
                      className="col-span-2 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                    />
                    {!isDelivery && (
                      <>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={it.unitPrice}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, unitPrice: Number(e.target.value)} : x)))}
                          placeholder="Price"
                          className="col-span-2 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={it.discountPct ?? 0}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, discountPct: Number(e.target.value)} : x)))}
                          title="Line Discount %"
                          placeholder="Disc%"
                          className="col-span-1 h-9 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={it.taxPct ?? 0}
                          onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, taxPct: Number(e.target.value)} : x)))}
                          title="Line Tax %"
                          placeholder="Tax%"
                          className="col-span-1 h-9 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                        <div className="col-span-1 text-right font-mono tabular-nums font-semibold">
                          {totals.lineTotals[idx] ? formatMoney(totals.lineTotals[idx].total, currency) : '-'}
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => items.length > 1 && setItems((p) => p.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-600 text-center font-semibold"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {!isDelivery && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 items-end">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1"><span>Overall Discount (%)</span><input type="number" min={0} max={100} value={overallDiscountPct} onChange={(e) => setOverallDiscountPct(e.target.value)} className={`${inputCls} font-mono`} /></label>
                  <label className="space-y-1"><span>Overall Tax (%)</span><input type="number" min={0} max={100} value={overallTaxPct} onChange={(e) => setOverallTaxPct(e.target.value)} className={`${inputCls} font-mono`} /></label>
                </div>
                <div className="font-mono tabular-nums text-right space-y-1">
                  <div>Subtotal: {formatMoney(totals.subtotal, currency)} · Discounts: -{formatMoney(totals.lineDiscounts + totals.overallDiscount, currency)}</div>
                  <div>Total Tax: {formatMoney(totals.totalTax, currency)}</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">Grand Total: {formatMoney(totals.grandTotal, currency)}</div>
                </div>
              </div>
            )}

            {isDelivery && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="space-y-1"><span>Received By</span><input value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="Recipient name" className={inputCls} /></label>
                <label className="space-y-1"><span>Signature / Sign-off Text</span><input value={signatureText} onChange={(e) => setSignatureText(e.target.value)} placeholder="Signed / Ref" className={inputCls} /></label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1"><span>Terms &amp; Conditions</span><textarea rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label className="space-y-1"><span>Notes</span><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button type="button" onClick={saveDocument} className={btnPrimaryCls}>Save {docTitle}</button>
              <button type="button" onClick={exportPdf} className={btnGhostCls}>Export PDF</button>
              {isQuote && (
                <button type="button" onClick={convertQuoteToInvoice} className="h-10 px-4 rounded-lg border border-blue-500 text-blue-600 dark:text-blue-400 font-semibold">
                  Convert to Invoice Draft
                </button>
              )}
              {feedback && <span className="text-emerald-600 font-medium">{feedback}</span>}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold">Saved {docTitle}s ({savedDocs.length})</h4>
              <button
                type="button"
                onClick={() => {
                  setDocId('');
                  setDocNumber(`${prefix}-${new Date().getFullYear()}-${String(savedDocs.length + 1).padStart(3, '0')}`);
                  setPartyName('');
                  setItems([{id: genId('li'), description: '', qty: 1, unitPrice: 0, discountPct: 0, taxPct: 0}]);
                }}
                className="text-blue-600 font-medium"
              >
                + Blank
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {savedDocs.map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDocId(d.id);
                      setDocNumber(d.docNumber);
                      setIssueDate(d.issueDate);
                      setDueOrValidDate(d.dueOrValidDate);
                      setSellerName(d.sellerName);
                      setSellerAddress(d.sellerAddress);
                      setSellerTaxId(d.sellerTaxId);
                      setPartyName(d.partyName);
                      setPartyAddress(d.partyAddress);
                      setPartyContact(d.partyContact);
                      setCurrency(d.currency);
                      setOverallDiscountPct(String(d.overallDiscountPct));
                      setOverallTaxPct(String(d.overallTaxPct));
                      setItems(d.items.length ? d.items : [{id: genId('li'), description: '', qty: 1, unitPrice: 0}]);
                      setTerms(d.terms);
                      setNotes(d.notes);
                      setReceivedBy(d.receivedBy || '');
                      setSignatureText(d.signatureText || '');
                      setStatus(d.status || 'Draft');
                    }}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="font-mono font-semibold truncate">{d.docNumber}</div>
                    <div className="text-slate-500 truncate">{d.partyName} · {!isDelivery ? formatMoney(d.grandTotal, d.currency) : d.issueDate}</div>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await dbDelete('business', d.id);
                      setSavedDocs((p) => p.filter((x) => x.id !== d.id));
                    }}
                    className="text-rose-600"
                  >
                    Del
                  </button>
                </div>
              ))}
              {savedDocs.length === 0 && <p className="text-slate-500 py-2">No saved {docTitle.toLowerCase()}s yet.</p>}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #806 Business Expense Record Book
const BusinessExpenseBookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizExpenseRec[]>([]);
  const [suppliers, setSuppliers] = useState<BizSupplierRec[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Operations');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [supplier, setSupplier] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setRows((all.filter((x) => x.kind === 'b9_expense') as unknown as BizExpenseRec[]).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
      setSuppliers(all.filter((x) => x.kind === 'b9_supplier') as unknown as BizSupplierRec[]);
    });
  }, []);

  const filtered = rows.filter((r) => (!fromDate || r.dateYmd >= fromDate) && (!toDate || r.dateYmd <= toDate));
  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((r) => map.set(r.category, (map.get(r.category) || 0) + r.amount));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);
  const totalAmount = filtered.reduce((s, r) => s + r.amount, 0);

  const addExpense = async () => {
    const amt = Number(amount);
    if (!name.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const rec: BizExpenseRec = {
      id: genId('exp'),
      kind: 'b9_expense',
      name: name.trim(),
      category: category.trim() || 'General',
      amount: amt,
      currency,
      dateYmd,
      paymentMethod,
      supplier: supplier.trim(),
      notes: notes.trim(),
      receiptName: receiptName || undefined,
      receiptDataUrl: receiptDataUrl || undefined,
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setName('');
    setAmount('');
    setNotes('');
    setReceiptName('');
    setReceiptDataUrl('');
  };

  const handleReceipt = (file?: File) => {
    if (!file || file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptName(file.name);
      setReceiptDataUrl(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="text-sm font-semibold">Record Business Expense</h3>
            <span className="text-slate-500">Operational Ledger (separate from personal budget tools)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Expense title *" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (e.g. Inventory, Rent)" className={inputCls} />
            <div className="flex gap-1.5">
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-24 h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className={`${inputCls} font-mono`} />
            </div>
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={inputCls}>
              {['Bank Transfer', 'Company Card', 'Cash', 'UPI / Instant', 'Cheque'].map((m) => <option key={m}>{m}</option>)}
            </select>
            <input list="b9-exp-suppliers" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier / Vendor" className={inputCls} />
            <datalist id="b9-exp-suppliers">{suppliers.map((s) => <option key={s.id} value={s.name} />)}</datalist>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className={inputCls} />
            <label className="h-10 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer truncate">
              {receiptName ? `Attached: ${receiptName}` : 'Attach Receipt (≤2MB)'}
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleReceipt(e.target.files?.[0])} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addExpense} className={btnPrimaryCls}>Add Expense Record</button>
            <button
              type="button"
              onClick={() =>
                downloadText(
                  ['Date,Title,Category,Currency,Amount,Method,Supplier,Notes', ...filtered.map((r) => [r.dateYmd, r.name, r.category, r.currency, r.amount, r.paymentMethod, r.supplier, r.notes].map(csvEsc).join(','))].join('\n'),
                  'business-expenses.csv',
                  'text/csv'
                )
              }
              className={btnGhostCls}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="text-slate-500">Total Filtered Expenses ({filtered.length})</div>
            <div className="text-xl font-bold font-mono tabular-nums">{formatMoney(totalAmount, currency)}</div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} title="From date" />
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} title="To date" />
            </div>
            <div className="pt-2 space-y-1 font-mono">
              {categoryTotals.map(([cat, sum]) => (
                <div key={cat} className="flex justify-between"><span>{cat}</span><strong>{formatMoney(sum, currency)}</strong></div>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="p-3">Date</th>
                  <th className="p-3">Expense</th>
                  <th className="p-3">Category / Supplier</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-mono whitespace-nowrap">{r.dateYmd}</td>
                    <td className="p-3 font-medium">
                      {r.name}
                      {r.receiptName && <div className="text-[11px] text-blue-600">{r.receiptName}</div>}
                    </td>
                    <td className="p-3 text-slate-500">{r.category}{r.supplier ? ` · ${r.supplier}` : ''} · {r.paymentMethod}</td>
                    <td className="p-3 text-right font-mono tabular-nums font-semibold">{formatMoney(r.amount, r.currency)}</td>
                    <td className="p-3 text-right">
                      <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-slate-500">No business expenses recorded yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #807 Business Revenue Register
const BusinessRevenueRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizRevenueRec[]>([]);
  const [customers, setCustomers] = useState<BizCustomerRec[]>([]);
  const [customer, setCustomer] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Sales');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [paymentStatus, setPaymentStatus] = useState<BizRevenueRec['paymentStatus']>('Paid');
  const [method, setMethod] = useState('Bank Transfer');
  const [reference, setReference] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setRows((all.filter((x) => x.kind === 'b9_revenue') as unknown as BizRevenueRec[]).sort((a, b) => b.dateYmd.localeCompare(a.dateYmd)));
      setCustomers(all.filter((x) => x.kind === 'b9_customer') as unknown as BizCustomerRec[]);
    });
  }, []);

  const filtered = useMemo(
    () => rows.filter((r) => (!fromDate || r.dateYmd >= fromDate) && (!toDate || r.dateYmd <= toDate)),
    [rows, fromDate, toDate]
  );

  const totalRev = filtered.reduce((s, r) => s + r.amount, 0);
  const paidRev = filtered.filter((r) => r.paymentStatus === 'Paid').reduce((s, r) => s + r.amount, 0);
  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((r) => map.set(r.category, (map.get(r.category) || 0) + r.amount));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const addRevenue = async () => {
    const amt = Number(amount);
    if (!description.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const rec: BizRevenueRec = {
      id: genId('rev'),
      kind: 'b9_revenue',
      customer: customer.trim() || 'Walk-in / General',
      description: description.trim(),
      category: category.trim() || 'Sales',
      dateYmd,
      amount: amt,
      currency,
      paymentStatus,
      method,
      reference: reference.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setDescription('');
    setAmount('');
    setReference('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Filtered Revenue ({filtered.length})</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatMoney(totalRev, currency)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Collected (Paid)</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 mt-1">{formatMoney(paidRev, currency)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="text-slate-500">Filter Date Range</div>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputCls} title="From date" />
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputCls} title="To date" />
            </div>
          </div>
        </div>

        {categoryTotals.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-4 font-mono">
            {categoryTotals.map(([cat, sum]) => (
              <div key={cat}><span className="text-slate-500 font-sans">{cat}:</span> <strong>{formatMoney(sum, currency)}</strong></div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input list="b9-rev-cust" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer" className={inputCls} />
            <datalist id="b9-rev-cust">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description *" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className={inputCls} />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <div className="flex gap-1.5">
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-24 h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount *" className={`${inputCls} font-mono`} />
            </div>
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as BizRevenueRec['paymentStatus'])} className={inputCls}>
              <option value="Paid">Paid</option><option value="Partial">Partial</option><option value="Pending">Pending</option>
            </select>
            <input value={method} onChange={(e) => setMethod(e.target.value)} placeholder="Method" className={inputCls} />
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Invoice / Receipt Ref #" className={`${inputCls} font-mono`} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={addRevenue} className={btnPrimaryCls}>Add Revenue Entry</button>
            <button
              type="button"
              onClick={() => downloadText(['Date,Customer,Description,Category,Currency,Amount,Status,Method,Ref', ...filtered.map((r) => [r.dateYmd, r.customer, r.description, r.category, r.currency, r.amount, r.paymentStatus, r.method, r.reference].map(csvEsc).join(','))].join('\n'), 'business-revenue.csv', 'text/csv')}
              className={btnGhostCls}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="p-3">Date</th><th className="p-3">Customer</th><th className="p-3">Description</th><th className="p-3">Status</th><th className="p-3 text-right">Amount</th><th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td className="p-3 font-mono">{r.dateYmd}</td>
                  <td className="p-3 font-medium">{r.customer}</td>
                  <td className="p-3">{r.description} <span className="text-slate-500">· {r.category}{r.reference ? ` · #${r.reference}` : ''}</span></td>
                  <td className="p-3 font-mono">{r.paymentStatus}</td>
                  <td className="p-3 text-right font-mono tabular-nums font-semibold">{formatMoney(r.amount, r.currency)}</td>
                  <td className="p-3 text-right"><button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No revenue entries match this date range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// Shared Ledger Tracker for #808 Accounts Receivable & #809 Accounts Payable
const LedgerAccountTrackerTool: React.FC<ToolComponentProps & {kind: 'b9_ar' | 'b9_ap'}> = ({tool, onBack, onSelectSuite, kind}) => {
  const isAr = kind === 'b9_ar';
  const [rows, setRows] = useState<BizLedgerAccountRec[]>([]);
  const [partyName, setPartyName] = useState('');
  const [docRef, setDocRef] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [dueDateYmd, setDueDateYmd] = useState(todayYmd());
  const [notes, setNotes] = useState('');
  const [payInput, setPayInput] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<BizLedgerAccountRec>('business').then((all) => {
      setRows(all.filter((x) => x.kind === kind).sort((a, b) => a.dueDateYmd.localeCompare(b.dueDateYmd)));
    });
  }, [kind]);

  const addAccount = async () => {
    const amt = Number(totalAmount);
    if (!partyName.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const rec: BizLedgerAccountRec = {
      id: genId(isAr ? 'ar' : 'ap'),
      kind,
      partyName: partyName.trim(),
      docRef: docRef.trim(),
      totalAmount: amt,
      currency,
      dueDateYmd,
      payments: [],
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setPartyName('');
    setDocRef('');
    setTotalAmount('');
    setNotes('');
  };

  const recordPayment = async (rec: BizLedgerAccountRec) => {
    const val = Number(payInput[rec.id]);
    if (!Number.isFinite(val) || val <= 0) return;
    const updated: BizLedgerAccountRec = {
      ...rec,
      payments: [...rec.payments, {id: genId('pay'), amount: val, dateYmd: todayYmd()}],
      updatedAt: Date.now(),
    };
    await dbPut('business', updated);
    setRows((p) => p.map((x) => (x.id === rec.id ? updated : x)));
    setPayInput((p) => ({...p, [rec.id]: ''}));
  };

  const summary = useMemo(() => {
    let outstanding = 0;
    let overdueCount = 0;
    let dueSoonCount = 0;
    const today = todayYmd();
    rows.forEach((r) => {
      const bal = calcPaymentBalance(r.totalAmount, r.payments, r.dueDateYmd);
      outstanding += bal.remainingBalance;
      if (bal.status === 'Overdue') overdueCount++;
      else if (bal.remainingBalance > 0 && r.dueDateYmd >= today) {
        const diffDays = Math.ceil((new Date(`${r.dueDateYmd}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);
        if (diffDays <= 7) dueSoonCount++;
      }
    });
    return {outstanding, overdueCount, dueSoonCount};
  }, [rows]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Total Remaining {isAr ? 'Receivable' : 'Payable'}</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">{formatMoney(summary.outstanding, currency)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Overdue / Due ≤ 7 Days</div>
            <div className="text-xl font-bold font-mono tabular-nums mt-1">
              <span className="text-rose-600">{summary.overdueCount}</span>{' '}
              <span className="text-sm font-normal text-amber-600">/ {summary.dueSoonCount} upcoming</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-end">
            <button
              type="button"
              onClick={() =>
                downloadText(
                  ['Party,Ref,Total,Paid,Remaining,DueDate,Status', ...rows.map((r) => {
                    const b = calcPaymentBalance(r.totalAmount, r.payments, r.dueDateYmd);
                    return [r.partyName, r.docRef, r.totalAmount, b.totalPaid, b.remainingBalance, r.dueDateYmd, b.status].map(csvEsc).join(',');
                  })].join('\n'),
                  `${isAr ? 'accounts-receivable' : 'accounts-payable'}.csv`,
                  'text/csv'
                )
              }
              className={btnGhostCls}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input value={partyName} onChange={(e) => setPartyName(e.target.value)} placeholder={isAr ? 'Customer Name *' : 'Supplier Name *'} className={inputCls} />
            <input value={docRef} onChange={(e) => setDocRef(e.target.value)} placeholder={isAr ? 'Invoice Ref #' : 'Bill Ref #'} className={`${inputCls} font-mono`} />
            <div className="flex gap-1.5">
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-20 h-10 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <input type="number" step="0.01" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} placeholder="Amount *" className={`${inputCls} font-mono`} />
            </div>
            <input type="date" value={dueDateYmd} onChange={(e) => setDueDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <button type="button" onClick={addAccount} className={btnPrimaryCls}>Add {isAr ? 'Receivable' : 'Payable'}</button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" className={inputCls} />
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => {
            const bal = calcPaymentBalance(r.totalAmount, r.payments, r.dueDateYmd);
            return (
              <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-semibold text-sm">{r.partyName} {r.docRef ? `· #${r.docRef}` : ''}</div>
                  <div className="font-mono text-slate-500">
                    Total {formatMoney(r.totalAmount, r.currency)} · Paid {formatMoney(bal.totalPaid, r.currency)} · Remaining <strong>{formatMoney(bal.remainingBalance, r.currency)}</strong> · Due {r.dueDateYmd} ·{' '}
                    <span className={bal.status === 'Overdue' ? 'text-rose-600 font-bold' : bal.status === 'Paid' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                      {bal.status}{bal.daysOverdue > 0 ? ` (${bal.daysOverdue}d)` : ''}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {bal.remainingBalance > 0 && (
                    <>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Partial pay"
                        value={payInput[r.id] || ''}
                        onChange={(e) => setPayInput((p) => ({...p, [r.id]: e.target.value}))}
                        className="w-28 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                      <button type="button" onClick={() => recordPayment(r)} className="h-9 px-3 rounded bg-emerald-600 text-white font-semibold">+ Payment</button>
                    </>
                  )}
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
            );
          })}
          {rows.length === 0 && <div className="p-6 text-center text-slate-500">No entries recorded yet.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #810 Customer Database
const CustomerDatabaseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizCustomerRec[]>([]);
  const [search, setSearch] = useState('');
  const [editId, setEditId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState<BizCustomerRec['customerType']>('Retail');
  const [tags, setTags] = useState('');
  const [customFields, setCustomFields] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<BizCustomerRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_customer').sort((a, b) => a.name.localeCompare(b.name))));
  }, []);

  const dupWarnings = useMemo(() => {
    const warns: string[] = [];
    const eMap = new Map<string, number>();
    const pMap = new Map<string, number>();
    rows.forEach((r) => {
      if (r.email.trim()) eMap.set(r.email.trim().toLowerCase(), (eMap.get(r.email.trim().toLowerCase()) || 0) + 1);
      if (r.phone.trim()) pMap.set(r.phone.replace(/\D/g, ''), (pMap.get(r.phone.replace(/\D/g, '')) || 0) + 1);
    });
    eMap.forEach((c, k) => { if (c > 1) warns.push(`Duplicate email: ${k} (${c})`); });
    pMap.forEach((c, k) => { if (k && c > 1) warns.push(`Duplicate phone: ${k} (${c})`); });
    return warns;
  }, [rows]);

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.phone.includes(q) || r.tags.toLowerCase().includes(q);
  });

  const resetForm = () => {
    setEditId('');
    setName(''); setPhone(''); setEmail(''); setAddress(''); setTags(''); setCustomFields(''); setNotes('');
  };

  const addCustomer = async () => {
    if (!name.trim()) return;
    const id = editId || genId('cust');
    const rec: BizCustomerRec = {
      id,
      kind: 'b9_customer',
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      customerType,
      tags: tags.trim(),
      customFields: customFields.trim(),
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p.filter((x) => x.id !== id)].sort((a, b) => a.name.localeCompare(b.name)));
    resetForm();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {dupWarnings.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
            <strong>Duplicate Contact Notice:</strong> {dupWarnings.join(' · ')}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer / Company Name *" className={inputCls} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className={inputCls} />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} />
            <select value={customerType} onChange={(e) => setCustomerType(e.target.value as BizCustomerRec['customerType'])} className={inputCls}>
              <option>Retail</option><option>Wholesale</option><option>Corporate</option><option>Individual</option>
            </select>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className={`${inputCls} sm:col-span-2`} />
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags (comma-separated)" className={inputCls} />
            <input value={customFields} onChange={(e) => setCustomFields(e.target.value)} placeholder="Custom fields (e.g. Tax ID: ...)" className={inputCls} />
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className={inputCls} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addCustomer} className={btnPrimaryCls}>{editId ? 'Update Customer' : 'Add Customer'}</button>
            {editId && <button type="button" onClick={resetForm} className={btnGhostCls}>Cancel Edit</button>}
            <button type="button" onClick={() => downloadText(JSON.stringify(rows, null, 2), 'customers.json', 'application/json')} className={btnGhostCls}>Export JSON</button>
            <button type="button" onClick={() => downloadText(['Name,Type,Phone,Email,Address,Tags,Notes', ...rows.map((r) => [r.name, r.customerType, r.phone, r.email, r.address, r.tags, r.notes].map(csvEsc).join(','))].join('\n'), 'customers.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Import JSON
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const arr = JSON.parse(await f.text()) as Partial<BizCustomerRec>[];
                    if (Array.isArray(arr)) {
                      for (const it of arr) {
                        if (it.name) {
                          const rec: BizCustomerRec = {id: genId('cust'), kind: 'b9_customer', name: String(it.name), phone: String(it.phone || ''), email: String(it.email || ''), address: String(it.address || ''), customerType: (it.customerType as BizCustomerRec['customerType']) || 'Retail', tags: String(it.tags || ''), customFields: String(it.customFields || ''), notes: String(it.notes || ''), updatedAt: Date.now()};
                          await dbPut('business', rec);
                        }
                      }
                      const all = await dbGetAll<BizCustomerRec>('business');
                      setRows(all.filter((x) => x.kind === 'b9_customer'));
                    }
                  } catch { /* ignore invalid JSON */ }
                }}
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customers by name, email, phone, or tag..." className={inputCls} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => (
              <div key={r.id} className="py-3 flex justify-between items-start gap-3">
                <div>
                  <div className="font-semibold text-sm">{r.name} <span className="text-xs font-normal text-slate-500">· {r.customerType}</span></div>
                  <div className="text-slate-500 font-mono">{r.phone || '-'} · {r.email || '-'} · {r.address || '-'}</div>
                  {(r.tags || r.customFields || r.notes) && <div className="text-slate-500 mt-0.5">{r.tags} {r.customFields ? `| ${r.customFields}` : ''} {r.notes ? `| ${r.notes}` : ''}</div>}
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(r.id);
                      setName(r.name);
                      setPhone(r.phone);
                      setEmail(r.email);
                      setAddress(r.address);
                      setCustomerType(r.customerType);
                      setTags(r.tags);
                      setCustomFields(r.customFields);
                      setNotes(r.notes);
                    }}
                    className="text-blue-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-slate-500 py-3">No matching customers.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #811 Supplier Database
const SupplierDatabaseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizSupplierRec[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({name: '', contactPerson: '', phone: '', email: '', address: '', suppliedItems: '', paymentTerms: 'Net 30', notes: ''});

  useEffect(() => {
    dbGetAll<BizSupplierRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_supplier').sort((a, b) => a.name.localeCompare(b.name))));
  }, []);

  const addSupplier = async () => {
    if (!form.name.trim()) return;
    const rec: BizSupplierRec = {id: genId('sup'), kind: 'b9_supplier', ...form, name: form.name.trim(), updatedAt: Date.now()};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setForm({name: '', contactPerson: '', phone: '', email: '', address: '', suppliedItems: '', paymentTerms: 'Net 30', notes: ''});
  };

  const filtered = rows.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()) || r.suppliedItems.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Supplier Name *" className={inputCls} />
            <input value={form.contactPerson} onChange={(e) => setForm({...form, contactPerson: e.target.value})} placeholder="Contact Person" className={inputCls} />
            <input value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} placeholder="Phone" className={inputCls} />
            <input value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} placeholder="Email" className={inputCls} />
            <input value={form.address} onChange={(e) => setForm({...form, address: e.target.value})} placeholder="Address" className={inputCls} />
            <input value={form.suppliedItems} onChange={(e) => setForm({...form, suppliedItems: e.target.value})} placeholder="Supplied Products / Services" className={`${inputCls} sm:col-span-2`} />
            <input value={form.paymentTerms} onChange={(e) => setForm({...form, paymentTerms: e.target.value})} placeholder="Payment Terms" className={inputCls} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={addSupplier} className={btnPrimaryCls}>Add Supplier</button>
            <button type="button" onClick={() => downloadText(['Name,Contact,Phone,Email,Supplied,Terms', ...rows.map((r) => [r.name, r.contactPerson, r.phone, r.email, r.suppliedItems, r.paymentTerms].map(csvEsc).join(','))].join('\n'), 'suppliers.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search suppliers or supplied items..." className={inputCls} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => (
              <div key={r.id} className="py-3 flex justify-between items-start gap-3">
                <div>
                  <div className="font-semibold text-sm">{r.name} <span className="font-normal text-slate-500">· {r.paymentTerms}</span></div>
                  <div className="text-slate-500 font-mono">{r.contactPerson || '-'} · {r.phone || '-'} · {r.email || '-'}</div>
                  {r.suppliedItems && <div className="text-slate-600 dark:text-slate-300 mt-0.5">Supplies: {r.suppliedItems}</div>}
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-slate-500 py-3">No suppliers recorded yet.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #812 Product Catalogue Manager
const ProductCatalogueManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizProductRec[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({sku: '', name: '', description: '', category: 'General', sellingPrice: '', costPrice: '', unit: 'pcs', imageDataUrl: ''});

  useEffect(() => {
    dbGetAll<BizProductRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_product').sort((a, b) => a.name.localeCompare(b.name))));
  }, []);

  const addProduct = async () => {
    if (!form.name.trim()) return;
    const rec: BizProductRec = {
      id: genId('prod'),
      kind: 'b9_product',
      sku: form.sku.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim() || 'General',
      sellingPrice: Number(form.sellingPrice) || 0,
      costPrice: Number(form.costPrice) || 0,
      unit: form.unit.trim() || 'pcs',
      imageDataUrl: form.imageDataUrl || undefined,
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setForm({sku: '', name: '', description: '', category: 'General', sellingPrice: '', costPrice: '', unit: 'pcs', imageDataUrl: ''});
  };

  const filtered = rows.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()) || r.sku.toLowerCase().includes(search.toLowerCase()) || r.category.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={form.sku} onChange={(e) => setForm({...form, sku: e.target.value})} placeholder="SKU / Code" className={`${inputCls} font-mono`} />
            <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Product Name *" className={inputCls} />
            <input value={form.category} onChange={(e) => setForm({...form, category: e.target.value})} placeholder="Category" className={inputCls} />
            <input value={form.unit} onChange={(e) => setForm({...form, unit: e.target.value})} placeholder="Unit (pcs, kg, box)" className={inputCls} />
            <input type="number" step="0.01" value={form.sellingPrice} onChange={(e) => setForm({...form, sellingPrice: e.target.value})} placeholder="Selling Price" className={`${inputCls} font-mono`} />
            <input type="number" step="0.01" value={form.costPrice} onChange={(e) => setForm({...form, costPrice: e.target.value})} placeholder="Cost Price" className={`${inputCls} font-mono`} />
            <input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Short Description" className={inputCls} />
            <label className="h-10 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer truncate">
              {form.imageDataUrl ? 'Image Attached' : 'Product Photo (≤1MB)'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f || f.size > 1024 * 1024) return;
                  const rd = new FileReader();
                  rd.onload = () => setForm((p) => ({...p, imageDataUrl: typeof rd.result === 'string' ? rd.result : ''}));
                  rd.readAsDataURL(f);
                }}
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={addProduct} className={btnPrimaryCls}>Add Product</button>
            <button type="button" onClick={() => downloadText(['SKU,Name,Category,Unit,SellingPrice,CostPrice,Description', ...rows.map((r) => [r.sku, r.name, r.category, r.unit, r.sellingPrice, r.costPrice, r.description].map(csvEsc).join(','))].join('\n'), 'product-catalogue.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter products by SKU, name, or category..." className={inputCls} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => (
              <div key={r.id} className="py-3 flex justify-between items-center gap-3">
                <div className="flex items-center gap-3">
                  {r.imageDataUrl && <img src={r.imageDataUrl} alt={r.name} className="w-10 h-10 object-cover rounded border border-slate-200" />}
                  <div>
                    <div className="font-semibold text-sm">{r.sku ? `[${r.sku}] ` : ''}{r.name} <span className="font-normal text-slate-500">· {r.category}</span></div>
                    <div className="font-mono text-slate-500">Sell: {r.sellingPrice.toFixed(2)} / {r.unit} · Cost: {r.costPrice.toFixed(2)}</div>
                  </div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-slate-500 py-3">No products in catalogue yet.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #813 Service Catalogue Manager
const ServiceCatalogueManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizServiceRec[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({name: '', description: '', category: 'Consulting', duration: '1 hour', basePrice: '', customPricingNote: '', terms: ''});

  useEffect(() => {
    dbGetAll<BizServiceRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_service').sort((a, b) => a.name.localeCompare(b.name))));
  }, []);

  const addService = async () => {
    if (!form.name.trim()) return;
    const rec: BizServiceRec = {
      id: genId('srv'),
      kind: 'b9_service',
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category.trim() || 'Service',
      duration: form.duration.trim(),
      basePrice: Number(form.basePrice) || 0,
      customPricingNote: form.customPricingNote.trim(),
      terms: form.terms.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setForm({name: '', description: '', category: 'Consulting', duration: '1 hour', basePrice: '', customPricingNote: '', terms: ''});
  };

  const filtered = rows.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()) || r.category.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Service Name *" className={inputCls} />
            <input value={form.category} onChange={(e) => setForm({...form, category: e.target.value})} placeholder="Category" className={inputCls} />
            <input value={form.duration} onChange={(e) => setForm({...form, duration: e.target.value})} placeholder="Estimated Duration" className={inputCls} />
            <input type="number" step="0.01" value={form.basePrice} onChange={(e) => setForm({...form, basePrice: e.target.value})} placeholder="Base Price" className={`${inputCls} font-mono`} />
            <input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Description" className={`${inputCls} sm:col-span-2`} />
            <input value={form.customPricingNote} onChange={(e) => setForm({...form, customPricingNote: e.target.value})} placeholder="Custom Pricing Notes" className={inputCls} />
            <input value={form.terms} onChange={(e) => setForm({...form, terms: e.target.value})} placeholder="Delivery Terms" className={inputCls} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={addService} className={btnPrimaryCls}>Add Service</button>
            <button type="button" onClick={() => downloadText(['Name,Category,Duration,BasePrice,CustomPricing,Terms,Description', ...rows.map((r) => [r.name, r.category, r.duration, r.basePrice, r.customPricingNote, r.terms, r.description].map(csvEsc).join(','))].join('\n'), 'service-catalogue.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter services..." className={inputCls} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => (
              <div key={r.id} className="py-3 flex justify-between items-start gap-3">
                <div>
                  <div className="font-semibold text-sm">{r.name} <span className="font-normal text-slate-500">· {r.category} · {r.duration}</span></div>
                  <div className="font-mono text-slate-500">Base Price: {r.basePrice.toFixed(2)} {r.customPricingNote ? `· ${r.customPricingNote}` : ''}</div>
                  {r.terms && <div className="text-slate-500 mt-0.5">Terms: {r.terms}</div>}
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            ))}
            {filtered.length === 0 && <p className="text-slate-500 py-3">No services saved yet.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09BizPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-801': return <BusinessProfileBuilderTool {...props} />;
    case 'b9-802': return <CommercialDocumentBuilder {...props} docKind="b9_invoice" />;
    case 'b9-803': return <CommercialDocumentBuilder {...props} docKind="b9_quotation" />;
    case 'b9-804': return <CommercialDocumentBuilder {...props} docKind="b9_po" />;
    case 'b9-805': return <CommercialDocumentBuilder {...props} docKind="b9_delivery_note" />;
    case 'b9-806': return <BusinessExpenseBookTool {...props} />;
    case 'b9-807': return <BusinessRevenueRegisterTool {...props} />;
    case 'b9-808': return <LedgerAccountTrackerTool {...props} kind="b9_ar" />;
    case 'b9-809': return <LedgerAccountTrackerTool {...props} kind="b9_ap" />;
    case 'b9-810': return <CustomerDatabaseTool {...props} />;
    case 'b9-811': return <SupplierDatabaseTool {...props} />;
    case 'b9-812': return <ProductCatalogueManagerTool {...props} />;
    case 'b9-813': return <ServiceCatalogueManagerTool {...props} />;
    default: return null;
  }
}
