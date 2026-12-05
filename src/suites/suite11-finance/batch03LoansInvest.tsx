import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildRepaymentSchedule,
  calcCompoundInterest,
  calcDownPayment,
  calcLoanAffordability,
  calcLoanEmi,
  calcLumpSum,
  calcMortgage,
  calcRecurringDeposit,
  calcSavingsGoal,
  calcSimpleInterest,
  calcSipReturn,
  calcInflation,
  type CompoundFreq,
} from './financeEngines';

const safeCalc = <T,>(fn: () => T): {ok: true; data: T} | {ok: false; error: string} => {
  try {
    return {ok: true, data: fn()};
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid input.'};
  }
};

// 281. Simple Interest Calculator
export const B3SimpleInterestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('6.5');
  const [duration, setDuration] = useState('3');
  const [unit, setUnit] = useState<'years' | 'months' | 'days'>('years');

  const res = useMemo(() => safeCalc(() => calcSimpleInterest({principal, annualRatePct: rate, duration, unit})), [principal, rate, duration, unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Interest: ${res.data.interest} | Total: ${res.data.totalAmount}` : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration<input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="years">Years</option>
              <option value="months">Months (/12)</option>
              <option value="days">Days (/365)</option>
            </select>
          </label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Simple Interest</div><div className="text-lg font-bold">{res.data.interest}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Amount</div><div className="text-lg font-bold text-emerald-600">{res.data.totalAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Time (Years)</div><div className="text-lg font-bold">{res.data.timeInYears}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 282. Compound Interest Calculator
export const B3CompoundInterestTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('8');
  const [years, setYears] = useState('10');
  const [frequency, setFrequency] = useState<CompoundFreq>('monthly');

  const res = useMemo(() => safeCalc(() => calcCompoundInterest({principal, annualRatePct: rate, years, frequency})), [principal, rate, years, frequency]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.finalAmount : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Nominal Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Years<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Compounding
            <select value={frequency} onChange={(e) => setFrequency(e.target.value as CompoundFreq)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="daily">Daily (365)</option>
              <option value="weekly">Weekly (52)</option>
              <option value="monthly">Monthly (12)</option>
              <option value="quarterly">Quarterly (4)</option>
              <option value="half-yearly">Half-Yearly (2)</option>
              <option value="annually">Annually (1)</option>
            </select>
          </label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Final Amount</div><div className="text-lg font-bold text-emerald-600">{res.data.finalAmount}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Interest Earned</div><div className="text-lg font-bold">{res.data.totalInterest}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Effective APY</div><div className="text-lg font-bold">{res.data.effectiveAprPct}%</div></div>
            </div>
            {res.data.yearlyRows.length > 0 && (
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold">Year-by-Year Growth</span>
                  <button
                    type="button"
                    onClick={() => downloadText(['Year,Balance,InterestEarned', ...res.data.yearlyRows.map((r) => `${r.year},${r.balance},${r.interestEarned}`)].join('\n'), 'compound-growth.csv', 'text/csv')}
                    className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                  >
                    Export CSV
                  </button>
                </div>
                <div className="max-h-56 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg font-mono">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 dark:bg-slate-950"><tr><th className="p-2">Year</th><th className="p-2">Balance</th><th className="p-2">Interest Earned</th></tr></thead>
                    <tbody>
                      {res.data.yearlyRows.map((r) => (
                        <tr key={r.year} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2">{r.year}</td><td className="p-2">{r.balance}</td><td className="p-2">{r.interestEarned}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// 283. Loan EMI Calculator
export const B3LoanEmiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState('50000');
  const [rate, setRate] = useState('7.5');
  const [months, setMonths] = useState('60');

  const res = useMemo(() => safeCalc(() => calcLoanEmi({principal, annualRatePct: rate, months})), [principal, rate, months]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Monthly EMI: ${res.data.emi}` : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Loan Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (% — 0 allowed)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tenure (Months)<input type="number" value={months} onChange={(e) => setMonths(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Monthly EMI</div><div className="text-xl font-bold text-blue-600">{res.data.emi}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Interest</div><div className="text-xl font-bold">{res.data.totalInterest}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Repayment</div><div className="text-xl font-bold">{res.data.totalPayment}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 284. Loan Repayment Schedule
export const B3RepaymentScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [principal, setPrincipal] = useState('120000');
  const [rate, setRate] = useState('6.8');
  const [years, setYears] = useState('10');
  const [frequency, setFrequency] = useState<'monthly' | 'bi-weekly' | 'weekly'>('monthly');

  const res = useMemo(() => safeCalc(() => buildRepaymentSchedule({principal, annualRatePct: rate, years, frequency})), [principal, rate, years, frequency]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Principal<input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tenure (Years)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Frequency
            <select value={frequency} onChange={(e) => setFrequency(e.target.value as typeof frequency)} className="w-full h-10 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="monthly">Monthly (12/yr)</option>
              <option value="bi-weekly">Bi-Weekly (26/yr)</option>
              <option value="weekly">Weekly (52/yr)</option>
            </select>
          </label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Periodic Payment</div><div className="text-lg font-bold">{res.data.periodicPayment}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Interest</div><div className="text-lg font-bold">{res.data.totalInterest}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Payment</div><div className="text-lg font-bold">{res.data.totalPayment}</div></div>
            </div>
            <button
              type="button"
              onClick={() => downloadText(['Period,Payment,Principal,Interest,Balance', ...res.data.rows.map((r) => `${r.period},${r.payment},${r.principal},${r.interest},${r.balance}`)].join('\n'), 'repayment-schedule.csv', 'text/csv')}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Export Schedule CSV ({res.data.rows.length} rows)
            </button>
            <div className="max-h-64 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg font-mono">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0">
                  <tr><th className="p-2">#</th><th className="p-2">Payment</th><th className="p-2">Principal</th><th className="p-2">Interest</th><th className="p-2">Balance</th></tr>
                </thead>
                <tbody>
                  {res.data.rows.slice(0, 200).map((r) => (
                    <tr key={r.period} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="p-2">{r.period}</td><td className="p-2">{r.payment}</td><td className="p-2">{r.principal}</td><td className="p-2">{r.interest}</td><td className="p-2">{r.balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// 285. Loan Affordability Calculator
export const B3LoanAffordabilityTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [monthlyIncome, setMonthlyIncome] = useState('7500');
  const [monthlyObligations, setMonthlyObligations] = useState('800');
  const [maxDtiPct, setMaxDtiPct] = useState('36');
  const [rate, setRate] = useState('6.5');
  const [years, setYears] = useState('30');
  const [proposedEmi, setProposedEmi] = useState('1650');
  const [thresholdPct, setThresholdPct] = useState('28');

  const res = useMemo(
    () =>
      safeCalc(() =>
        calcLoanAffordability({
          monthlyIncome,
          monthlyObligations,
          maxDtiPct,
          annualRatePct: rate,
          tenureYears: years,
          proposedMonthlyEmi: proposedEmi,
          affordabilityThresholdPct: thresholdPct,
        })
      ),
    [monthlyIncome, monthlyObligations, maxDtiPct, rate, years, proposedEmi, thresholdPct]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={
        res.ok
          ? `Max EMI: ${res.data.maxMonthlyEmi} | Max Loan: ${res.data.estimatedMaxLoan} | Ratio: ${res.data.emiToIncomePct}% (${res.data.affordabilityStatus})`
          : ''
      }
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <label>Monthly Income<input type="number" value={monthlyIncome} onChange={(e) => setMonthlyIncome(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Monthly Debts<input type="number" value={monthlyObligations} onChange={(e) => setMonthlyObligations(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Max DTI (%)<input type="number" value={maxDtiPct} onChange={(e) => setMaxDtiPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tenure (Years)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Proposed EMI<input type="number" value={proposedEmi} onChange={(e) => setProposedEmi(e.target.value)} placeholder="Optional" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Threshold (%)<input type="number" value={thresholdPct} onChange={(e) => setThresholdPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Max Monthly EMI</div><div className="text-lg font-bold">{res.data.maxMonthlyEmi}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Max Borrowing Capacity</div><div className="text-lg font-bold text-emerald-600">{res.data.estimatedMaxLoan}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">EMI-to-Income Ratio</div><div className="text-lg font-bold">{res.data.emiToIncomePct}%</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Remaining Income</div><div className="text-lg font-bold">{res.data.remainingMonthlyIncome}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Indicative Result</div>
              <div className={`text-lg font-bold ${res.data.affordabilityStatus === 'Within Limit' ? 'text-emerald-600' : 'text-rose-600'}`}>{res.data.affordabilityStatus}</div>
            </div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">Illustrative DTI-based estimate only; actual lender underwriting depends on credit score, income stability, collateral, and taxes/insurance.</p>
      </div>
    </ToolShell>
  );
};

// 286. Mortgage Calculator
export const B3MortgageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [homePrice, setHomePrice] = useState('450000');
  const [downPayment, setDownPayment] = useState('90000');
  const [rate, setRate] = useState('6.25');
  const [years, setYears] = useState('30');
  const [propTax, setPropTax] = useState('4800');
  const [insurance, setInsurance] = useState('1500');
  const [hoa, setHoa] = useState('120');

  const res = useMemo(() => safeCalc(() => calcMortgage({homePrice, downPayment, annualRatePct: rate, years, annualPropertyTax: propTax, annualInsurance: insurance, monthlyHoa: hoa})), [homePrice, downPayment, rate, years, propTax, insurance, hoa]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Total Monthly Mortgage: ${res.data.totalMonthlyPayment}` : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Home Price<input type="number" value={homePrice} onChange={(e) => setHomePrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Down Payment<input type="number" value={downPayment} onChange={(e) => setDownPayment(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Interest Rate (%)<input type="number" step="0.05" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Term (Years)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Property Tax<input type="number" value={propTax} onChange={(e) => setPropTax(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Insurance<input type="number" value={insurance} onChange={(e) => setInsurance(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Monthly HOA<input type="number" value={hoa} onChange={(e) => setHoa(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? (
          <p className="text-rose-600">{res.error}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Loan Amount</div><div className="text-base font-bold">{res.data.loanAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Monthly P&amp;I</div><div className="text-base font-bold">{res.data.monthlyPI}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Tax + Ins + HOA/mo</div><div className="text-base font-bold">{res.data.monthlyTaxInsHoa}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Monthly PITI</div><div className="text-base font-bold text-blue-600">{res.data.totalMonthlyPayment}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 287. Down Payment Calculator
export const B3DownPaymentTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [price, setPrice] = useState('350000');
  const [pct, setPct] = useState('20');
  const res = useMemo(() => safeCalc(() => calcDownPayment(price, pct)), [price, pct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? `Down Payment: ${res.data.downAmount} | Loan: ${res.data.loanBalance}` : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Asset / Home Price<input type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Down Payment (%)<input type="number" step="0.5" value={pct} onChange={(e) => setPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Down Payment Required</div><div className="text-xl font-bold text-blue-600">{res.data.downAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Financed Loan Balance</div><div className="text-xl font-bold">{res.data.loanBalance}</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 288. Savings Goal Calculator
export const B3SavingsGoalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [target, setTarget] = useState('25000');
  const [current, setCurrent] = useState('4000');
  const [monthlyDeposit, setMonthlyDeposit] = useState('500');
  const [rate, setRate] = useState('4.5');

  const res = useMemo(() => safeCalc(() => calcSavingsGoal({target, current, monthlyDeposit, annualRatePct: rate})), [target, current, monthlyDeposit, rate]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      copyText={
        res.ok
          ? `Remaining: ${res.data.remainingAmount} | Time: ${res.data.yearsText} | Contributions: ${res.data.totalContributed} | Interest: ${res.data.interestEarned}`
          : ''
      }
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Target Goal<input type="number" value={target} onChange={(e) => setTarget(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Current Savings<input type="number" value={current} onChange={(e) => setCurrent(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Monthly Deposit<input type="number" value={monthlyDeposit} onChange={(e) => setMonthlyDeposit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Assumed Annual Return (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Remaining Amount</div><div className="text-lg font-bold text-blue-600">{res.data.remainingAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Time to Reach Goal</div><div className="text-lg font-bold text-emerald-600">{res.data.yearsText}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Additional Contributions</div><div className="text-lg font-bold">{res.data.totalContributed}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Assumed Interest Earned</div><div className="text-lg font-bold">{res.data.interestEarned}</div></div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">Mathematical projection assuming constant monthly end-of-period deposits and steady compounding.</p>
      </div>
    </ToolShell>
  );
};

// 289. Recurring Deposit Calculator
export const B3RecurringDepositTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [depositAmount, setDepositAmount] = useState('250');
  const [rate, setRate] = useState('6.75');
  const [months, setMonths] = useState('36');
  const [frequency, setFrequency] = useState<'monthly' | 'quarterly'>('monthly');

  const res = useMemo(() => safeCalc(() => calcRecurringDeposit({depositAmount, annualRatePct: rate, months, frequency})), [depositAmount, rate, months, frequency]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.maturityValue : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Installment Amount<input type="number" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Rate (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (Months)<input type="number" value={months} onChange={(e) => setMonths(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Deposit Frequency
            <select value={frequency} onChange={(e) => setFrequency(e.target.value as typeof frequency)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
            </select>
          </label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Deposited</div><div className="text-lg font-bold">{res.data.totalDeposited}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Estimated Interest</div><div className="text-lg font-bold">{res.data.interestEarned}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Maturity Value</div><div className="text-lg font-bold text-emerald-600">{res.data.maturityValue}</div></div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">Modelled with monthly compounding at annual rate ÷ 12. Individual bank RD products may compound quarterly — verify with your institution.</p>
      </div>
    </ToolShell>
  );
};

// 290. SIP Return Calculator
export const B3SipReturnTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [monthlyInvestment, setMonthlyInvestment] = useState('500');
  const [annualReturnPct, setAnnualReturnPct] = useState('12');
  const [years, setYears] = useState('15');

  const res = useMemo(() => safeCalc(() => calcSipReturn({monthlyInvestment, annualReturnPct, years})), [monthlyInvestment, annualReturnPct, years]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.futureValue : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Monthly SIP Amount<input type="number" value={monthlyInvestment} onChange={(e) => setMonthlyInvestment(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Expected Annual Return (%)<input type="number" step="0.5" value={annualReturnPct} onChange={(e) => setAnnualReturnPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Duration (Years)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Invested</div><div className="text-lg font-bold">{res.data.investedAmount}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Hypothetical Gain</div><div className="text-lg font-bold">{res.data.estimatedGain}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Projected Future Value</div><div className="text-lg font-bold text-emerald-600">{res.data.futureValue}</div></div>
          </div>
        )}
        <p className="text-[11px] text-slate-500">Hypothetical mathematical illustration only — market investments fluctuate and returns are never guaranteed.</p>
      </div>
    </ToolShell>
  );
};

// 291. Lump Sum Investment Calculator
export const B3LumpSumTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [initialAmount, setInitialAmount] = useState('25000');
  const [annualReturnPct, setAnnualReturnPct] = useState('10');
  const [years, setYears] = useState('10');

  const res = useMemo(() => safeCalc(() => calcLumpSum({initialAmount, annualReturnPct, years})), [initialAmount, annualReturnPct, years]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={res.ok ? res.data.futureValue : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Initial Lump Sum<input type="number" value={initialAmount} onChange={(e) => setInitialAmount(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Assumed Annual Return (%)<input type="number" step="0.5" value={annualReturnPct} onChange={(e) => setAnnualReturnPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Horizon (Years)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Initial Principal</div><div className="text-lg font-bold">{res.data.initialAmount}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Total Gain</div><div className="text-lg font-bold">{res.data.totalGain}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Future Value</div><div className="text-lg font-bold text-emerald-600">{res.data.futureValue}</div></div>
            </div>
            {res.data.rows.length > 0 && (
              <div className="max-h-52 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg font-mono">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950"><tr><th className="p-2">Year</th><th className="p-2">Projected Value</th></tr></thead>
                  <tbody>
                    {res.data.rows.map((r) => (
                      <tr key={r.year} className="border-t border-slate-100 dark:border-slate-800"><td className="p-2">{r.year}</td><td className="p-2">{r.value}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <p className="text-[11px] text-slate-500">Hypothetical steady compounding illustration only, not investment advice.</p>
      </div>
    </ToolShell>
  );
};

// 292. Inflation Calculator
export const B3InflationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1000');
  const [inflationPct, setInflationPct] = useState('3.5');
  const [years, setYears] = useState('10');

  const res = useMemo(() => safeCalc(() => calcInflation({amount, annualInflationPct: inflationPct, years})), [amount, inflationPct, years]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Present Amount<input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Annual Inflation (%)<input type="number" step="0.1" value={inflationPct} onChange={(e) => setInflationPct(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Years<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-10 px-3 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {!res.ok ? <p className="text-rose-600">{res.error}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Future Cost of Today&apos;s Basket</div><div className="text-lg font-bold text-rose-600">{res.data.futureEquivalentCost}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Purchasing Power in Today&apos;s Terms</div><div className="text-lg font-bold">{res.data.futurePurchasingPower}</div></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500">Cumulative Inflation</div><div className="text-lg font-bold">{res.data.cumulativeInflationPct}%</div></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};
