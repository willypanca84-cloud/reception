import { useMemo, useState } from 'react';
import { Calendar, CalendarPlus, FileText, Printer, Search, X } from 'lucide-react';
import type { ReservationDoc, ReservationStatus, RoomDoc } from '../types/hotel';
import {
  addDaysISO,
  formatDateID,
  formatIDR,
  getRoomBedInfo,
  getTodayISO,
  RESERVATION_STATUS_META,
  ROOM_STATUS_META,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';

export type ReservationsViewMode = 'ALL' | 'IN_HOUSE' | 'ARRIVALS' | 'CHECKED_OUT';
type DateFilterField = 'CHECK_IN' | 'CHECK_OUT' | 'STAYING';

interface ReservationsViewProps {
  mode?: ReservationsViewMode;
  reservations: ReservationDoc[];
  rooms: RoomDoc[];
  onOpenReserve: () => void;
  onOpenWalkIn: () => void;
  onOpenFolio: (res: ReservationDoc) => void;
  onCheckInFromReservation: (res: ReservationDoc) => void;
  onPrintReceipt: (res: ReservationDoc) => void;
  onPrintRegistrationA4: (res: ReservationDoc) => void;
}

export function ReservationsView({
  mode = 'ALL',
  reservations,
  rooms,
  onOpenReserve,
  onOpenWalkIn,
  onOpenFolio,
  onCheckInFromReservation,
  onPrintReceipt,
  onPrintRegistrationA4,
}: ReservationsViewProps) {
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const yesterday = addDaysISO(today, -1);

  const [filterStatus, setFilterStatus] = useState<'ALL' | ReservationStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilterField, setDateFilterField] = useState<DateFilterField>(
    mode === 'CHECKED_OUT' ? 'CHECK_OUT' : 'CHECK_IN'
  );
  const [selectedDate, setSelectedDate] = useState('');

  // Scope reservations by mode first
  const scopedReservations = useMemo(() => {
    if (mode === 'IN_HOUSE') {
      return [...reservations]
        .filter((r) => r.status === 'CHECKED_IN')
        .sort((a, b) => (Number(a.roomNumber) || 9999) - (Number(b.roomNumber) || 9999));
    }
    if (mode === 'ARRIVALS') {
      return [...reservations]
        .filter((r) => r.status === 'RESERVED')
        .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
    }
    if (mode === 'CHECKED_OUT') {
      return [...reservations]
        .filter((r) => r.status === 'CHECKED_OUT')
        .sort((a, b) => {
          const ka = a.checkedOutAt || a.checkOutDate || '';
          const kb = b.checkedOutAt || b.checkOutDate || '';
          return kb.localeCompare(ka);
        });
    }
    return reservations;
  }, [reservations, mode]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scopedReservations.filter((r) => {
      if (mode === 'ALL' && filterStatus !== 'ALL' && r.status !== filterStatus) return false;

      if (selectedDate) {
        if (dateFilterField === 'CHECK_IN' && r.checkInDate !== selectedDate) return false;
        if (dateFilterField === 'CHECK_OUT' && r.checkOutDate !== selectedDate) return false;
        if (
          dateFilterField === 'STAYING' &&
          !(r.checkInDate <= selectedDate && selectedDate < r.checkOutDate)
        ) {
          return false;
        }
      }

      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.firstName.toLowerCase().includes(q) ||
        r.lastName.toLowerCase().includes(q) ||
        r.bookingCode.toLowerCase().includes(q) ||
        r.channel.toLowerCase().includes(q) ||
        r.roomNumber.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.corporateRemarks.toLowerCase().includes(q) ||
        r.vehiclePlate.toLowerCase().includes(q) ||
        r.idNumber.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
      );
    });
  }, [scopedReservations, mode, filterStatus, selectedDate, dateFilterField, searchTerm]);

  const counts = useMemo(
    () => ({
      ALL: reservations.length,
      RESERVED: reservations.filter((r) => r.status === 'RESERVED').length,
      CHECKED_IN: reservations.filter((r) => r.status === 'CHECKED_IN').length,
      CHECKED_OUT: reservations.filter((r) => r.status === 'CHECKED_OUT').length,
      CANCELLED: reservations.filter((r) => r.status === 'CANCELLED').length,
    }),
    [reservations]
  );

  // Mode-specific summary metrics
  const inHouseBalanceTotal = useMemo(
    () =>
      scopedReservations.reduce((sum, r) => {
        const gt = r.totalRoomCharge + r.totalExtraCharges;
        const paid = r.totalPayments - r.totalRefunds;
        return sum + Math.max(0, gt - paid);
      }, 0),
    [scopedReservations]
  );

  const inHouseDueOutToday = useMemo(
    () => scopedReservations.filter((r) => r.checkOutDate === today).length,
    [scopedReservations, today]
  );

  const arrivalsTodayCount = useMemo(
    () => scopedReservations.filter((r) => r.checkInDate === today).length,
    [scopedReservations, today]
  );

  const arrivalsTomorrowCount = useMemo(
    () => scopedReservations.filter((r) => r.checkInDate === tomorrow).length,
    [scopedReservations, tomorrow]
  );

  const checkedOutTodayCount = useMemo(
    () =>
      scopedReservations.filter((r) => {
        if (r.checkedOutAt && r.checkedOutAt.slice(0, 10) === today) return true;
        return r.checkOutDate === today;
      }).length,
    [scopedReservations, today]
  );

  const checkedOutGrandTotal = useMemo(
    () =>
      scopedReservations.reduce(
        (sum, r) => sum + (r.totalRoomCharge + r.totalExtraCharges),
        0
      ),
    [scopedReservations]
  );

  const checkedOutBalanceTotal = useMemo(
    () =>
      scopedReservations.reduce((sum, r) => {
        const gt = r.totalRoomCharge + r.totalExtraCharges;
        const paid = r.totalPayments - r.totalRefunds;
        return sum + Math.max(0, gt - paid);
      }, 0),
    [scopedReservations]
  );

  const hasActiveFilter = Boolean(searchTerm.trim() || selectedDate);

  return (
    <div className="space-y-4">
      {/* Dedicated Summary KPI Strip for In-House & Arrivals */}
      {mode === 'IN_HOUSE' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Tamu In-House</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#1D4ED8] mt-1">
              {scopedReservations.length}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Kamar sedang ditempati</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Jadwal Check-Out Hari Ini</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#B45309] mt-1">
              {inHouseDueOutToday}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">{formatDateID(today)}</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Sisa Tagihan In-House</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1.5">
              {formatIDR(inHouseBalanceTotal)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Belum terbayar / City Ledger</p>
          </div>
        </div>
      )}

      {mode === 'ARRIVALS' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Kedatangan Hari Ini</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F5C4D] mt-1">
              {arrivalsTodayCount}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">{formatDateID(today)}</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Kedatangan Besok</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#B45309] mt-1">
              {arrivalsTomorrowCount}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">{formatDateID(tomorrow)}</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Reservasi Menunggu Check-In</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#111827] mt-1">
              {scopedReservations.length}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Seluruh tanggal kedatangan</p>
          </div>
        </div>
      )}

      {mode === 'CHECKED_OUT' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Tamu Sudah Check-Out</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#15803D] mt-1">
              {scopedReservations.length}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              {checkedOutTodayCount} check-out hari ini
            </p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Tagihan Check-Out</p>
            <p className="font-mono tabular-nums text-xl font-semibold text-[#111827] mt-1.5">
              {formatIDR(checkedOutGrandTotal)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">Incl. pajak & pelayanan 21%</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Sisa Piutang / Belum Lunas</p>
            <p
              className={`font-mono tabular-nums text-xl font-semibold mt-1.5 ${
                checkedOutBalanceTotal > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
              }`}
            >
              {formatIDR(checkedOutBalanceTotal)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              City Ledger / kurang bayar
            </p>
          </div>
        </div>
      )}

      {/* Toolbar: Status Tabs + Actions + Search by Name & Date */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {mode === 'ALL' ? (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              {(
                [
                  ['ALL', `Semua (${counts.ALL})`],
                  ['RESERVED', `Reservasi (${counts.RESERVED})`],
                  ['CHECKED_IN', `Check-In (${counts.CHECKED_IN})`],
                  ['CHECKED_OUT', `Check-Out (${counts.CHECKED_OUT})`],
                  ['CANCELLED', `Batal (${counts.CANCELLED})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilterStatus(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterStatus === key
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#64748B] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  !selectedDate
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                Semua Tanggal
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFilterField(mode === 'ARRIVALS' ? 'CHECK_IN' : 'CHECK_OUT');
                  setSelectedDate(today);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedDate === today
                    ? 'bg-white text-[#0F5C4D] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {mode === 'ARRIVALS' ? 'Tiba Hari Ini' : 'Out Hari Ini'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDateFilterField(mode === 'ARRIVALS' ? 'CHECK_IN' : 'CHECK_OUT');
                  setSelectedDate(mode === 'CHECKED_OUT' ? yesterday : tomorrow);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  selectedDate === (mode === 'CHECKED_OUT' ? yesterday : tomorrow)
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#64748B] hover:text-[#111827]'
                }`}
              >
                {mode === 'ARRIVALS'
                  ? 'Tiba Besok'
                  : mode === 'CHECKED_OUT'
                  ? 'Out Kemarin'
                  : 'Out Besok'}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenReserve}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111827] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Reservasi Baru
            </button>
            <button
              onClick={onOpenWalkIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] whitespace-nowrap"
            >
              Check-In Walk-In
            </button>
          </div>
        </div>

        {/* Search by Guest Name + Date Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            {/* Guest Name Search */}
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama tamu, no. kamar, channel, plat..."
                aria-label="Cari nama tamu"
                className="w-full pl-9 pr-8 py-2 text-xs border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                  aria-label="Hapus pencarian nama"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Date Filter Selector & Picker */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                <select
                  value={dateFilterField}
                  onChange={(e) => setDateFilterField(e.target.value as DateFilterField)}
                  aria-label="Jenis filter tanggal"
                  className="px-2.5 py-2 text-xs border border-[#CBD5E1] rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
                >
                  <option value="CHECK_IN">Tgl Kedatangan</option>
                  <option value="CHECK_OUT">Tgl Keberangkatan</option>
                  <option value="STAYING">Menginap di Tgl</option>
                </select>
              </div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Pilih tanggal reservasi"
                className="px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
              />
              {mode === 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(today)}
                  className="px-2.5 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
                >
                  Hari Ini
                </button>
              )}
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#BE123C] border border-[#FECDD3] bg-[#FFF1F2] rounded-lg hover:bg-[#FFE4E6] whitespace-nowrap"
                >
                  <X className="w-3 h-3" />
                  Reset Tgl
                </button>
              )}
            </div>
          </div>

          {hasActiveFilter && (
            <p className="text-xs text-[#64748B] shrink-0">
              Menampilkan{' '}
              <span className="font-mono font-semibold text-[#111827]">{filtered.length}</span>{' '}
              {selectedDate ? `data (${formatDateID(selectedDate)})` : 'hasil'}
            </p>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <tr>
                <th className="py-3 px-4 text-left font-medium">No. Kamar</th>
                <th className="py-3 px-4 text-left font-medium">Nama Tamu & Kode</th>
                <th className="py-3 px-4 text-left font-medium">Sumber / Corporate Remarks</th>
                <th className="py-3 px-4 text-left font-medium">Tanggal Menginap</th>
                <th className="py-3 px-4 text-left font-medium">KTP / Plat / Email</th>
                <th className="py-3 px-4 text-right font-medium">Total (incl. 21%)</th>
                <th className="py-3 px-4 text-left font-medium">Status</th>
                <th className="py-3 px-4 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 px-4 text-center text-[#64748B]">
                    {mode === 'IN_HOUSE' && !hasActiveFilter
                      ? 'Belum ada tamu In-House saat ini.'
                      : mode === 'ARRIVALS' && !hasActiveFilter
                      ? 'Belum ada reservasi kedatangan yang menunggu Check-In.'
                      : mode === 'CHECKED_OUT' && !hasActiveFilter
                      ? 'Belum ada tamu yang sudah Check-Out.'
                      : 'Tidak ada data reservasi yang cocok dengan pencarian atau tanggal ini.'}
                  </td>
                </tr>
              ) : (
                filtered.map((res) => {
                  const statusMeta = RESERVATION_STATUS_META[res.status];
                  const roomMeta = ROOM_TYPE_META[res.roomType];
                  const bedInfo = getRoomBedInfo(res.roomType, res.roomNumber);
                  const liveRoom = res.roomId
                    ? rooms.find((r) => r.id === res.roomId)
                    : res.roomNumber
                    ? rooms.find((r) => r.number === res.roomNumber)
                    : undefined;
                  const grandTotal = res.totalRoomCharge + res.totalExtraCharges;
                  const netPaid = res.totalPayments - res.totalRefunds;
                  const balance = grandTotal - netPaid;

                  return (
                    <tr
                      key={res.id}
                      onClick={() => onOpenFolio(res)}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        {res.roomNumber ? (
                          <div>
                            <span className="font-mono text-sm font-bold text-[#0F5C4D]">
                              {res.roomNumber}
                            </span>
                            <div className="text-[11px] text-[#64748B]">
                              {bedInfo.label} · Lt.{roomMeta.floor}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[#94A3B8]">—</span>
                            <div className="text-[11px] text-[#64748B]">{bedInfo.label}</div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#111827]">{res.fullName}</div>
                        <div className="text-[11px] font-mono text-[#64748B]">
                          {res.bookingCode}
                        </div>
                        {res.notes && (
                          <div className="text-[11px] text-[#475569] mt-0.5 max-w-[200px] truncate">
                            Catatan: {res.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#111827]">{res.channel}</div>
                        {res.channel === 'Corporate' && (
                          <div className="text-[11px] text-[#475569] mt-0.5 max-w-[210px]">
                            <div className="font-medium truncate">{res.companyName}</div>
                            {res.corporateRemarks && (
                              <div className="text-[#64748B] truncate">
                                Remarks: {res.corporateRemarks}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-[#334155]">
                        <div>{formatDateID(res.checkInDate)}</div>
                        <div className="text-[11px] text-[#64748B]">
                          s/d {formatDateID(res.checkOutDate)} ({res.nights} mlm)
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#475569]">
                        <div className="font-mono">
                          ID:{' '}
                          {res.idNumber || <span className="text-[#94A3B8]">Belum diisi</span>}
                        </div>
                        {res.vehiclePlate && (
                          <div className="font-mono">Plat: {res.vehiclePlate}</div>
                        )}
                        {res.email && <div className="truncate max-w-[160px]">{res.email}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[#111827]">{formatIDR(grandTotal)}</div>
                        <div
                          className={`text-[11px] font-medium ${
                            balance > 0
                              ? 'text-[#B45309]'
                              : balance < 0
                              ? 'text-[#0F5C4D]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {balance > 0
                            ? `Sisa ${formatIDR(balance)}`
                            : balance < 0
                            ? `Lebih Bayar ${formatIDR(Math.abs(balance))}`
                            : 'Lunas'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {res.status === 'CHECKED_OUT' && (
                          <>
                            <div
                              className={`text-[10px] mt-0.5 font-medium ${
                                liveRoom
                                  ? ROOM_STATUS_META[liveRoom.status].textClass
                                  : 'text-[#BE123C]'
                              }`}
                            >
                              Kamar {res.roomNumber || '-'} →{' '}
                              {liveRoom ? liveRoom.status : 'DIRTY'}
                            </div>
                            {res.checkedOutAt && (
                              <div className="text-[10px] font-mono text-[#64748B]">
                                {new Date(res.checkedOutAt).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {res.status === 'RESERVED' && (
                            <button
                              onClick={() => onCheckInFromReservation(res)}
                              className="px-2.5 py-1 text-[11px] font-medium text-white bg-[#0F5C4D] rounded hover:bg-[#0B473B]"
                            >
                              Check-In
                            </button>
                          )}
                          <button
                            onClick={() => onOpenFolio(res)}
                            className="px-2 py-1 text-[11px] font-medium text-[#334155] border border-[#E2E8F0] rounded hover:bg-white"
                          >
                            Folio
                          </button>
                          <button
                            onClick={() => onPrintRegistrationA4(res)}
                            className="p-1.5 text-[#475569] border border-[#E2E8F0] rounded hover:bg-white"
                            title="Cetak Form A4"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onPrintReceipt(res)}
                            className="p-1.5 text-[#475569] border border-[#E2E8F0] rounded hover:bg-white"
                            title="Cetak Struk"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
