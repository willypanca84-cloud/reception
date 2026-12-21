import { useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  ChannelType,
  PaymentMethod,
  ReservationDoc,
  RoomDoc,
  RoomTypeKey,
  Salutation,
} from '../types/hotel';
import {
  addDaysISO,
  calculateNights,
  calculateTaxBreakdown,
  CHANNELS,
  formatIDR,
  getRoomBedInfo,
  getTodayISO,
  isOtaHidePriceChannel,
  PAYMENT_METHODS,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';
import {
  createReservationOrCheckIn,
  performCheckInFromReservation,
} from '../services/hotelService';

interface BookingModalProps {
  ownerId: string;
  rooms: RoomDoc[];
  mode: 'RESERVE' | 'WALK_IN' | 'CHECK_IN_FROM_RESERVATION';
  initialRoom?: RoomDoc | null;
  sourceReservation?: ReservationDoc | null;
  autoPrintDefault: boolean;
  onClose: () => void;
  onCompleted: (result: {
    reservationId: string;
    mode: 'RESERVED' | 'CHECKED_IN';
    shouldAutoPrint: boolean;
  }) => void;
}

export function BookingModal({
  ownerId,
  rooms,
  mode,
  initialRoom,
  sourceReservation,
  autoPrintDefault,
  onClose,
  onCompleted,
}: BookingModalProps) {
  const today = getTodayISO();
  const isFromRes = mode === 'CHECK_IN_FROM_RESERVATION' && Boolean(sourceReservation);
  const isCheckIn = mode === 'WALK_IN' || isFromRes;

  const [salutation, setSalutation] = useState<Salutation>(sourceReservation?.salutation || 'Mr');
  const [firstName, setFirstName] = useState(sourceReservation?.firstName || '');
  const [lastName, setLastName] = useState(sourceReservation?.lastName || '');
  // Catatan Reservasi explicitly placed directly BELOW First Name & Last Name
  const [notes, setNotes] = useState(sourceReservation?.notes || '');

  const [channel, setChannel] = useState<ChannelType>(sourceReservation?.channel || 'Walk-in');
  const [companyName, setCompanyName] = useState(sourceReservation?.companyName || '');
  const [corporateRemarks, setCorporateRemarks] = useState(
    sourceReservation?.corporateRemarks || ''
  );

  const initialRoomType: RoomTypeKey =
    initialRoom?.type || sourceReservation?.roomType || 'SUPERIOR_TWIN';
  const [roomType, setRoomType] = useState<RoomTypeKey>(initialRoomType);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    initialRoom?.id || sourceReservation?.roomId || ''
  );

  const [checkInDate, setCheckInDate] = useState(
    sourceReservation?.checkInDate || today
  );
  const [checkOutDate, setCheckOutDate] = useState(
    sourceReservation?.checkOutDate || addDaysISO(today, 1)
  );
  const [ratePerNight, setRatePerNight] = useState<string>(
    String(
      sourceReservation?.ratePerNight ??
        initialRoom?.rate ??
        ROOM_TYPE_META[initialRoomType].defaultRate
    )
  );

  // Guest contact & flexible ID
  const [idNumber, setIdNumber] = useState(sourceReservation?.idNumber || '');
  const [phone, setPhone] = useState(sourceReservation?.phone || '');
  const [email, setEmail] = useState(sourceReservation?.email || '');
  const [address, setAddress] = useState(sourceReservation?.address || '');
  const [vehiclePlate, setVehiclePlate] = useState(sourceReservation?.vehiclePlate || '');

  // Optional initial payment / deposit
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<Exclude<PaymentMethod, ''>>('Tunai');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [cityLedgerRef, setCityLedgerRef] = useState('');
  const [autoPrint, setAutoPrint] = useState(autoPrintDefault);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const availableRooms = useMemo(() => {
    return rooms
      .filter((r) => {
        const isCurrentAssigned = sourceReservation && r.id === sourceReservation.roomId;
        const isSameType = r.type === roomType;
        if (!isSameType) return false;
        if (isCurrentAssigned) return true;
        return r.status === 'READY';
      })
      .sort((a, b) => Number(a.number) - Number(b.number));
  }, [rooms, roomType, sourceReservation]);

  const nights = calculateNights(checkInDate, checkOutDate);
  const numericRate = Math.max(0, Number(ratePerNight) || 0);
  const totalRoomCharge = nights * numericRate;
  const taxInfo = calculateTaxBreakdown(totalRoomCharge);

  const handleRoomTypeChange = (nextType: RoomTypeKey) => {
    setRoomType(nextType);
    setSelectedRoomId('');
    setRatePerNight(String(ROOM_TYPE_META[nextType].defaultRate));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!firstName.trim()) {
      setErrorMsg('First Name tamu wajib diisi.');
      return;
    }

    if (checkOutDate <= checkInDate) {
      setErrorMsg('Tanggal keberangkatan harus setelah tanggal kedatangan.');
      return;
    }

    if (channel === 'Corporate' && !companyName.trim()) {
      setErrorMsg('Nama Perusahaan wajib diisi untuk channel Corporate.');
      return;
    }

    const chosenRoom = rooms.find((r) => r.id === selectedRoomId) || null;
    if (isCheckIn && !chosenRoom) {
      setErrorMsg('Silakan pilih nomor kamar yang berstatus READY untuk proses Check-In.');
      return;
    }

    setSubmitting(true);
    try {
      const initPay = Math.max(0, Number(payAmount) || 0);
      if (isFromRes && sourceReservation && chosenRoom) {
        await performCheckInFromReservation({
          reservation: sourceReservation,
          salutation,
          firstName,
          lastName,
          notes,
          channel,
          companyName,
          corporateRemarks,
          room: chosenRoom,
          checkInDate,
          checkOutDate,
          ratePerNight: numericRate,
          idNumber,
          phone,
          email,
          address,
          vehiclePlate,
          initialPaymentAmount: initPay,
          initialPaymentMethod: initPay > 0 ? payMethod : '',
          initialReceiptNumber: receiptNumber,
          initialCityLedgerRef: cityLedgerRef || companyName,
        });
        onCompleted({
          reservationId: sourceReservation.id,
          mode: 'CHECKED_IN',
          shouldAutoPrint: autoPrint && initPay > 0,
        });
      } else {
        const resId = await createReservationOrCheckIn({
          ownerId,
          mode: mode === 'WALK_IN' ? 'CHECKED_IN' : 'RESERVED',
          salutation,
          firstName,
          lastName,
          notes,
          channel,
          companyName,
          corporateRemarks,
          roomType,
          room: chosenRoom,
          checkInDate,
          checkOutDate,
          ratePerNight: numericRate,
          idNumber,
          phone,
          email,
          address,
          vehiclePlate,
          initialPaymentAmount: initPay,
          initialPaymentMethod: initPay > 0 ? payMethod : '',
          initialReceiptNumber: receiptNumber,
          initialCityLedgerRef: cityLedgerRef || companyName,
        });
        onCompleted({
          reservationId: resId,
          mode: mode === 'WALK_IN' ? 'CHECKED_IN' : 'RESERVED',
          shouldAutoPrint: autoPrint && mode === 'WALK_IN',
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center overflow-y-auto p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white rounded-xl border border-[#E2E8F0] shadow-xl my-auto overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-base font-semibold text-[#111827]">
              {mode === 'RESERVE' && 'Buat Reservasi Kamar Baru'}
              {mode === 'WALK_IN' && 'Check-In Tamu Langsung (Walk-In)'}
              {isFromRes && `Proses Check-In — ${sourceReservation?.bookingCode}`}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Harga kamar sudah termasuk Pajak & Pelayanan 21%.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {errorMsg && (
            <div className="text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          {/* 1. Guest Name & Catatan Reservasi directly underneath */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#0F5C4D] tracking-wide">
              1. Identitas Tamu & Catatan Reservasi
            </h3>
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-3 sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1">Gelar</label>
                <select
                  value={salutation}
                  onChange={(e) => setSalutation(e.target.value as Salutation)}
                  className="w-full px-2.5 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                >
                  <option value="Mr">Mr</option>
                  <option value="Mrs">Mrs</option>
                </select>
              </div>
              <div className="col-span-9 sm:col-span-5">
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  First Name <span className="text-[#BE123C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Nama depan"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div className="col-span-12 sm:col-span-5">
                <label className="block text-xs font-medium text-[#334155] mb-1">Last Name</label>
                <input
                  type="text"
                  maxLength={80}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Nama belakang"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
            </div>

            {/* Catatan Reservasi explicitly placed right BELOW First Name & Last Name */}
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1">
                Catatan Reservasi
              </label>
              <textarea
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Permintaan khusus tamu, waktu kedatangan, twin/king preference, dll."
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
              />
            </div>
          </div>

          {/* 2. Channel / Sumber & Corporate */}
          <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F5C4D] tracking-wide">
              2. Sumber Reservasi (Channel) & Kamar
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Sumber (Channel)
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ChannelType)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                >
                  {CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
                {isOtaHidePriceChannel(channel) && (
                  <p className="text-[11px] text-[#B45309] mt-1">
                    Harga kamar otomatis disembunyikan saat cetak Registration Form A4.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">Tipe Kamar</label>
                <select
                  value={roomType}
                  onChange={(e) => handleRoomTypeChange(e.target.value as RoomTypeKey)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                >
                  {(['SUPERIOR_TWIN', 'DELUXE_KING', 'SUITE_KING'] as RoomTypeKey[]).map((key) => (
                    <option key={key} value={key}>
                      {ROOM_TYPE_META[key].label} ({ROOM_TYPE_META[key].bedLabel}) · Lt.{' '}
                      {ROOM_TYPE_META[key].floor} — {formatIDR(ROOM_TYPE_META[key].defaultRate)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {channel === 'Corporate' && (
              <div className="grid sm:grid-cols-2 gap-3 p-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Nama Perusahaan (Corporate) <span className="text-[#BE123C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Contoh: PT Maju Jaya"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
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
                    placeholder="Catatan kontrak / tagihan / PIC corporate"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                  />
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Pilih Nomor Kamar {isCheckIn ? <span className="text-[#BE123C]">*</span> : '(Opsional)'}
                </label>
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white font-mono focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                >
                  <option value="">
                    {isCheckIn ? '-- Pilih kamar READY --' : '-- Tentukan nanti --'}
                  </option>
                  {availableRooms.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      Kamar {rm.number} — {getRoomBedInfo(rm.type, rm.number).bedLabel} (Lt.{' '}
                      {rm.floor} · {rm.status})
                    </option>
                  ))}
                </select>
                {availableRooms.length === 0 && (
                  <p className="text-[11px] text-[#BE123C] mt-1">
                    Tidak ada kamar READY untuk tipe ini.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Kedatangan
                </label>
                <input
                  type="date"
                  required
                  value={checkInDate}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Keberangkatan
                </label>
                <input
                  type="date"
                  required
                  value={checkOutDate}
                  min={addDaysISO(checkInDate, 1)}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Harga / Malam (incl. Pajak & Pelayanan 21%)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={ratePerNight}
                  onChange={(e) => setRatePerNight(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div className="text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3.5 py-2">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Estimasi {nights} malam:</span>
                  <span className="font-mono font-semibold text-[#111827] tabular-nums">
                    {formatIDR(totalRoomCharge)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-[#64748B] mt-0.5">
                  <span>DPP {formatIDR(taxInfo.base)}</span>
                  <span>Pajak & Svc 21%: {formatIDR(taxInfo.taxAndService)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Contact, Vehicle Plate, Flexible KTP */}
          <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F5C4D] tracking-wide">
              3. Kontak, Alamat & Identitas (Fleksibel)
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  No. KTP / SIM / Paspor{' '}
                  <span className="font-normal text-[#64748B]">(Opsional / bisa menyusul)</span>
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="Dapat diisi setelah check-in"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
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
                  placeholder="Contoh: B 1234 XYZ"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  No. HP / WhatsApp
                </label>
                <input
                  type="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08xx..."
                  className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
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
                  placeholder="tamu@email.com"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Alamat Tamu
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Alamat lengkap tamu"
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
            </div>
          </div>

          {/* 4. Optional Initial Payment / Deposit */}
          <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-semibold text-[#0F5C4D] tracking-wide">
              4. Pembayaran Awal / Deposit (Opsional)
            </h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Metode Pembayaran
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as Exclude<PaymentMethod, ''>)}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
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
                  Nominal Bayar (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Nomor Receipt {payMethod === 'Tunai' ? '(Tunai)' : ''}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value)}
                  placeholder="Contoh: RCP-001"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
            </div>
            {Number(payAmount) > 0 && (
              <div
                className={`text-xs px-3.5 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                  Number(payAmount) > totalRoomCharge
                    ? 'bg-[#ECF5F3] border-[#A7F3D0] text-[#0F5C4D]'
                    : Number(payAmount) === totalRoomCharge
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                }`}
              >
                <span className="font-medium">
                  {Number(payAmount) > totalRoomCharge
                    ? 'Pembayaran melebihi tagihan kamar · Sisa Pembayaran (Lebih Bayar)'
                    : Number(payAmount) === totalRoomCharge
                    ? 'Pembayaran sesuai total tagihan kamar (Lunas)'
                    : 'Sisa Tagihan Kamar'}
                </span>
                <span className="font-mono tabular-nums font-semibold">
                  {Number(payAmount) > totalRoomCharge
                    ? formatIDR(Number(payAmount) - totalRoomCharge)
                    : Number(payAmount) === totalRoomCharge
                    ? formatIDR(0)
                    : formatIDR(totalRoomCharge - Number(payAmount))}
                </span>
              </div>
            )}
            {payMethod === 'City Ledger' && (
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Referensi / Perusahaan City Ledger
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={cityLedgerRef}
                  onChange={(e) => setCityLedgerRef(e.target.value)}
                  placeholder={companyName || 'Nama perusahaan / penjamin tagihan'}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                />
              </div>
            )}

            {isCheckIn && (
              <label className="inline-flex items-center gap-2 text-xs text-[#334155] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoPrint}
                  onChange={(e) => setAutoPrint(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Buka pratinjau cetak struk otomatis setelah check-in
              </label>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {submitting
                ? 'Menyimpan...'
                : mode === 'RESERVE'
                ? 'Simpan Reservasi'
                : 'Proses Check-In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
