import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { api, formatMoney, formatShortDate, isStaffRole } from '../services/api';
import { paisaToInputString, parsePkrToPaisa } from '../utils/currency';
import type { EnrichedFine, LendingPolicy, PaymentMethod, UserRecord } from '../types/library';

export const FinesView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const canCollect = isStaffRole(user.role);
  const [fines, setFines] = useState<EnrichedFine[]>([]);
  const [policies, setPolicies] = useState<LendingPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'outstanding' | 'settled'>('all');

  const [payingFine, setPayingFine] = useState<EnrichedFine | null>(null);
  const [payAmountPkr, setPayAmountPkr] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Card');
  const [receiptModal, setReceiptModal] = useState<{
    receiptNumber: string;
    memberName: string;
    memberCode: string;
    bookTitle: string;
    assessedPaisa?: number;
    balancePaisa?: number;
    amountPaisa: number;
    method: PaymentMethod;
    paidAt: string;
  } | null>(null);

  const loadFines = async () => {
    setLoading(true);
    setError(null);
    try {
      const [fRes, sRes] = await Promise.all([api.fines(), api.settings()]);
      setFines(fRes.fines);
      setPolicies(sRes.policies);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFines();
  }, []);

  const totals = useMemo(() => {
    const assessed = fines.reduce((s, f) => s + f.assessedPaisa, 0);
    const paid = fines.reduce((s, f) => s + f.paidPaisa, 0);
    const waived = fines.reduce((s, f) => s + f.waivedPaisa, 0);
    const outstanding = fines.reduce((s, f) => s + f.balancePaisa, 0);
    return { assessed, paid, waived, outstanding };
  }, [fines]);

  const filteredFines = useMemo(() => {
    if (filter === 'outstanding') return fines.filter((f) => f.balancePaisa > 0);
    if (filter === 'settled') return fines.filter((f) => f.balancePaisa === 0);
    return fines;
  }, [fines, filter]);

  const allPayments = useMemo(
    () =>
      fines
        .flatMap((f) =>
          f.payments.map((p) => ({
            ...p,
            memberName: f.memberName,
            memberCode: f.memberCode,
            bookTitle: f.bookTitle,
            assessedPaisa: f.assessedPaisa,
            balancePaisa: f.balancePaisa,
          }))
        )
        .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime()),
    [fines]
  );

  const openPayModal = (fine: EnrichedFine) => {
    setPayingFine(fine);
    setPayAmountPkr(paisaToInputString(fine.balancePaisa));
    setPayMethod('Card');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingFine) return;
    setError(null);
    try {
      const amountPaisa = parsePkrToPaisa(payAmountPkr);
      const res = await api.payFine(payingFine.id, amountPaisa, payMethod);
      setNotice(
        `Payment Received: ${formatMoney(res.payment.amountPaisa)} via ${payMethod} (${res.payment.receiptNumber}).`
      );
      setReceiptModal({
        receiptNumber: res.payment.receiptNumber,
        memberName: payingFine.memberName,
        memberCode: payingFine.memberCode,
        bookTitle: payingFine.bookTitle,
        assessedPaisa: res.fine.assessedPaisa,
        balancePaisa: res.fine.balancePaisa,
        amountPaisa: res.payment.amountPaisa,
        method: res.payment.method,
        paidAt: res.payment.paidAt,
      });
      setPayingFine(null);
      await loadFines();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-sm flex justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-[#C8102E]/30 text-[#C8102E] text-xs px-4 py-2.5 rounded-sm flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Outstanding Balance', value: formatMoney(totals.outstanding), tone: totals.outstanding > 0 ? 'text-[#C8102E]' : 'text-[#16A34A]' },
          { label: 'Total Fine Collection', value: formatMoney(totals.paid), tone: 'text-[#0A1931]' },
          { label: 'Total Fines Assessed', value: formatMoney(totals.assessed), tone: 'text-[#1E293B]' },
          { label: 'Approved Waivers', value: formatMoney(totals.waived), tone: 'text-[#183B65]' },
        ].map((item) => (
          <div key={item.label} className="bg-white border border-[#DCE1E8] rounded-sm p-4">
            <p className="text-xs font-medium text-[#737D8A]">{item.label}</p>
            <p className={`text-2xl font-bold tabular-nums mt-1 ${item.tone}`}>{item.value}</p>
          </div>
        ))}
      </div>

      {policies.length > 0 && (
        <div className="bg-white border border-[#DCE1E8] rounded-sm px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-[#0A1931]">Configured Daily Overdue Rates (PKR)</span>
          <div className="flex flex-wrap items-center gap-4 text-[#737D8A] font-mono tabular-nums">
            {policies.map((p) => (
              <span key={p.role}>
                {p.role}: <strong className="text-[#0A1931]">{formatMoney(p.dailyFinePaisa)}/day</strong> ({p.gracePeriodDays}d grace)
              </span>
            ))}
          </div>
        </div>
      )}

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#0A1931]">Fine Assessments &amp; Balances (PKR)</h3>
          <div className="flex items-center gap-1 bg-[#F5F6F8] p-1 rounded-sm border border-[#E2E8F0]">
            {(
              [
                ['all', 'All Assessments'],
                ['outstanding', 'Outstanding'],
                ['settled', 'Paid / Waived'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-3 py-1 text-xs font-medium rounded-xs ${
                  filter === id ? 'bg-white text-[#0A1931] shadow-xs' : 'text-[#737D8A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#737D8A]">Loading financial ledger...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#737D8A]">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Title &amp; Copy</th>
                  <th className="py-2.5 px-4">Reason</th>
                  <th className="py-2.5 px-4 text-right">Fine Amount</th>
                  <th className="py-2.5 px-4 text-right">Paid</th>
                  <th className="py-2.5 px-4 text-right">Outstanding Balance</th>
                  <th className="py-2.5 px-4">Status</th>
                  {canCollect && <th className="py-2.5 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1F5] text-xs">
                {filteredFines.map((f) => (
                  <tr key={f.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0A1931]">{f.memberName}</p>
                      <p className="font-mono text-[11px] text-[#737D8A]">{f.memberCode}</p>
                    </td>
                    <td className="py-3 px-4 max-w-[200px]">
                      <p className="text-[#1E293B] truncate">{f.bookTitle}</p>
                      <p className="font-mono text-[11px] text-[#737D8A]">{f.barcode}</p>
                    </td>
                    <td className="py-3 px-4 text-[#737D8A]">
                      {f.reason}
                      {f.dailyRatePaisaApplied ? (
                        <span className="block text-[11px] font-mono">
                          Rate: {formatMoney(f.dailyRatePaisaApplied)}/day
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1E293B]">{formatMoney(f.assessedPaisa)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#737D8A]">{formatMoney(f.paidPaisa)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0A1931]">
                      {formatMoney(f.balancePaisa)}
                    </td>
                    <td
                      className={`py-3 px-4 font-medium ${
                        f.status === 'Paid' || f.status === 'Waived'
                          ? 'text-[#16A34A]'
                          : f.status === 'Partial'
                            ? 'text-[#D97706]'
                            : 'text-[#C8102E]'
                      }`}
                    >
                      {f.status}
                    </td>
                    {canCollect && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {f.balancePaisa > 0 ? (
                          <button
                            onClick={() => openPayModal(f)}
                            className="px-3 py-1 text-xs font-medium bg-[#0A1931] text-white rounded-xs hover:bg-[#183B65]"
                          >
                            Record Payment
                          </button>
                        ) : (
                          <span className="text-[#737D8A]">Settled</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border border-[#DCE1E8] rounded-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF1F5]">
          <h3 className="text-sm font-semibold text-[#0A1931]">Payment Transactions &amp; Receipts (PKR)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#737D8A]">
                <th className="py-2.5 px-4">Receipt #</th>
                <th className="py-2.5 px-4">Member</th>
                <th className="py-2.5 px-4">Method</th>
                <th className="py-2.5 px-4">Processed By</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Payment Received</th>
                <th className="py-2.5 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1F5] text-xs">
              {allPayments.map((p) => (
                <tr key={p.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-4 font-mono font-medium text-[#0A1931]">{p.receiptNumber}</td>
                  <td className="py-2.5 px-4 text-[#1E293B]">{p.memberName}</td>
                  <td className="py-2.5 px-4 text-[#737D8A]">{p.method}</td>
                  <td className="py-2.5 px-4 text-[#737D8A]">{p.processedByName}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#737D8A]">{formatShortDate(p.paidAt)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#16A34A]">
                    {formatMoney(p.amountPaisa)}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      onClick={() =>
                        setReceiptModal({
                          receiptNumber: p.receiptNumber,
                          memberName: p.memberName,
                          memberCode: p.memberCode,
                          bookTitle: p.bookTitle,
                          assessedPaisa: p.assessedPaisa,
                          balancePaisa: p.balancePaisa,
                          amountPaisa: p.amountPaisa,
                          method: p.method,
                          paidAt: p.paidAt,
                        })
                      }
                      className="text-[#183B65] hover:text-[#0A1931] font-medium"
                    >
                      View Receipt
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {payingFine && (
        <div className="fixed inset-0 z-50 bg-[#0A1931]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE1E8] rounded-sm w-full max-w-md shadow-lg">
            <div className="px-6 py-4 border-b border-[#EEF1F5] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#0A1931]">Record Fine Payment (PKR)</h3>
              <button onClick={() => setPayingFine(null)} aria-label="Close" className="p-1 text-[#737D8A]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-6 space-y-4 text-xs">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-sm p-3 space-y-1">
                <p className="font-semibold text-[#0A1931]">{payingFine.memberName} ({payingFine.memberCode})</p>
                <p className="text-[#737D8A]">{payingFine.bookTitle}</p>
                <p className="font-mono text-[#1E293B]">Fine Amount: {formatMoney(payingFine.assessedPaisa)}</p>
                <p className="font-mono text-[#C8102E] font-semibold">
                  Outstanding Balance: {formatMoney(payingFine.balancePaisa)}
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-[#1E293B]">Payment Amount (PKR / Rs.)</label>
                  <button
                    type="button"
                    onClick={() => setPayAmountPkr(paisaToInputString(payingFine.balancePaisa))}
                    className="text-[11px] font-medium text-[#183B65] hover:underline"
                  >
                    Fill Full Balance
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={payAmountPkr}
                  onChange={(e) => setPayAmountPkr(e.target.value)}
                  placeholder="e.g. 250.00"
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm font-mono"
                />
                <p className="text-[11px] text-[#737D8A] mt-1">
                  Partial or full payments accepted in Pakistani Rupees (Rs.).
                </p>
              </div>
              <div>
                <label className="block font-medium text-[#1E293B] mb-1">Settlement Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 border border-[#CBD5E1] rounded-sm bg-white"
                >
                  <option value="Card">Credit / Debit Card</option>
                  <option value="Cash">Cash Desk</option>
                  <option value="CampusWallet">UCP Campus Account</option>
                  <option value="Waiver">Administrative Waiver</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#EEF1F5]">
                <button type="button" onClick={() => setPayingFine(null)} className="px-4 py-2 border border-[#CBD5E1] rounded-sm">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-[#0A1931] hover:bg-[#183B65] text-white font-medium rounded-sm">
                  Confirm &amp; Issue Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-[#0A1931]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#DCE1E8] rounded-sm w-full max-w-md shadow-lg p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[#C8102E]">
                  UCP–PGC Library Services Portal · Bahawalpur Campus
                </p>
                <h3 className="text-base font-bold text-[#0A1931] mt-0.5">Official Fine Payment Receipt</h3>
                <p className="text-[11px] text-[#737D8A]">Currency: Pakistani Rupee (PKR)</p>
              </div>
              <button onClick={() => setReceiptModal(null)} aria-label="Close receipt" className="p-1 text-[#737D8A] no-print">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#737D8A]">Receipt Number</span>
                <span className="font-mono font-semibold text-[#0A1931]">{receiptModal.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737D8A]">Date Issued</span>
                <span className="font-mono tabular-nums">{formatShortDate(receiptModal.paidAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737D8A]">Library Member</span>
                <span className="font-medium text-[#0A1931]">
                  {receiptModal.memberName} ({receiptModal.memberCode})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#737D8A] shrink-0">Reference Title</span>
                <span className="text-right text-[#1E293B]">{receiptModal.bookTitle}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737D8A]">Payment Method</span>
                <span className="font-medium">{receiptModal.method}</span>
              </div>
              {typeof receiptModal.assessedPaisa === 'number' && (
                <div className="flex justify-between">
                  <span className="text-[#737D8A]">Fine Amount</span>
                  <span className="font-mono tabular-nums">{formatMoney(receiptModal.assessedPaisa)}</span>
                </div>
              )}
              {typeof receiptModal.balancePaisa === 'number' && (
                <div className="flex justify-between">
                  <span className="text-[#737D8A]">Remaining Balance</span>
                  <span className="font-mono tabular-nums">{formatMoney(receiptModal.balancePaisa)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[#E2E8F0] text-sm font-bold text-[#0A1931]">
                <span>Payment Received</span>
                <span className="font-mono tabular-nums">{formatMoney(receiptModal.amountPaisa)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] text-white rounded-sm"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
