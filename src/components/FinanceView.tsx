import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import type { ReservationDoc, TransactionDoc } from '../types/hotel';
import {
  formatDateID,
  formatIDR,
  getTodayISO,
  PAYMENT_METHODS,
} from '../utils/hotelHelpers';

interface FinanceViewProps {
  transactions: TransactionDoc[];
  reservations: ReservationDoc[];
  onPrintReport: (date: string) => void;
}

export function FinanceView({ transactions, reservations, onPrintReport }: FinanceViewProps) {
  const [selectedDate, setSelectedDate] = useState(getTodayISO());

  const dayTransactions = useMemo(
    () => transactions.filter((t) => t.txDate === selectedDate),
    [transactions, selectedDate]
  );

  const summary = useMemo(() => {
    const payments = dayTransactions.filter((t) => t.kind === 'PAYMENT');
    const refunds = dayTransactions.filter((t) => t.kind === 'REFUND');
    const charges = dayTransactions.filter((t) => t.kind === 'CHARGE');

    const totalPayments = payments.reduce((sum, t) => sum + t.amount, 0);
    const totalRefunds = refunds.reduce((sum, t) => sum + t.amount, 0);
    const totalCharges = charges.reduce((sum, t) => sum + t.amount, 0);
    const cityLedgerTotal = payments
      .filter((t) => t.paymentMethod === 'City Ledger')
      .reduce((sum, t) => sum + t.amount, 0);

    const byMethod = PAYMENT_METHODS.map((method) => {
      const pay = payments
        .filter((t) => t.paymentMethod === method)
        .reduce((s, t) => s + t.amount, 0);
      const ref = refunds
        .filter((t) => t.paymentMethod === method)
        .reduce((s, t) => s + t.amount, 0);
      return { method, pay, ref, net: pay - ref };
    });

    const todayCheckIns = reservations.filter((r) => r.checkInDate === selectedDate && r.status !== 'CANCELLED').length;
    const todayCheckOuts = reservations.filter((r) => r.checkOutDate === selectedDate && r.status === 'CHECKED_OUT').length;

    return {
      totalPayments,
      totalRefunds,
      totalCharges,
      cityLedgerTotal,
      netCashIn: totalPayments - totalRefunds,
      byMethod,
      todayCheckIns,
      todayCheckOuts,
    };
  }, [dayTransactions, reservations, selectedDate]);

  return (
    <div className="space-y-5">
      {/* Date Filter & Print CTA */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-medium text-[#334155]">Tanggal Laporan:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
          />
          <button
            onClick={() => setSelectedDate(getTodayISO())}
            className="px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC]"
          >
            Hari Ini
          </button>
        </div>

        <button
          onClick={() => onPrintReport(selectedDate)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak Laporan Keuangan (A4)
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Total Pembayaran Masuk</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1">
            {formatIDR(summary.totalPayments)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Incl. City Ledger {formatIDR(summary.cityLedgerTotal)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Total Refund</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#BE123C] mt-1">
            -{formatIDR(summary.totalRefunds)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Pengembalian dana tamu</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Penerimaan Bersih</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#0F5C4D] mt-1">
            {formatIDR(summary.netCashIn)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {formatDateID(selectedDate)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Biaya Tambahan & Koreksi</p>
          <p className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1">
            {formatIDR(summary.totalCharges)}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {summary.todayCheckIns} Check-In · {summary.todayCheckOuts} Check-Out
          </p>
        </div>
      </div>

      {/* Payment Method Breakdown */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
          <h2 className="text-sm font-semibold text-[#111827]">
            Rekap Berdasarkan Metode Pembayaran
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <tr>
                <th className="py-2.5 px-5 text-left font-medium">Metode Pembayaran</th>
                <th className="py-2.5 px-5 text-right font-medium">Pembayaran Masuk</th>
                <th className="py-2.5 px-5 text-right font-medium">Refund</th>
                <th className="py-2.5 px-5 text-right font-medium">Total Bersih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {summary.byMethod.map((row) => (
                <tr key={row.method} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-5 font-medium text-[#111827]">{row.method}</td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#334155]">
                    {formatIDR(row.pay)}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#BE123C]">
                    {row.ref > 0 ? `-${formatIDR(row.ref)}` : formatIDR(0)}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums font-semibold text-[#111827]">
                    {formatIDR(row.net)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Daily Ledger */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#111827]">
            Buku Besar Transaksi Harian ({dayTransactions.length} transaksi)
          </h2>
          <span className="text-xs text-[#64748B] font-mono">
            {formatDateID(selectedDate)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <tr>
                <th className="py-2.5 px-4 text-left font-medium">No. Receipt</th>
                <th className="py-2.5 px-4 text-left font-medium">Kamar</th>
                <th className="py-2.5 px-4 text-left font-medium">Tamu / Booking</th>
                <th className="py-2.5 px-4 text-left font-medium">Jenis</th>
                <th className="py-2.5 px-4 text-left font-medium">Metode</th>
                <th className="py-2.5 px-4 text-left font-medium">Keterangan</th>
                <th className="py-2.5 px-4 text-right font-medium">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {dayTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-[#64748B]">
                    Belum ada transaksi pada tanggal {formatDateID(selectedDate)}.
                  </td>
                </tr>
              ) : (
                dayTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-[#111827]">
                      {tx.receiptNumber || '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#0F5C4D]">
                      {tx.roomNumber || '-'}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[#111827]">{tx.guestName}</div>
                      <div className="font-mono text-[11px] text-[#64748B]">
                        {tx.bookingCode}
                      </div>
                    </td>
                    <td
                      className={`py-2.5 px-4 font-semibold ${
                        tx.kind === 'REFUND' || tx.amount < 0
                          ? 'text-[#BE123C]'
                          : tx.kind === 'PAYMENT'
                          ? 'text-[#15803D]'
                          : 'text-[#334155]'
                      }`}
                    >
                      {tx.kind}
                    </td>
                    <td className="py-2.5 px-4 text-[#334155]">
                      {tx.paymentMethod || '-'}
                      {tx.cityLedgerRef && (
                        <div className="text-[11px] text-[#64748B]">{tx.cityLedgerRef}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[#475569]">
                      <span className="font-medium text-[#111827]">{tx.category}</span>
                      {tx.description ? ` — ${tx.description}` : ''}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        tx.kind === 'REFUND' || tx.amount < 0
                          ? 'text-[#BE123C]'
                          : tx.kind === 'PAYMENT'
                          ? 'text-[#15803D]'
                          : 'text-[#111827]'
                      }`}
                    >
                      {tx.kind === 'REFUND' ? `-${formatIDR(tx.amount)}` : formatIDR(tx.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
