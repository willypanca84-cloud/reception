import { useState, type FormEvent } from 'react';
import {
  FileText,
  LogOut,
  Plus,
  Printer,
  RotateCcw,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ChannelType,
  PaymentMethod,
  ReservationDoc,
  RoomDoc,
  Salutation,
  TransactionDoc,
} from '../types/hotel';
import {
  calculateTaxBreakdown,
  CHANNELS,
  CHARGE_CATEGORIES,
  formatDateID,
  formatIDR,
  getRoomBedInfo,
  isOtaHidePriceChannel,
  PAYMENT_METHODS,
  RESERVATION_STATUS_META,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';
import {
  addFolioTransaction,
  cancelCheckIn,
  cancelCheckOut,
  cancelReservation,
  performCheckOut,
  updateGuestDetails,
  updateStayDatesAndRoom,
} from '../services/hotelService';

interface FolioModalProps {
  ownerId: string;
  reservation: ReservationDoc;
  transactions: TransactionDoc[];
  rooms: RoomDoc[];
  autoPrintDefault: boolean;
  onClose: () => void;
  onCheckInFromReservation: (res: ReservationDoc) => void;
  onPrintReceipt: (res: ReservationDoc, txs: TransactionDoc[]) => void;
  onPrintRegistrationA4: (res: ReservationDoc) => void;
  onCheckedOut: (res: ReservationDoc, autoPrint: boolean) => void;
}

type FolioTab = 'billing' | 'guest' | 'room';

export function FolioModal({
  ownerId,
  reservation,
  transactions,
  rooms,
  autoPrintDefault,
  onClose,
  onCheckInFromReservation,
  onPrintReceipt,
  onPrintRegistrationA4,
  onCheckedOut,
}: FolioModalProps) {
  const [tab, setTab] = useState<FolioTab>('billing');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmCheckout, setConfirmCheckout] = useState(false);
  const [confirmCancelCheckIn, setConfirmCancelCheckIn] = useState(false);
  const [releaseRoomOnCancelCheckIn, setReleaseRoomOnCancelCheckIn] = useState(false);
  const [confirmCancelCheckOut, setConfirmCancelCheckOut] = useState(false);

  // Payment / Refund / Charge form states
  const [txMode, setTxMode] = useState<'PAYMENT' | 'CHARGE' | 'REFUND'>('PAYMENT');
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, ''>>('Tunai');
  const [payAmount, setPayAmount] = useState('');
  const [payReceiptNo, setPayReceiptNo] = useState('');
  const [payCityLedgerRef, setPayCityLedgerRef] = useState(reservation.companyName || '');
  const [payDesc, setPayDesc] = useState('');
  const [isNegativePayment, setIsNegativePayment] = useState(false);

  const [chargeCategory, setChargeCategory] = useState('Extra Bed');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeDesc, setChargeDesc] = useState('');
  const [isNegativeCorrection, setIsNegativeCorrection] = useState(false);

  const [refundMethod, setRefundMethod] = useState<Exclude<PaymentMethod, ''>>('Tunai');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReceiptNo, setRefundReceiptNo] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Editable guest profile state
  const [salutation, setSalutation] = useState<Salutation>(reservation.salutation);
  const [firstName, setFirstName] = useState(reservation.firstName);
  const [lastName, setLastName] = useState(reservation.lastName);
  const [notes, setNotes] = useState(reservation.notes);
  const [channel, setChannel] = useState<ChannelType>(reservation.channel);
  const [companyName, setCompanyName] = useState(reservation.companyName);
  const [corporateRemarks, setCorporateRemarks] = useState(reservation.corporateRemarks);
  const [idNumber, setIdNumber] = useState(reservation.idNumber);
  const [phone, setPhone] = useState(reservation.phone);
  const [email, setEmail] = useState(reservation.email);
  const [address, setAddress] = useState(reservation.address);
  const [vehiclePlate, setVehiclePlate] = useState(reservation.vehiclePlate);

  // Stay dates / room edit state
  const [editCheckIn, setEditCheckIn] = useState(reservation.checkInDate);
  const [editCheckOut, setEditCheckOut] = useState(reservation.checkOutDate);
  const [editRate, setEditRate] = useState(String(reservation.ratePerNight));
  const [editRoomId, setEditRoomId] = useState(reservation.roomId);

  const resTxs = transactions
    .filter((t) => t.reservationId === reservation.id)
    .sort((a, b) => (b.txDate || '').localeCompare(a.txDate || ''));

  const roomMeta = ROOM_TYPE_META[reservation.roomType];
  const bedInfo = getRoomBedInfo(reservation.roomType, reservation.roomNumber);
  const statusMeta = RESERVATION_STATUS_META[reservation.status];
  const grandTotal = reservation.totalRoomCharge + reservation.totalExtraCharges;
  const taxInfo = calculateTaxBreakdown(grandTotal);
  const netPaid = reservation.totalPayments - reservation.totalRefunds;
  const balance = grandTotal - netPaid;

  const isLockedCancelled = reservation.status === 'CANCELLED';
  const liveRoom = reservation.roomId
    ? rooms.find((r) => r.id === reservation.roomId)
    : undefined;
  const isRoomOccupiedByOther = Boolean(
    liveRoom &&
      liveRoom.status === 'OCCUPIED' &&
      liveRoom.currentReservationId &&
      liveRoom.currentReservationId !== reservation.id
  );

  const handleSaveGuest = async (e: FormEvent) => {
    e.preventDefault();
    if (!firstName.trim()) {
      setFeedback({ type: 'err', text: 'First Name tidak boleh kosong.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await updateGuestDetails({
        reservation,
        salutation,
        firstName,
        lastName,
        notes,
        channel,
        companyName,
        corporateRemarks,
        idNumber,
        phone,
        email,
        address,
        vehiclePlate,
      });
      setFeedback({ type: 'ok', text: 'Data tamu & No. KTP/SIM/Paspor berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui data tamu.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddTransaction = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (txMode === 'PAYMENT') {
      const rawAmt = Math.round(Number(payAmount) || 0);
      if (rawAmt === 0) {
        setFeedback({
          type: 'err',
          text: 'Masukkan nominal pembayaran (boleh minus untuk koreksi, tidak boleh 0).',
        });
        return;
      }
      const amt = rawAmt < 0 ? rawAmt : isNegativePayment ? -Math.abs(rawAmt) : Math.abs(rawAmt);
      setBusy(true);
      try {
        await addFolioTransaction({
          ownerId,
          reservation,
          kind: 'PAYMENT',
          category:
            amt < 0
              ? 'Koreksi Pembayaran (-)'
              : balance > 0 && amt >= balance
              ? 'Pelunasan'
              : 'Pembayaran Tambahan',
          description:
            payDesc ||
            (amt < 0 ? `Koreksi minus pembayaran (${payMethod})` : `Pembayaran via ${payMethod}`),
          amount: amt,
          paymentMethod: payMethod,
          receiptNumber: payReceiptNo,
          cityLedgerRef:
            payMethod === 'City Ledger' ? payCityLedgerRef || reservation.companyName : '',
        });
        setPayAmount('');
        setPayReceiptNo('');
        setPayDesc('');
        setIsNegativePayment(false);
        setFeedback({
          type: 'ok',
          text: `${amt < 0 ? 'Koreksi pembayaran' : 'Pembayaran'} ${formatIDR(amt)} (${payMethod}) berhasil dicatat.`,
        });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal mencatat pembayaran.',
        });
      } finally {
        setBusy(false);
      }
    } else if (txMode === 'CHARGE') {
      const rawAmt = Math.round(Number(chargeAmount) || 0);
      if (rawAmt === 0) {
        setFeedback({
          type: 'err',
          text: 'Masukkan nominal biaya/koreksi (boleh minus untuk koreksi, tidak boleh 0).',
        });
        return;
      }
      const signed =
        rawAmt < 0
          ? rawAmt
          : isNegativeCorrection || chargeCategory === 'Koreksi / Diskon'
          ? -Math.abs(rawAmt)
          : Math.abs(rawAmt);
      setBusy(true);
      try {
        await addFolioTransaction({
          ownerId,
          reservation,
          kind: 'CHARGE',
          category: chargeCategory,
          description: chargeDesc || (signed < 0 ? `Koreksi minus ${chargeCategory}` : chargeCategory),
          amount: signed,
          paymentMethod: '',
          receiptNumber: '',
          cityLedgerRef: '',
        });
        setChargeAmount('');
        setChargeDesc('');
        setIsNegativeCorrection(false);
        setFeedback({
          type: 'ok',
          text: `${signed < 0 ? 'Posting minus / koreksi' : 'Biaya tambahan'} ${formatIDR(signed)} berhasil ditambahkan.`,
        });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal menambahkan biaya/koreksi.',
        });
      } finally {
        setBusy(false);
      }
    } else {
      const amt = Math.round(Number(refundAmount) || 0);
      if (amt <= 0) {
        setFeedback({ type: 'err', text: 'Masukkan nominal refund yang valid.' });
        return;
      }
      setBusy(true);
      try {
        await addFolioTransaction({
          ownerId,
          reservation,
          kind: 'REFUND',
          category: 'Refund',
          description: refundReason || `Pengembalian dana (${refundMethod})`,
          amount: amt,
          paymentMethod: refundMethod,
          receiptNumber: refundReceiptNo,
          cityLedgerRef: '',
        });
        setRefundAmount('');
        setRefundReceiptNo('');
        setRefundReason('');
        setFeedback({ type: 'ok', text: `Refund ${formatIDR(amt)} berhasil dicatat.` });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal mencatat refund.',
        });
      } finally {
        setBusy(false);
      }
    }
  };

  const handleSaveRoomDates = async (e: FormEvent) => {
    e.preventDefault();
    if (editCheckOut <= editCheckIn) {
      setFeedback({ type: 'err', text: 'Tanggal check-out harus setelah check-in.' });
      return;
    }
    const targetRoom = rooms.find((r) => r.id === editRoomId) || null;
    setBusy(true);
    setFeedback(null);
    try {
      await updateStayDatesAndRoom(
        reservation,
        targetRoom,
        targetRoom ? targetRoom.type : reservation.roomType,
        editCheckIn,
        editCheckOut,
        Number(editRate) || 0
      );
      setFeedback({ type: 'ok', text: 'Tanggal menginap / kamar berhasil diperbarui.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui jadwal kamar.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCheckOut = async () => {
    setBusy(true);
    try {
      await performCheckOut(reservation);
      onCheckedOut(reservation, autoPrintDefault);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal melakukan check-out.',
      });
      setBusy(false);
    }
  };

  const handleConfirmCancel = async () => {
    setBusy(true);
    try {
      await cancelReservation(reservation);
      onClose();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membatalkan reservasi.',
      });
      setBusy(false);
    }
  };

  const handleConfirmCancelCheckIn = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await cancelCheckIn(reservation, releaseRoomOnCancelCheckIn);
      setConfirmCancelCheckIn(false);
      setReleaseRoomOnCancelCheckIn(false);
      setFeedback({
        type: 'ok',
        text: releaseRoomOnCancelCheckIn
          ? 'Check-In dibatalkan. Status reservasi kembali ke RESERVED dan kamar dilepas (READY).'
          : 'Check-In dibatalkan. Status reservasi kembali ke RESERVED dan kamar kembali DIPESAN (BOOKED).',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membatalkan check-in.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCancelCheckOut = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await cancelCheckOut(reservation, liveRoom);
      setConfirmCancelCheckOut(false);
      setFeedback({
        type: 'ok',
        text: `Check-Out dibatalkan. Tamu kembali berstatus CHECKED IN${
          reservation.roomNumber ? ` dan Kamar ${reservation.roomNumber} menjadi TERISI (OCCUPIED)` : ''
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membatalkan check-out.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-xl border border-[#E2E8F0] shadow-xl my-auto overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#64748B] mb-1">
              <span className="font-mono font-semibold text-[#111827]">
                {reservation.bookingCode}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusMeta.textClass}`}>{statusMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>
                {reservation.roomNumber ? `Kamar ${reservation.roomNumber}` : 'Belum ada kamar'} (
                {bedInfo.label} · {bedInfo.bedLabel} · Lt. {roomMeta.floor})
              </span>
            </div>
            <h2 className="text-lg font-semibold text-[#111827]">{reservation.fullName}</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {reservation.channel}
              {reservation.channel === 'Corporate' && reservation.companyName
                ? ` — ${reservation.companyName}`
                : ''}{' '}
              · {formatDateID(reservation.checkInDate)} s/d {formatDateID(reservation.checkOutDate)}{' '}
              ({reservation.nights} mlm)
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={() => onPrintRegistrationA4(reservation)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Form A4
            </button>
            <button
              onClick={() => onPrintReceipt(reservation, resTxs)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Struk
            </button>
            <button
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]"
              aria-label="Tutup folio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-nav Tabs + Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
          <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/60 rounded-lg">
            {(
              [
                ['billing', 'Billing & Pembayaran'],
                ['guest', 'Edit Nama & Data Tamu'],
                ['room', 'Kamar & Jadwal'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setFeedback(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === key
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {reservation.status === 'RESERVED' && (
              <>
                <button
                  onClick={() => onCheckInFromReservation(reservation)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] whitespace-nowrap"
                >
                  Proses Check-In
                </button>
                <button
                  onClick={() => setConfirmCancel(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#BE123C] border border-[#FECDD3] bg-[#FFF1F2] rounded-lg hover:bg-[#FFE4E6] whitespace-nowrap"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel Reservasi
                </button>
              </>
            )}
            {reservation.status === 'CHECKED_IN' && (
              <>
                <button
                  onClick={() => {
                    setConfirmCancelCheckIn(true);
                    setConfirmCheckout(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#B45309] border border-[#FDE68A] bg-[#FFFBEB] rounded-lg hover:bg-[#FEF3C7] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Cancel Check-In
                </button>
                <button
                  onClick={() => {
                    setConfirmCheckout(true);
                    setConfirmCancelCheckIn(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Check-Out Kamar
                </button>
              </>
            )}
            {reservation.status === 'CHECKED_OUT' && (
              <button
                onClick={() => setConfirmCancelCheckOut(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#B45309] border border-[#FDE68A] bg-[#FFFBEB] rounded-lg hover:bg-[#FEF3C7] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Cancel Check-Out
              </button>
            )}
          </div>
        </div>

        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
          {feedback && (
            <div
              className={`text-xs px-3.5 py-2.5 rounded-lg border ${
                feedback.type === 'ok'
                  ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                  : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Inline Confirmations (no window.confirm) */}
          {confirmCancel && (
            <div className="p-4 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#881337]">
                Batalkan reservasi {reservation.bookingCode} atas nama {reservation.fullName}? Kamar
                akan kembali menjadi READY.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setConfirmCancel(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                >
                  Kembali
                </button>
                <button
                  onClick={handleConfirmCancel}
                  disabled={busy}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#BE123C] rounded-md"
                >
                  {busy ? 'Membatalkan...' : 'Ya, Cancel Reservasi'}
                </button>
              </div>
            </div>
          )}

          {confirmCheckout && (
            <div className="p-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#1E3A8A]">
                <p className="font-semibold">
                  Konfirmasi Check-Out Kamar {reservation.roomNumber}?
                </p>
                <p className="mt-0.5">
                  Status kamar {reservation.roomNumber} akan otomatis berubah menjadi{' '}
                  <strong className="text-[#BE123C]">DIRTY (Kotor)</strong> sampai dibersihkan.
                  {balance > 0 && (
                    <span className="text-[#BE123C] font-semibold">
                      {' '}
                      Sisa tagihan masih {formatIDR(balance)}.
                    </span>
                  )}
                  {balance < 0 && (
                    <span className="text-[#0F5C4D] font-semibold">
                      {' '}
                      Lebih bayar (sisa pembayaran) sebesar {formatIDR(Math.abs(balance))}.
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setConfirmCheckout(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmCheckOut}
                  disabled={busy}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md"
                >
                  {busy ? 'Memproses...' : 'Ya, Check-Out Sekarang'}
                </button>
              </div>
            </div>
          )}

          {confirmCancelCheckIn && (
            <div className="p-4 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#78350F]">
                  <p className="font-semibold">
                    Batalkan Check-In {reservation.fullName} (Kamar {reservation.roomNumber || '-'})?
                  </p>
                  <p className="mt-0.5">
                    Status tamu akan dikembalikan menjadi <strong>RESERVED</strong>. Pembayaran dan
                    riwayat folio tetap tersimpan.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setConfirmCancelCheckIn(false);
                      setReleaseRoomOnCancelCheckIn(false);
                    }}
                    className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                  >
                    Kembali
                  </button>
                  <button
                    onClick={handleConfirmCancelCheckIn}
                    disabled={busy}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#B45309] rounded-md hover:bg-[#92400E]"
                  >
                    {busy ? 'Memproses...' : 'Ya, Cancel Check-In'}
                  </button>
                </div>
              </div>
              {reservation.roomId && (
                <label className="inline-flex items-center gap-2 text-xs text-[#78350F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={releaseRoomOnCancelCheckIn}
                    onChange={(e) => setReleaseRoomOnCancelCheckIn(e.target.checked)}
                    className="rounded border-[#D97706] text-[#B45309] focus:ring-[#B45309]"
                  />
                  <span>
                    Lepas nomor kamar {reservation.roomNumber} (status kamar langsung jadi{' '}
                    <strong>READY</strong>; jika tidak dicentang kamar kembali{' '}
                    <strong>BOOKED</strong>)
                  </span>
                </label>
              )}
            </div>
          )}

          {confirmCancelCheckOut && (
            <div className="p-4 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#78350F]">
                <p className="font-semibold">
                  Batalkan Check-Out {reservation.fullName} (Kamar {reservation.roomNumber || '-'})?
                </p>
                {isRoomOccupiedByOther ? (
                  <p className="mt-0.5 text-[#BE123C] font-medium">
                    Kamar {liveRoom?.number} saat ini sedang terisi oleh{' '}
                    {liveRoom?.currentGuestName || 'tamu lain'}. Kosongkan atau pindahkan tamu
                    tersebut dulu sebelum membatalkan check-out.
                  </p>
                ) : (
                  <p className="mt-0.5">
                    Status tamu akan dikembalikan menjadi <strong>CHECKED IN</strong>
                    {reservation.roomNumber && (
                      <>
                        {' '}
                        dan Kamar {reservation.roomNumber} kembali menjadi{' '}
                        <strong>TERISI (OCCUPIED)</strong>
                      </>
                    )}
                    .
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setConfirmCancelCheckOut(false)}
                  className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-md"
                >
                  Kembali
                </button>
                <button
                  onClick={handleConfirmCancelCheckOut}
                  disabled={busy || isRoomOccupiedByOther}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#B45309] rounded-md hover:bg-[#92400E] disabled:opacity-50"
                >
                  {busy ? 'Memproses...' : 'Ya, Cancel Check-Out'}
                </button>
              </div>
            </div>
          )}

          {tab === 'billing' && (
            <div className="space-y-6">
              {/* Billing Summary Metrics Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="border border-[#E2E8F0] rounded-lg p-3.5">
                  <p className="text-xs text-[#64748B]">Total Tagihan (incl. 21%)</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#111827] mt-1">
                    {formatIDR(grandTotal)}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 font-mono">
                    DPP {formatIDR(taxInfo.base)}
                  </p>
                </div>
                <div className="border border-[#E2E8F0] rounded-lg p-3.5">
                  <p className="text-xs text-[#64748B]">Total Pembayaran</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#15803D] mt-1">
                    {formatIDR(reservation.totalPayments)}
                  </p>
                </div>
                <div className="border border-[#E2E8F0] rounded-lg p-3.5">
                  <p className="text-xs text-[#64748B]">Total Refund</p>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#BE123C] mt-1">
                    {formatIDR(reservation.totalRefunds)}
                  </p>
                </div>
                <div
                  className={`border rounded-lg p-3.5 ${
                    balance < 0
                      ? 'border-[#A7F3D0] bg-[#ECF5F3]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  }`}
                >
                  <p className="text-xs text-[#64748B]">
                    {balance > 0
                      ? 'Sisa Tagihan'
                      : balance < 0
                      ? 'Sisa Pembayaran (Lebih Bayar)'
                      : 'Status Pembayaran'}
                  </p>
                  <p
                    className={`font-mono tabular-nums text-base font-semibold mt-1 ${
                      balance > 0
                        ? 'text-[#B45309]'
                        : balance < 0
                        ? 'text-[#0F5C4D]'
                        : 'text-[#15803D]'
                    }`}
                  >
                    {balance > 0
                      ? formatIDR(balance)
                      : balance < 0
                      ? formatIDR(Math.abs(balance))
                      : 'LUNAS'}
                  </p>
                  {balance < 0 && (
                    <p className="text-[11px] text-[#0F5C4D] mt-0.5">
                      LUNAS · Dapat di-refund / saldo tamu
                    </p>
                  )}
                </div>
              </div>

              {/* Add Payment / Charge / Refund Form (Multiple times supported!) */}
              {!isLockedCancelled && (
                <div className="border border-[#E2E8F0] rounded-lg p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#111827]">
                      Tambah Transaksi Folio (Bisa Ditambahkan Berkali-Kali)
                    </h3>
                    <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                      <button
                        type="button"
                        onClick={() => setTxMode('PAYMENT')}
                        className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                          txMode === 'PAYMENT'
                            ? 'bg-white text-[#0F5C4D] shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        + Pembayaran
                      </button>
                      <button
                        type="button"
                        onClick={() => setTxMode('CHARGE')}
                        className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                          txMode === 'CHARGE'
                            ? 'bg-white text-[#111827] shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        + Biaya / Koreksi
                      </button>
                      <button
                        type="button"
                        onClick={() => setTxMode('REFUND')}
                        className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                          txMode === 'REFUND'
                            ? 'bg-white text-[#BE123C] shadow-xs'
                            : 'text-[#64748B]'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3 inline mr-1" />
                        Refund
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleAddTransaction} className="space-y-3">
                    {txMode === 'PAYMENT' && (
                      <>
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Metode Pembayaran
                            </label>
                            <select
                              value={payMethod}
                              onChange={(e) =>
                                setPayMethod(e.target.value as Exclude<PaymentMethod, ''>)
                              }
                              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                            >
                              {PAYMENT_METHODS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Nominal (Rp) — boleh minus
                            </label>
                            <input
                              type="number"
                              step="any"
                              required
                              value={payAmount}
                              onChange={(e) => setPayAmount(e.target.value)}
                              placeholder={balance > 0 ? String(balance) : 'Contoh: -50000'}
                              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Nomor Receipt {payMethod === 'Tunai' ? '(Tunai)' : ''}
                            </label>
                            <input
                              type="text"
                              maxLength={60}
                              value={payReceiptNo}
                              onChange={(e) => setPayReceiptNo(e.target.value)}
                              placeholder="Mis. RCP-002"
                              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                            />
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                          {payMethod === 'City Ledger' && (
                            <div>
                              <label className="block text-xs font-medium text-[#334155] mb-1">
                                Nama Perusahaan / Ref. City Ledger
                              </label>
                              <input
                                type="text"
                                maxLength={150}
                                value={payCityLedgerRef}
                                onChange={(e) => setPayCityLedgerRef(e.target.value)}
                                placeholder="Nama perusahaan penjamin"
                                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                              />
                            </div>
                          )}
                          <div className={payMethod === 'City Ledger' ? '' : 'sm:col-span-2'}>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Keterangan
                            </label>
                            <input
                              type="text"
                              maxLength={300}
                              value={payDesc}
                              onChange={(e) => setPayDesc(e.target.value)}
                              placeholder="Pelunasan kamar, deposit tambahan, dll."
                              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isNegativePayment || Number(payAmount) < 0}
                              onChange={(e) => setIsNegativePayment(e.target.checked)}
                              className="rounded border-[#CBD5E1]"
                            />
                            Posting minus (koreksi / pengurangan pembayaran)
                          </label>
                          {payAmount !== '' && Number(payAmount) !== 0 && (
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isNegativePayment || Number(payAmount) < 0
                                  ? 'text-[#BE123C]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              Akan dicatat:{' '}
                              {formatIDR(
                                Number(payAmount) < 0
                                  ? Number(payAmount)
                                  : isNegativePayment
                                  ? -Math.abs(Number(payAmount))
                                  : Math.abs(Number(payAmount))
                              )}
                            </span>
                          )}
                        </div>
                      </>
                    )}

                    {txMode === 'CHARGE' && (
                      <>
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Kategori
                            </label>
                            <select
                              value={chargeCategory}
                              onChange={(e) => setChargeCategory(e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                            >
                              {CHARGE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Nominal (Rp) — boleh minus
                            </label>
                            <input
                              type="number"
                              step="any"
                              required
                              value={chargeAmount}
                              onChange={(e) => setChargeAmount(e.target.value)}
                              placeholder="50000 atau -50000"
                              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#334155] mb-1">
                              Keterangan
                            </label>
                            <input
                              type="text"
                              maxLength={300}
                              value={chargeDesc}
                              onChange={(e) => setChargeDesc(e.target.value)}
                              placeholder="Rincian biaya atau alasan koreksi"
                              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={
                                isNegativeCorrection ||
                                chargeCategory === 'Koreksi / Diskon' ||
                                Number(chargeAmount) < 0
                              }
                              onChange={(e) => setIsNegativeCorrection(e.target.checked)}
                              className="rounded border-[#CBD5E1]"
                            />
                            Posting minus / pengurangan (koreksi atau diskon pada tagihan)
                          </label>
                          {chargeAmount !== '' && Number(chargeAmount) !== 0 && (
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                Number(chargeAmount) < 0 ||
                                isNegativeCorrection ||
                                chargeCategory === 'Koreksi / Diskon'
                                  ? 'text-[#BE123C]'
                                  : 'text-[#111827]'
                              }`}
                            >
                              Akan dicatat:{' '}
                              {formatIDR(
                                Number(chargeAmount) < 0
                                  ? Number(chargeAmount)
                                  : isNegativeCorrection ||
                                    chargeCategory === 'Koreksi / Diskon'
                                  ? -Math.abs(Number(chargeAmount))
                                  : Math.abs(Number(chargeAmount))
                              )}
                            </span>
                          )}
                        </div>
                      </>
                    )}

                    {txMode === 'REFUND' && (
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Metode Refund
                          </label>
                          <select
                            value={refundMethod}
                            onChange={(e) =>
                              setRefundMethod(e.target.value as Exclude<PaymentMethod, ''>)
                            }
                            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                          >
                            {PAYMENT_METHODS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Nominal Refund (Rp)
                          </label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={refundAmount}
                            onChange={(e) => setRefundAmount(e.target.value)}
                            placeholder="0"
                            className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            No. Receipt Refund
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={refundReceiptNo}
                            onChange={(e) => setRefundReceiptNo(e.target.value)}
                            placeholder="Mis. RFD-001"
                            className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#334155] mb-1">
                            Alasan Refund
                          </label>
                          <input
                            type="text"
                            maxLength={300}
                            value={refundReason}
                            onChange={(e) => setRefundReason(e.target.value)}
                            placeholder="Deposit kembali / pembatalan malam"
                            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-60 whitespace-nowrap ${
                          txMode === 'REFUND'
                            ? 'bg-[#BE123C] hover:bg-[#9F1239]'
                            : 'bg-[#0F5C4D] hover:bg-[#0B473B]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {busy
                          ? 'Menyimpan...'
                          : txMode === 'PAYMENT'
                          ? 'Simpan Pembayaran'
                          : txMode === 'CHARGE'
                          ? 'Tambahkan ke Tagihan'
                          : 'Simpan Refund'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Ledger Table */}
              <div>
                <h3 className="text-xs font-semibold text-[#111827] mb-2">
                  Riwayat Tagihan, Pembayaran & Refund
                </h3>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                      <tr>
                        <th className="py-2.5 px-3 text-left font-medium">Tanggal</th>
                        <th className="py-2.5 px-3 text-left font-medium">Jenis</th>
                        <th className="py-2.5 px-3 text-left font-medium">Keterangan</th>
                        <th className="py-2.5 px-3 text-left font-medium">Metode / Receipt</th>
                        <th className="py-2.5 px-3 text-right font-medium">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      <tr>
                        <td className="py-2.5 px-3 font-mono text-[#475569]">
                          {formatDateID(reservation.checkInDate)}
                        </td>
                        <td className="py-2.5 px-3 font-medium">KAMAR</td>
                        <td className="py-2.5 px-3">
                          {roomMeta.label} ({reservation.nights} mlm ×{' '}
                          {formatIDR(reservation.ratePerNight)}) · incl. Tax & Svc 21%
                        </td>
                        <td className="py-2.5 px-3 text-[#64748B]">-</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                          {formatIDR(reservation.totalRoomCharge)}
                        </td>
                      </tr>
                      {resTxs.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-2.5 px-3 font-mono text-[#475569]">
                            {formatDateID(tx.txDate)}
                          </td>
                          <td
                            className={`py-2.5 px-3 font-semibold ${
                              tx.kind === 'REFUND' || tx.amount < 0
                                ? 'text-[#BE123C]'
                                : tx.kind === 'PAYMENT'
                                ? 'text-[#15803D]'
                                : 'text-[#334155]'
                            }`}
                          >
                            {tx.kind}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium">{tx.category}</span>
                            {tx.description && (
                              <span className="text-[#64748B]"> — {tx.description}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-[#475569]">
                            {tx.paymentMethod || '-'}
                            {tx.receiptNumber && (
                              <span className="font-mono text-[#111827]">
                                {' '}
                                · {tx.receiptNumber}
                              </span>
                            )}
                            {tx.cityLedgerRef && (
                              <span className="text-[#64748B]"> ({tx.cityLedgerRef})</span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                              tx.kind === 'REFUND' || tx.amount < 0
                                ? 'text-[#BE123C]'
                                : tx.kind === 'PAYMENT'
                                ? 'text-[#15803D]'
                                : 'text-[#111827]'
                            }`}
                          >
                            {tx.kind === 'REFUND'
                              ? `-${formatIDR(tx.amount)}`
                              : formatIDR(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'guest' && (
            <form onSubmit={handleSaveGuest} className="space-y-4">
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-3 sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1">Gelar</label>
                  <select
                    value={salutation}
                    onChange={(e) => setSalutation(e.target.value as Salutation)}
                    className="w-full px-2.5 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="Mr">Mr</option>
                    <option value="Mrs">Mrs</option>
                  </select>
                </div>
                <div className="col-span-9 sm:col-span-5">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    First Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div className="col-span-12 sm:col-span-5">
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Last Name
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Catatan Reservasi
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    No. KTP / SIM / Paspor (Fleksibel)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder="Isi kapan saja setelah check-in"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    No. Plat Kendaraan
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Sumber (Channel)
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as ChannelType)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  {isOtaHidePriceChannel(channel) && (
                    <p className="text-[11px] text-[#B45309] mt-1">
                      Harga kamar disembunyikan saat cetak Form A4 untuk {channel}.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    No. HP / Telepon
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Alamat Email Tamu
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Alamat Tamu
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>

              {channel === 'Corporate' && (
                <div className="grid sm:grid-cols-2 gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Nama Perusahaan
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155] mb-1">
                      Remarks Corporate
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={corporateRemarks}
                      onChange={(e) => setCorporateRemarks(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || isLockedCancelled}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy ? 'Menyimpan...' : 'Simpan Perubahan Data Tamu'}
                </button>
              </div>
            </form>
          )}

          {tab === 'room' && (
            <form onSubmit={handleSaveRoomDates} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Nomor Kamar
                  </label>
                  <select
                    value={editRoomId}
                    onChange={(e) => setEditRoomId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg bg-white"
                  >
                    <option value="">-- Belum ditentukan --</option>
                    {rooms
                      .filter((r) => r.status === 'READY' || r.id === reservation.roomId)
                      .sort((a, b) => Number(a.number) - Number(b.number))
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          Kamar {r.number} — {getRoomBedInfo(r.type, r.number).label} (
                          {getRoomBedInfo(r.type, r.number).bedLabel} · Lt. {r.floor} · {r.status})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Harga / Malam (incl. 21%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editRate}
                    onChange={(e) => setEditRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Tanggal Check-In
                  </label>
                  <input
                    type="date"
                    value={editCheckIn}
                    onChange={(e) => setEditCheckIn(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Tanggal Check-Out
                  </label>
                  <input
                    type="date"
                    value={editCheckOut}
                    onChange={(e) => setEditCheckOut(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || isLockedCancelled}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy ? 'Menyimpan...' : 'Perbarui Kamar & Jadwal'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
