import { useMemo, useState } from 'react';
import { Printer, SlidersHorizontal, X } from 'lucide-react';
import type { HotelSettingDoc, PrintDocumentType } from '../types/hotel';
import {
  calculateTaxBreakdown,
  formatDateID,
  formatIDR,
  getRoomBedInfo,
  HOTEL_NAME,
  isOtaHidePriceChannel,
  PAYMENT_METHODS,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';

interface PrintPreviewModalProps {
  docData: PrintDocumentType;
  settings: HotelSettingDoc;
  onClose: () => void;
}

export function PrintPreviewModal({ docData, settings, onClose }: PrintPreviewModalProps) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center overflow-y-auto p-4 sm:p-6 no-print-overlay">
      <div
        className={`w-full ${
          docData.type === 'RECEIPT' ? 'max-w-5xl' : 'max-w-4xl'
        } bg-white rounded-xl border border-[#E2E8F0] shadow-xl overflow-hidden my-auto print-container`}
      >
        {/* Toolbar - hidden when printing */}
        <div className="no-print flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              {docData.type === 'RECEIPT' && 'Pratinjau Struk & Billing Digital'}
              {docData.type === 'REGISTRATION_A4' && 'Pratinjau Registration Form (Ukuran A4)'}
              {docData.type === 'FINANCE_REPORT' && 'Pratinjau Laporan Keuangan Harian (A4)'}
            </h2>
            <p className="text-xs text-[#64748B]">
              {docData.type === 'RECEIPT'
                ? 'Centang item yang ingin dicetak, total tagihan otomatis menyesuaikan.'
                : docData.type === 'REGISTRATION_A4' &&
                  isOtaHidePriceChannel(docData.reservation.channel)
                ? `Channel ${docData.reservation.channel}: harga kamar disembunyikan sesuai aturan OTA.`
                : 'Klik Cetak untuk mencetak atau simpan sebagai PDF.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Sekarang
            </button>
            <button
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] transition-colors"
              aria-label="Tutup pratinjau cetak"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-8 bg-white text-[#111827]">
          {docData.type === 'RECEIPT' && (
            <ReceiptDocument
              reservation={docData.reservation}
              transactions={docData.transactions}
              settings={settings}
            />
          )}
          {docData.type === 'REGISTRATION_A4' && (
            <RegistrationFormA4 reservation={docData.reservation} settings={settings} />
          )}
          {docData.type === 'FINANCE_REPORT' && (
            <DailyFinanceReportPrint
              date={docData.date}
              transactions={docData.transactions}
              settings={settings}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ReceiptDocument({
  reservation,
  transactions,
  settings,
}: {
  reservation: Extract<PrintDocumentType, { type: 'RECEIPT' }>['reservation'];
  transactions: Extract<PrintDocumentType, { type: 'RECEIPT' }>['transactions'];
  settings: HotelSettingDoc;
}) {
  const roomMeta = ROOM_TYPE_META[reservation.roomType];
  const bedInfo = getRoomBedInfo(reservation.roomType, reservation.roomNumber);
  const charges = useMemo(
    () => transactions.filter((t) => t.kind === 'CHARGE'),
    [transactions]
  );
  const payments = useMemo(
    () => transactions.filter((t) => t.kind === 'PAYMENT'),
    [transactions]
  );
  const refunds = useMemo(
    () => transactions.filter((t) => t.kind === 'REFUND'),
    [transactions]
  );

  // Selective print states (all checked by default)
  const [includeRoomCharge, setIncludeRoomCharge] = useState(true);
  const [selectedChargeIds, setSelectedChargeIds] = useState<string[]>(() =>
    charges.map((c) => c.id)
  );
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<string[]>(() =>
    payments.map((p) => p.id)
  );
  const [selectedRefundIds, setSelectedRefundIds] = useState<string[]>(() =>
    refunds.map((r) => r.id)
  );

  // Optional section visibility toggles
  const [showTaxBreakdown, setShowTaxBreakdown] = useState(true);
  const [showGuestContact, setShowGuestContact] = useState(true);
  const [showNotesAndRemarks, setShowNotesAndRemarks] = useState(true);
  const [showPaymentSection, setShowPaymentSection] = useState(true);

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const selectAll = () => {
    setIncludeRoomCharge(true);
    setSelectedChargeIds(charges.map((c) => c.id));
    setSelectedPaymentIds(payments.map((p) => p.id));
    setSelectedRefundIds(refunds.map((r) => r.id));
    setShowPaymentSection(true);
  };

  const selectRoomOnly = () => {
    setIncludeRoomCharge(true);
    setSelectedChargeIds([]);
    setSelectedPaymentIds(payments.map((p) => p.id));
    setSelectedRefundIds(refunds.map((r) => r.id));
  };

  const selectExtrasOnly = () => {
    setIncludeRoomCharge(false);
    setSelectedChargeIds(charges.map((c) => c.id));
    setSelectedPaymentIds([]);
    setSelectedRefundIds([]);
  };

  const clearAllItems = () => {
    setIncludeRoomCharge(false);
    setSelectedChargeIds([]);
    setSelectedPaymentIds([]);
    setSelectedRefundIds([]);
  };

  const visibleCharges = useMemo(
    () => charges.filter((c) => selectedChargeIds.includes(c.id)),
    [charges, selectedChargeIds]
  );
  const visiblePayments = useMemo(
    () => payments.filter((p) => selectedPaymentIds.includes(p.id)),
    [payments, selectedPaymentIds]
  );
  const visibleRefunds = useMemo(
    () => refunds.filter((r) => selectedRefundIds.includes(r.id)),
    [refunds, selectedRefundIds]
  );

  const roomTotal = includeRoomCharge ? reservation.totalRoomCharge : 0;
  const extraChargesTotal = visibleCharges.reduce((sum, c) => sum + c.amount, 0);
  const grandTotal = roomTotal + extraChargesTotal;
  const taxInfo = calculateTaxBreakdown(grandTotal);

  const totalPayments = visiblePayments.reduce((sum, p) => sum + p.amount, 0);
  const totalRefunds = visibleRefunds.reduce((sum, r) => sum + r.amount, 0);
  const netPaid = totalPayments - totalRefunds;
  const balance = grandTotal - netPaid;

  const hasAnyChargeSelected = includeRoomCharge || visibleCharges.length > 0;
  const latestReceiptNo =
    visiblePayments.find((p) => p.receiptNumber)?.receiptNumber ||
    payments.find((p) => p.receiptNumber)?.receiptNumber ||
    reservation.bookingCode;

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left Non-Printing Selector Panel */}
      <div className="no-print lg:col-span-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
          <SlidersHorizontal className="w-4 h-4 text-[#0F5C4D]" />
          <span>Pilih Item yang Dicetak</span>
        </div>

        {/* Quick Preset Buttons */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={selectAll}
            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#CBD5E1] rounded-md text-[#111827] hover:bg-[#ECF5F3] hover:border-[#0F5C4D] hover:text-[#0F5C4D]"
          >
            Semua
          </button>
          <button
            type="button"
            onClick={selectRoomOnly}
            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F1F5F9]"
          >
            Kamar Saja
          </button>
          <button
            type="button"
            onClick={selectExtrasOnly}
            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#CBD5E1] rounded-md text-[#334155] hover:bg-[#F1F5F9]"
          >
            Tambahan Saja
          </button>
          <button
            type="button"
            onClick={clearAllItems}
            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#FECDD3] rounded-md text-[#BE123C] hover:bg-[#FFF1F2]"
          >
            Kosongkan
          </button>
        </div>

        {/* Tagihan Selection */}
        <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
          <p className="text-[11px] font-semibold text-[#475569]">Tagihan</p>
          <label className="flex items-start gap-2 text-xs text-[#111827] cursor-pointer py-1">
            <input
              type="checkbox"
              checked={includeRoomCharge}
              onChange={(e) => setIncludeRoomCharge(e.target.checked)}
              className="mt-0.5 rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            <span className="flex-1 min-w-0">
              <span className="block font-medium truncate">
                Kamar {roomMeta.label} ({reservation.nights} mlm)
              </span>
              <span className="font-mono text-[11px] text-[#64748B]">
                {formatIDR(reservation.totalRoomCharge)}
              </span>
            </span>
          </label>

          {charges.map((ch) => (
            <label
              key={ch.id}
              className="flex items-start gap-2 text-xs text-[#111827] cursor-pointer py-1"
            >
              <input
                type="checkbox"
                checked={selectedChargeIds.includes(ch.id)}
                onChange={() =>
                  toggleId(selectedChargeIds, ch.id, setSelectedChargeIds)
                }
                className="mt-0.5 rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
              />
              <span className="flex-1 min-w-0">
                <span className="block font-medium truncate">{ch.category}</span>
                <span
                  className={`font-mono text-[11px] ${
                    ch.amount < 0 ? 'text-[#BE123C] font-medium' : 'text-[#64748B]'
                  }`}
                >
                  {formatIDR(ch.amount)}
                  {ch.description ? ` · ${ch.description}` : ''}
                </span>
              </span>
            </label>
          ))}
        </div>

        {/* Payments Selection */}
        {payments.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
            <p className="text-[11px] font-semibold text-[#475569]">Pembayaran</p>
            {payments.map((pay) => (
              <label
                key={pay.id}
                className="flex items-start gap-2 text-xs text-[#111827] cursor-pointer py-1"
              >
                <input
                  type="checkbox"
                  checked={selectedPaymentIds.includes(pay.id)}
                  onChange={() =>
                    toggleId(selectedPaymentIds, pay.id, setSelectedPaymentIds)
                  }
                  className="mt-0.5 rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">
                    {pay.paymentMethod}
                    {pay.receiptNumber ? ` · ${pay.receiptNumber}` : ''}
                  </span>
                  <span
                    className={`font-mono text-[11px] ${
                      pay.amount < 0 ? 'text-[#BE123C] font-medium' : 'text-[#15803D]'
                    }`}
                  >
                    {formatIDR(pay.amount)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        {/* Refunds Selection */}
        {refunds.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
            <p className="text-[11px] font-semibold text-[#475569]">Refund</p>
            {refunds.map((rf) => (
              <label
                key={rf.id}
                className="flex items-start gap-2 text-xs text-[#111827] cursor-pointer py-1"
              >
                <input
                  type="checkbox"
                  checked={selectedRefundIds.includes(rf.id)}
                  onChange={() =>
                    toggleId(selectedRefundIds, rf.id, setSelectedRefundIds)
                  }
                  className="mt-0.5 rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">
                    Refund ({rf.paymentMethod})
                  </span>
                  <span className="font-mono text-[11px] text-[#BE123C]">
                    -{formatIDR(rf.amount)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        {/* Section Options */}
        <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
          <p className="text-[11px] font-semibold text-[#475569]">Tampilkan Bagian</p>
          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={showTaxBreakdown}
              onChange={(e) => setShowTaxBreakdown(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            Rincian Pajak & Pelayanan 21%
          </label>
          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={showGuestContact}
              onChange={(e) => setShowGuestContact(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            KTP / Plat / Email / Alamat
          </label>
          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={showNotesAndRemarks}
              onChange={(e) => setShowNotesAndRemarks(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            Catatan & Remarks Corporate
          </label>
          <label className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              checked={showPaymentSection}
              onChange={(e) => setShowPaymentSection(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
            />
            Riwayat Pembayaran & Refund
          </label>
        </div>
      </div>

      {/* Right Printable Receipt Preview */}
      <div className="lg:col-span-8 print-receipt mx-auto w-full max-w-xl text-[#111827]">
        {/* Header */}
        <div className="text-center border-b border-[#111827] pb-4 mb-4">
          <h1 className="text-xl font-bold tracking-tight">{settings.hotelName || HOTEL_NAME}</h1>
          <p className="text-xs text-[#475569] mt-0.5">{settings.address}</p>
          <p className="text-xs text-[#475569]">
            Telp: {settings.phone} · Email: {settings.email}
          </p>
          <p className="text-xs font-semibold mt-2 tracking-wide">
            STRUK PEMBAYARAN / GUEST FOLIO
          </p>
        </div>

        {/* Meta */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs mb-4 pb-4 border-b border-dashed border-[#94A3B8]">
          <div>
            <span className="text-[#64748B]">No. Booking: </span>
            <span className="font-mono font-semibold">{reservation.bookingCode}</span>
          </div>
          <div className="text-right">
            <span className="text-[#64748B]">No. Receipt: </span>
            <span className="font-mono font-semibold">{latestReceiptNo}</span>
          </div>
          <div>
            <span className="text-[#64748B]">Nama Tamu: </span>
            <span className="font-semibold">{reservation.fullName}</span>
          </div>
          <div className="text-right">
            <span className="text-[#64748B]">Status: </span>
            <span className="font-semibold">{reservation.status.replace('_', ' ')}</span>
          </div>
          <div>
            <span className="text-[#64748B]">Kamar: </span>
            <span className="font-mono font-semibold">
              {reservation.roomNumber ? `No. ${reservation.roomNumber}` : 'Belum ditentukan'}
            </span>
            <span> · {bedInfo.label}</span>
          </div>
          <div className="text-right">
            <span className="text-[#64748B]">Lantai: </span>
            <span className="font-mono">
              {roomMeta.floor} ({bedInfo.bedLabel})
            </span>
          </div>
          <div>
            <span className="text-[#64748B]">Check-In: </span>
            <span className="font-mono">{formatDateID(reservation.checkInDate)}</span>
          </div>
          <div className="text-right">
            <span className="text-[#64748B]">Check-Out: </span>
            <span className="font-mono">
              {formatDateID(reservation.checkOutDate)} ({reservation.nights} mlm)
            </span>
          </div>
          <div className={showGuestContact ? '' : 'col-span-2'}>
            <span className="text-[#64748B]">Sumber: </span>
            <span className="font-medium">
              {reservation.channel}
              {reservation.channel === 'Corporate' && reservation.companyName
                ? ` — ${reservation.companyName}`
                : ''}
            </span>
          </div>
          {showGuestContact && (
            <>
              <div className="text-right">
                <span className="text-[#64748B]">No. KTP/SIM/Paspor: </span>
                <span className="font-mono">{reservation.idNumber || '-'}</span>
              </div>
              {reservation.vehiclePlate && (
                <div>
                  <span className="text-[#64748B]">Plat Kendaraan: </span>
                  <span className="font-mono">{reservation.vehiclePlate}</span>
                </div>
              )}
              {reservation.email && (
                <div className={reservation.vehiclePlate ? 'text-right' : 'col-span-2'}>
                  <span className="text-[#64748B]">Email: </span>
                  <span>{reservation.email}</span>
                </div>
              )}
              {reservation.address && (
                <div className="col-span-2">
                  <span className="text-[#64748B]">Alamat: </span>
                  <span>{reservation.address}</span>
                </div>
              )}
            </>
          )}
          {showNotesAndRemarks && (
            <>
              {reservation.channel === 'Corporate' && reservation.corporateRemarks && (
                <div className="col-span-2">
                  <span className="text-[#64748B]">Remarks Corporate: </span>
                  <span>{reservation.corporateRemarks}</span>
                </div>
              )}
              {reservation.notes && (
                <div className="col-span-2">
                  <span className="text-[#64748B]">Catatan Reservasi: </span>
                  <span>{reservation.notes}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Itemized Charges */}
        <table className="w-full text-xs mb-4">
          <thead>
            <tr className="border-b border-[#111827] text-left">
              <th className="py-1.5 font-semibold">Rincian Tagihan</th>
              <th className="py-1.5 font-semibold text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {!hasAnyChargeSelected ? (
              <tr>
                <td colSpan={2} className="py-3 text-center text-[#64748B] italic">
                  Tidak ada item tagihan dipilih untuk dicetak.
                </td>
              </tr>
            ) : (
              <>
                {includeRoomCharge && (
                  <tr>
                    <td className="py-2">
                      <div className="font-medium">
                        {bedInfo.label} ({bedInfo.bedLabel}) — {reservation.nights} malam ×{' '}
                        {formatIDR(reservation.ratePerNight)}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        Sudah termasuk Pajak & Pelayanan 21%
                      </div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-medium">
                      {formatIDR(reservation.totalRoomCharge)}
                    </td>
                  </tr>
                )}
                {visibleCharges.map((ch) => (
                  <tr key={ch.id} className={ch.amount < 0 ? 'text-[#BE123C]' : ''}>
                    <td className="py-1.5">
                      <div className="font-medium">{ch.category}</div>
                      {ch.description && (
                        <div className={`text-[11px] ${ch.amount < 0 ? 'text-[#BE123C]/80' : 'text-[#64748B]'}`}>
                          {ch.description} · {formatDateID(ch.txDate)}
                        </div>
                      )}
                    </td>
                    <td className={`py-1.5 text-right font-mono tabular-nums ${ch.amount < 0 ? 'font-medium' : ''}`}>
                      {formatIDR(ch.amount)}
                    </td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>

        {/* Totals & Tax 21% Breakdown */}
        <div className="border-t border-[#111827] pt-3 mb-4 space-y-1 text-xs">
          {showTaxBreakdown && (
            <>
              <div className="flex justify-between text-[#475569]">
                <span>DPP (Dasar Pengenaan)</span>
                <span className="font-mono tabular-nums">{formatIDR(taxInfo.base)}</span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Pajak & Pelayanan 21% (Termasuk)</span>
                <span className="font-mono tabular-nums">{formatIDR(taxInfo.taxAndService)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-dashed border-[#CBD5E1]">
            <span>TOTAL TAGIHAN</span>
            <span className="font-mono tabular-nums">{formatIDR(grandTotal)}</span>
          </div>
        </div>

        {/* Payment & Refund History */}
        {showPaymentSection && (
          <>
            <div className="border-t border-dashed border-[#94A3B8] pt-3 mb-4">
              <p className="text-xs font-semibold mb-2">Rincian Pembayaran & Refund</p>
              {visiblePayments.length === 0 && visibleRefunds.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  {payments.length === 0 && refunds.length === 0
                    ? 'Belum ada pembayaran tercatat.'
                    : 'Tidak ada item pembayaran/refund yang dipilih.'}
                </p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {visiblePayments.map((pay) => (
                    <div
                      key={pay.id}
                      className={`flex justify-between gap-2 ${
                        pay.amount < 0 ? 'text-[#BE123C]' : ''
                      }`}
                    >
                      <div>
                        <span className="font-medium">{pay.paymentMethod}</span>
                        {pay.receiptNumber && (
                          <span className={`font-mono ${pay.amount < 0 ? 'text-[#BE123C]/80' : 'text-[#475569]'}`}>
                            {' '}
                            · No. {pay.receiptNumber}
                          </span>
                        )}
                        {pay.cityLedgerRef && (
                          <span className={pay.amount < 0 ? 'text-[#BE123C]/80' : 'text-[#475569]'}> ({pay.cityLedgerRef})</span>
                        )}
                        <div className={`text-[11px] ${pay.amount < 0 ? 'text-[#BE123C]/80' : 'text-[#64748B]'}`}>
                          {formatDateID(pay.txDate)}
                          {pay.description ? ` · ${pay.description}` : ''}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-medium whitespace-nowrap">
                        {formatIDR(pay.amount)}
                      </span>
                    </div>
                  ))}
                  {visibleRefunds.map((rf) => (
                    <div key={rf.id} className="flex justify-between gap-2 text-[#BE123C]">
                      <div>
                        <span className="font-medium">REFUND ({rf.paymentMethod})</span>
                        {rf.receiptNumber && (
                          <span className="font-mono"> · No. {rf.receiptNumber}</span>
                        )}
                        <div className="text-[11px]">
                          {formatDateID(rf.txDate)}
                          {rf.description ? ` · ${rf.description}` : ''}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-medium whitespace-nowrap">
                        -{formatIDR(rf.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Settlement Summary */}
            <div className="border-t border-[#111827] pt-3 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[#475569]">Total Terbayar (Net)</span>
                <span className="font-mono tabular-nums font-semibold">{formatIDR(netPaid)}</span>
              </div>
              {balance < 0 ? (
                <>
                  <div className="flex justify-between text-xs font-semibold text-[#15803D] pt-1">
                    <span>STATUS</span>
                    <span>LUNAS</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#0F5C4D] pt-0.5">
                    <span>SISA PEMBAYARAN (LEBIH BAYAR)</span>
                    <span className="font-mono tabular-nums">{formatIDR(Math.abs(balance))}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-sm font-bold pt-1">
                  <span>{balance === 0 ? 'STATUS: LUNAS' : 'SISA TAGIHAN'}</span>
                  <span className="font-mono tabular-nums">
                    {balance === 0 ? formatIDR(0) : formatIDR(balance)}
                  </span>
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="mt-8 pt-4 border-t border-dashed border-[#CBD5E1] text-center text-[11px] text-[#64748B] space-y-1">
          <p className="font-medium text-[#111827]">
            Terima kasih telah menginap di {settings.hotelName || HOTEL_NAME}.
          </p>
          <p>{settings.taxNote || 'Harga sudah termasuk Pajak & Pelayanan 21%'}</p>
          <p className="font-mono">Dicetak: {new Date().toLocaleString('id-ID')}</p>
        </div>
      </div>
    </div>
  );
}

function RegistrationFormA4({
  reservation,
  settings,
}: {
  reservation: Extract<PrintDocumentType, { type: 'REGISTRATION_A4' }>['reservation'];
  settings: HotelSettingDoc;
}) {
  const roomMeta = ROOM_TYPE_META[reservation.roomType];
  const bedInfo = getRoomBedInfo(reservation.roomType, reservation.roomNumber);
  const hideRoomPrice = isOtaHidePriceChannel(reservation.channel);

  return (
    <div className="print-a4 mx-auto text-[#111827] text-xs">
      {/* A4 Letterhead */}
      <div className="flex items-start justify-between border-b-2 border-[#0F5C4D] pb-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F5C4D]">
            {settings.hotelName || HOTEL_NAME}
          </h1>
          <p className="text-xs text-[#475569] mt-1">{settings.address}</p>
          <p className="text-xs text-[#475569]">
            Telp: {settings.phone} · Email: {settings.email}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold tracking-wide text-[#111827]">
            GUEST REGISTRATION FORM
          </p>
          <p className="text-[11px] text-[#64748B] mt-0.5">Formulir Pendaftaran Tamu</p>
          <p className="font-mono text-xs font-semibold mt-2">
            Ref: {reservation.bookingCode}
          </p>
        </div>
      </div>

      {/* Stay Summary Table */}
      <table className="w-full border-collapse border border-[#CBD5E1] mb-5">
        <tbody>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 w-1/4 bg-[#F8FAFC] font-semibold">
              No. Kamar / Room No.
            </td>
            <td className="border border-[#CBD5E1] p-2.5 w-1/4 font-mono text-sm font-bold">
              {reservation.roomNumber || '________'}
            </td>
            <td className="border border-[#CBD5E1] p-2.5 w-1/4 bg-[#F8FAFC] font-semibold">
              Tipe Kamar / Room Type
            </td>
            <td className="border border-[#CBD5E1] p-2.5 w-1/4 font-medium">
              {bedInfo.label} ({bedInfo.bedLabel}) · Lt. {roomMeta.floor}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Tanggal Check-In
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {formatDateID(reservation.checkInDate)}
            </td>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Tanggal Check-Out
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {formatDateID(reservation.checkOutDate)} ({reservation.nights} malam)
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Sumber / Channel
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-semibold">
              {reservation.channel}
              {reservation.channel === 'Corporate' && reservation.companyName
                ? ` — ${reservation.companyName}`
                : ''}
            </td>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Tarif / Malam
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {hideRoomPrice ? (
                <span className="font-sans italic text-[#64748B]">
                  — (Sesuai Voucher {reservation.channel})
                </span>
              ) : (
                <span>
                  {formatIDR(reservation.ratePerNight)}{' '}
                  <span className="font-sans text-[10px] text-[#64748B]">
                    (incl. Tax & Svc 21%)
                  </span>
                </span>
              )}
            </td>
          </tr>
          {reservation.channel === 'Corporate' && (
            <tr>
              <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
                Corporate Remarks
              </td>
              <td colSpan={3} className="border border-[#CBD5E1] p-2.5">
                {reservation.corporateRemarks || '-'}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Guest Identity Details */}
      <h3 className="text-xs font-bold tracking-wide text-[#0F5C4D] mb-2">
        DATA PRIBADI TAMU / GUEST PARTICULARS
      </h3>
      <table className="w-full border-collapse border border-[#CBD5E1] mb-5">
        <tbody>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 w-1/3 bg-[#F8FAFC] font-semibold">
              Salutation / Gelar
            </td>
            <td className="border border-[#CBD5E1] p-2.5 w-2/3">{reservation.salutation}.</td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              First Name (Nama Depan)
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-semibold">
              {reservation.firstName}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Last Name (Nama Belakang)
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-semibold">
              {reservation.lastName || '-'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              No. KTP / SIM / Paspor
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {reservation.idNumber || '________________________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Alamat / Home Address
            </td>
            <td className="border border-[#CBD5E1] p-2.5 min-h-[40px]">
              {reservation.address || '________________________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Email Address
            </td>
            <td className="border border-[#CBD5E1] p-2.5">
              {reservation.email || '________________________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              No. Telepon / Handphone
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {reservation.phone || '________________________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              No. Plat Kendaraan / Vehicle Plate
            </td>
            <td className="border border-[#CBD5E1] p-2.5 font-mono">
              {reservation.vehiclePlate || '________________________'}
            </td>
          </tr>
          <tr>
            <td className="border border-[#CBD5E1] p-2.5 bg-[#F8FAFC] font-semibold">
              Catatan Reservasi / Remarks
            </td>
            <td className="border border-[#CBD5E1] p-2.5">
              {reservation.notes || '-'}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Terms */}
      <div className="border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 mb-8 text-[11px] text-[#334155] leading-relaxed">
        <p className="font-semibold text-[#111827] mb-1">
          KETENTUAN MENGINAP / TERMS & CONDITIONS
        </p>
        <ul className="list-disc pl-4 space-y-0.5">
          <li>Waktu Check-In mulai pukul 14:00 WIB dan waktu Check-Out maksimal pukul 12:00 WIB.</li>
          <li>
            Keterlambatan Check-Out tanpa konfirmasi sebelumnya dapat dikenakan biaya tambahan.
          </li>
          <li>
            Tamu bertanggung jawab penuh atas barang berharga pribadi dan fasilitas kamar selama
            masa menginap.
          </li>
          <li>
            Saya menyatakan data di atas benar dan setuju mematuhi peraturan{' '}
            {settings.hotelName || HOTEL_NAME}.
          </li>
        </ul>
      </div>

      {/* Signatures */}
      <div className="grid grid-cols-2 gap-12 pt-4">
        <div className="text-center">
          <p className="text-xs font-semibold mb-20">Tanda Tangan Tamu / Guest Signature</p>
          <div className="border-t border-[#111827] pt-1.5 font-medium">
            {reservation.fullName}
          </div>
        </div>
        <div className="text-center">
          <p className="text-xs font-semibold mb-20">Resepsionis / Receptionist</p>
          <div className="border-t border-[#111827] pt-1.5 text-[#475569]">
            {settings.hotelName || HOTEL_NAME} Front Desk
          </div>
        </div>
      </div>

      <div className="mt-10 text-center text-[10px] text-[#64748B]">
        Dokumen dicetak dari sistem {settings.hotelName || HOTEL_NAME} ·{' '}
        {new Date().toLocaleString('id-ID')}
      </div>
    </div>
  );
}

function DailyFinanceReportPrint({
  date,
  transactions,
  settings,
}: {
  date: string;
  transactions: Extract<PrintDocumentType, { type: 'FINANCE_REPORT' }>['transactions'];
  settings: HotelSettingDoc;
}) {
  const dayTxs = transactions.filter((t) => t.txDate === date);
  const payments = dayTxs.filter((t) => t.kind === 'PAYMENT');
  const refunds = dayTxs.filter((t) => t.kind === 'REFUND');
  const charges = dayTxs.filter((t) => t.kind === 'CHARGE');

  const totalPayments = payments.reduce((sum, t) => sum + t.amount, 0);
  const totalRefunds = refunds.reduce((sum, t) => sum + t.amount, 0);
  const totalCharges = charges.reduce((sum, t) => sum + t.amount, 0);
  const netCashIn = totalPayments - totalRefunds;

  const byMethod = PAYMENT_METHODS.map((method) => {
    const paySum = payments
      .filter((t) => t.paymentMethod === method)
      .reduce((s, t) => s + t.amount, 0);
    const refSum = refunds
      .filter((t) => t.paymentMethod === method)
      .reduce((s, t) => s + t.amount, 0);
    return { method, paySum, refSum, net: paySum - refSum };
  });

  return (
    <div className="print-a4 mx-auto text-[#111827] text-xs">
      <div className="flex items-start justify-between border-b-2 border-[#0F5C4D] pb-4 mb-5">
        <div>
          <h1 className="text-xl font-bold text-[#0F5C4D]">
            {settings.hotelName || HOTEL_NAME}
          </h1>
          <p className="text-xs text-[#475569]">{settings.address}</p>
          <p className="text-xs text-[#475569]">
            Telp: {settings.phone} · Email: {settings.email}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-bold">LAPORAN KEUANGAN HARIAN</p>
          <p className="font-mono text-xs mt-1">Tanggal: {formatDateID(date)}</p>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-4 gap-3 mb-5">
        <div className="border border-[#CBD5E1] p-3">
          <p className="text-[11px] text-[#64748B]">Total Pembayaran</p>
          <p className="font-mono tabular-nums font-bold text-sm mt-1">
            {formatIDR(totalPayments)}
          </p>
        </div>
        <div className="border border-[#CBD5E1] p-3">
          <p className="text-[11px] text-[#64748B]">Total Refund</p>
          <p className="font-mono tabular-nums font-bold text-sm mt-1 text-[#BE123C]">
            -{formatIDR(totalRefunds)}
          </p>
        </div>
        <div className="border border-[#CBD5E1] p-3">
          <p className="text-[11px] text-[#64748B]">Penerimaan Bersih</p>
          <p className="font-mono tabular-nums font-bold text-sm mt-1 text-[#0F5C4D]">
            {formatIDR(netCashIn)}
          </p>
        </div>
        <div className="border border-[#CBD5E1] p-3">
          <p className="text-[11px] text-[#64748B]">Biaya Tambahan / Koreksi</p>
          <p className="font-mono tabular-nums font-bold text-sm mt-1">
            {formatIDR(totalCharges)}
          </p>
        </div>
      </div>

      {/* Breakdown by Payment Method */}
      <h3 className="text-xs font-bold mb-2">Rekap per Metode Pembayaran</h3>
      <table className="w-full border-collapse border border-[#CBD5E1] mb-6">
        <thead>
          <tr className="bg-[#F8FAFC] text-left">
            <th className="border border-[#CBD5E1] p-2">Metode Pembayaran</th>
            <th className="border border-[#CBD5E1] p-2 text-right">Masuk</th>
            <th className="border border-[#CBD5E1] p-2 text-right">Refund</th>
            <th className="border border-[#CBD5E1] p-2 text-right">Bersih</th>
          </tr>
        </thead>
        <tbody>
          {byMethod.map((row) => (
            <tr key={row.method}>
              <td className="border border-[#CBD5E1] p-2 font-medium">{row.method}</td>
              <td className="border border-[#CBD5E1] p-2 text-right font-mono tabular-nums">
                {formatIDR(row.paySum)}
              </td>
              <td className="border border-[#CBD5E1] p-2 text-right font-mono tabular-nums text-[#BE123C]">
                {row.refSum > 0 ? `-${formatIDR(row.refSum)}` : formatIDR(0)}
              </td>
              <td className="border border-[#CBD5E1] p-2 text-right font-mono tabular-nums font-semibold">
                {formatIDR(row.net)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Ledger Table */}
      <h3 className="text-xs font-bold mb-2">Rincian Transaksi ({dayTxs.length} item)</h3>
      <table className="w-full border-collapse border border-[#CBD5E1] text-[11px]">
        <thead>
          <tr className="bg-[#F8FAFC] text-left">
            <th className="border border-[#CBD5E1] p-1.5">Receipt</th>
            <th className="border border-[#CBD5E1] p-1.5">Kamar</th>
            <th className="border border-[#CBD5E1] p-1.5">Tamu</th>
            <th className="border border-[#CBD5E1] p-1.5">Jenis</th>
            <th className="border border-[#CBD5E1] p-1.5">Metode</th>
            <th className="border border-[#CBD5E1] p-1.5">Keterangan</th>
            <th className="border border-[#CBD5E1] p-1.5 text-right">Nominal</th>
          </tr>
        </thead>
        <tbody>
          {dayTxs.length === 0 ? (
            <tr>
              <td colSpan={7} className="border border-[#CBD5E1] p-4 text-center text-[#64748B]">
                Tidak ada transaksi pada tanggal ini.
              </td>
            </tr>
          ) : (
            dayTxs.map((tx) => (
              <tr key={tx.id}>
                <td className="border border-[#CBD5E1] p-1.5 font-mono">
                  {tx.receiptNumber || '-'}
                </td>
                <td className="border border-[#CBD5E1] p-1.5 font-mono">
                  {tx.roomNumber || '-'}
                </td>
                <td className="border border-[#CBD5E1] p-1.5">{tx.guestName}</td>
                <td className="border border-[#CBD5E1] p-1.5">{tx.kind}</td>
                <td className="border border-[#CBD5E1] p-1.5">
                  {tx.paymentMethod || '-'}
                  {tx.cityLedgerRef ? ` (${tx.cityLedgerRef})` : ''}
                </td>
                <td className="border border-[#CBD5E1] p-1.5">
                  {tx.category}
                  {tx.description ? ` — ${tx.description}` : ''}
                </td>
                <td
                  className={`border border-[#CBD5E1] p-1.5 text-right font-mono tabular-nums font-medium ${
                    tx.kind === 'REFUND' || tx.amount < 0 ? 'text-[#BE123C]' : ''
                  }`}
                >
                  {tx.kind === 'REFUND' ? `-${formatIDR(tx.amount)}` : formatIDR(tx.amount)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="mt-10 grid grid-cols-2 gap-12 text-center text-xs">
        <div>
          <p className="mb-16">Dibuat Oleh (Resepsionis / Kasir)</p>
          <div className="border-t border-[#111827] pt-1">_____________________</div>
        </div>
        <div>
          <p className="mb-16">Diperiksa Oleh (Manajer)</p>
          <div className="border-t border-[#111827] pt-1">_____________________</div>
        </div>
      </div>
    </div>
  );
}
