import { useMemo, useState } from 'react';
import { Calendar, CalendarPlus, FileText, LogIn, Printer, Search, X } from 'lucide-react';
import type { ReservationDoc, RoomDoc, RoomTypeKey, TransactionDoc } from '../types/hotel';
import {
  formatDateID,
  formatIDR,
  getRoomBedInfo,
  getTodayISO,
  isSuperiorKingRoom,
  RESERVATION_STATUS_META,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';

interface DashboardViewProps {
  rooms: RoomDoc[];
  reservations: ReservationDoc[];
  transactions: TransactionDoc[];
  onOpenWalkIn: () => void;
  onOpenReserve: () => void;
  onOpenFolio: (res: ReservationDoc) => void;
  onCheckInFromReservation: (res: ReservationDoc) => void;
  onPrintReceipt: (res: ReservationDoc) => void;
  onPrintRegistrationA4: (res: ReservationDoc) => void;
  onNavigateTab: (tab: 'inhouse' | 'arrivals' | 'rooms' | 'reservations' | 'finance') => void;
}

export function DashboardView({
  rooms,
  reservations,
  transactions,
  onOpenWalkIn,
  onOpenReserve,
  onOpenFolio,
  onCheckInFromReservation,
  onPrintReceipt,
  onPrintRegistrationA4,
  onNavigateTab,
}: DashboardViewProps) {
  const today = getTodayISO();

  const totalRooms = rooms.length;
  const readyCount = rooms.filter((r) => r.status === 'READY').length;
  const dirtyCount = rooms.filter((r) => r.status === 'DIRTY').length;
  const occupiedCount = rooms.filter((r) => r.status === 'OCCUPIED').length;
  const bookedCount = rooms.filter((r) => r.status === 'BOOKED').length;

  const todayPayments = transactions
    .filter((t) => t.txDate === today && t.kind === 'PAYMENT')
    .reduce((sum, t) => sum + t.amount, 0);
  const todayRefunds = transactions
    .filter((t) => t.txDate === today && t.kind === 'REFUND')
    .reduce((sum, t) => sum + t.amount, 0);
  const todayNetRevenue = todayPayments - todayRefunds;

  const availableGroups = useMemo(() => {
    const sorted = [...rooms].sort((a, b) => Number(a.number) - Number(b.number));
    const supKing = sorted.filter((r) => r.type === 'SUPERIOR_TWIN' && isSuperiorKingRoom(r.number));
    const supTwin = sorted.filter((r) => r.type === 'SUPERIOR_TWIN' && !isSuperiorKingRoom(r.number));
    const deluxe = sorted.filter((r) => r.type === 'DELUXE_KING');
    const suite = sorted.filter((r) => r.type === 'SUITE_KING');

    return [
      {
        key: 'SUP_KING',
        label: 'Superior King',
        sub: 'Lt. 1 · King Bed (101–110)',
        rate: ROOM_TYPE_META.SUPERIOR_TWIN.defaultRate,
        total: supKing.length,
        available: supKing.filter((r) => r.status === 'READY'),
      },
      {
        key: 'SUP_TWIN',
        label: 'Superior Twin',
        sub: 'Lt. 1 · Twin Bed (111–125)',
        rate: ROOM_TYPE_META.SUPERIOR_TWIN.defaultRate,
        total: supTwin.length,
        available: supTwin.filter((r) => r.status === 'READY'),
      },
      {
        key: 'DELUXE_KING',
        label: 'Deluxe King',
        sub: 'Lt. 2 · King Bed (201–215)',
        rate: ROOM_TYPE_META.DELUXE_KING.defaultRate,
        total: deluxe.length,
        available: deluxe.filter((r) => r.status === 'READY'),
      },
      {
        key: 'SUITE_KING',
        label: 'Suite King',
        sub: 'Lt. 3 · King Bed (301–310)',
        rate: ROOM_TYPE_META.SUITE_KING.defaultRate,
        total: suite.length,
        available: suite.filter((r) => r.status === 'READY'),
      },
    ];
  }, [rooms]);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dateField, setDateField] = useState<'CHECK_IN' | 'CHECK_OUT' | 'STAYING'>('CHECK_IN');

  const activeReservations = useMemo(
    () =>
      reservations.filter(
        (r) => r.status === 'RESERVED' || r.status === 'CHECKED_IN' || r.status === 'CHECKED_OUT'
      ),
    [reservations]
  );

  const filteredReservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeReservations.filter((r) => {
      if (dateFilter) {
        if (dateField === 'CHECK_IN' && r.checkInDate !== dateFilter) return false;
        if (dateField === 'CHECK_OUT' && r.checkOutDate !== dateFilter) return false;
        if (
          dateField === 'STAYING' &&
          !(r.checkInDate <= dateFilter && dateFilter < r.checkOutDate)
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
        r.roomNumber.toLowerCase().includes(q) ||
        r.channel.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.vehiclePlate.toLowerCase().includes(q)
      );
    });
  }, [activeReservations, searchQuery, dateFilter, dateField]);

  const hasFilter = Boolean(searchQuery.trim() || dateFilter);
  const recentDisplay = hasFilter ? filteredReservations : filteredReservations.slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Total Kamar</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#111827] mt-1">
            {totalRooms}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">25 Sup · 15 Dlx · 10 Suite</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Room Available</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#15803D] mt-1">
            {readyCount}
          </p>
          <button
            onClick={() => onNavigateTab('rooms')}
            className="text-[11px] font-medium text-[#15803D] hover:underline mt-1"
          >
            Lihat kamar ready →
            {dirtyCount > 0 && (
              <span className="text-[#BE123C] font-medium"> ({dirtyCount} Kotor)</span>
            )}
          </button>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Tamu In-House</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1D4ED8] mt-1">
            {occupiedCount}
          </p>
          <button
            onClick={() => onNavigateTab('inhouse')}
            className="text-[11px] font-medium text-[#1D4ED8] hover:underline mt-1"
          >
            Lihat daftar In-House →
          </button>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-[#64748B]">Daftar Kedatangan</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#B45309] mt-1">
            {bookedCount}
          </p>
          <button
            onClick={() => onNavigateTab('arrivals')}
            className="text-[11px] font-medium text-[#B45309] hover:underline mt-1"
          >
            Lihat kedatangan →
          </button>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#64748B]">Kas Bersih Hari Ini</p>
          <p className="font-mono tabular-nums text-lg font-semibold text-[#0F5C4D] mt-1.5 truncate">
            {formatIDR(todayNetRevenue)}
          </p>
          <button
            onClick={() => onNavigateTab('finance')}
            className="text-[11px] font-medium text-[#0F5C4D] hover:underline mt-1"
          >
            Lihat laporan harian →
          </button>
        </div>
      </div>

      {/* Room Categories Overview with Generated Imagery */}
      <div className="grid md:grid-cols-3 gap-4">
        {(['SUPERIOR_TWIN', 'DELUXE_KING', 'SUITE_KING'] as RoomTypeKey[]).map((typeKey) => {
          const meta = ROOM_TYPE_META[typeKey];
          const typeRooms = rooms.filter((r) => r.type === typeKey);
          const ready = typeRooms.filter((r) => r.status === 'READY').length;
          const occupied = typeRooms.filter((r) => r.status === 'OCCUPIED').length;
          const dirty = typeRooms.filter((r) => r.status === 'DIRTY').length;

          return (
            <div
              key={typeKey}
              className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="relative h-36 bg-[#E2E8F0] overflow-hidden">
                <img
                  src={meta.image}
                  alt={`${meta.label} ${meta.bedLabel}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent flex items-end p-3.5 text-white">
                  <div>
                    <p className="text-sm font-semibold">
                      {meta.label} ({meta.bedLabel})
                    </p>
                    <p className="text-[11px] text-white/85">Lantai {meta.floor}</p>
                  </div>
                </div>
              </div>
              <div className="p-4 flex items-end justify-between gap-2 mt-auto">
                <div>
                  <p className="font-mono tabular-nums text-base font-semibold text-[#111827]">
                    {formatIDR(meta.defaultRate)}
                    <span className="font-sans text-xs font-normal text-[#64748B]"> / mlm</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Incl. pajak & pelayanan 21%
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono tabular-nums text-xs font-semibold text-[#15803D]">
                    {ready}/{typeRooms.length} Ready
                  </p>
                  <p className="text-[11px] text-[#64748B] font-mono tabular-nums">
                    {occupied} Terisi
                    {dirty > 0 && <span className="text-[#BE123C]"> · {dirty} Kotor</span>}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real-Time Room Available Count Summary */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Room Available (Ready){' '}
              <span className="font-mono text-[#15803D] font-semibold">
                · {readyCount} Kamar
              </span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Jumlah kamar berstatus READY saat ini per tipe.
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('rooms')}
            className="text-xs font-medium text-[#0F5C4D] hover:underline whitespace-nowrap"
          >
            Lihat detail kamar →
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E2E8F0]">
          {availableGroups.map((group) => (
            <div key={group.key} className="p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-[#111827]">{group.label}</h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">{group.sub}</p>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={`font-mono tabular-nums text-2xl font-semibold leading-none ${
                    group.available.length > 0 ? 'text-[#15803D]' : 'text-[#BE123C]'
                  }`}
                >
                  {group.available.length}
                </p>
                <p className="text-[10px] text-[#64748B] mt-1 font-mono tabular-nums">
                  {group.available.length > 0 ? `dari ${group.total}` : 'Penuh'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reservations & Active Stays Dashboard Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Daftar Reservasi & Status Kamar Tamu
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Menampilkan nama tamu, sumber (Traveloka, Agoda, Corporate + remarks), tanggal, tipe
              & no. kamar, harga (incl. 21%), dan status Check Out.
            </p>
          </div>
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
              <LogIn className="w-3.5 h-3.5" />
              Check-In Walk-In
            </button>
          </div>
        </div>

        <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama tamu, no. kamar, kode booking, channel..."
                aria-label="Cari nama tamu di reservasi"
                className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/25 focus:border-[#0F5C4D]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <select
                value={dateField}
                onChange={(e) => setDateField(e.target.value as 'CHECK_IN' | 'CHECK_OUT' | 'STAYING')}
                aria-label="Jenis filter tanggal"
                className="px-2 py-2 text-xs border border-[#CBD5E1] rounded-lg bg-white text-[#334155]"
              >
                <option value="CHECK_IN">Tgl Kedatangan</option>
                <option value="CHECK_OUT">Tgl Keberangkatan</option>
                <option value="STAYING">Menginap di Tgl</option>
              </select>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter tanggal reservasi"
                className="px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded-lg bg-white"
              />
              <button
                type="button"
                onClick={() => setDateFilter(today)}
                className="px-2.5 py-2 text-xs font-medium text-[#334155] border border-[#CBD5E1] bg-white rounded-lg hover:bg-[#F1F5F9] whitespace-nowrap"
              >
                Hari Ini
              </button>
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="px-2 py-2 text-xs text-[#BE123C] border border-[#FECDD3] bg-[#FFF1F2] rounded-lg whitespace-nowrap"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          {hasFilter && (
            <p className="text-xs text-[#64748B]">
              Ditemukan{' '}
              <span className="font-mono font-semibold text-[#111827]">
                {filteredReservations.length}
              </span>{' '}
              reservasi
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
              <tr>
                <th className="py-3 px-4 text-left font-medium">Nama Tamu</th>
                <th className="py-3 px-4 text-left font-medium">Sumber / Channel</th>
                <th className="py-3 px-4 text-left font-medium">Kedatangan – Keberangkatan</th>
                <th className="py-3 px-4 text-left font-medium">Tipe & No. Kamar</th>
                <th className="py-3 px-4 text-right font-medium">Harga / Total</th>
                <th className="py-3 px-4 text-left font-medium">Status</th>
                <th className="py-3 px-4 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {recentDisplay.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-[#64748B]">
                    {hasFilter ? (
                      <>
                        Tidak ditemukan reservasi dengan filter pencarian atau tanggal tersebut.
                      </>
                    ) : (
                      <>
                        Belum ada reservasi atau tamu check-in. Klik{' '}
                        <span className="font-medium text-[#111827]">Reservasi Baru</span> atau{' '}
                        <span className="font-medium text-[#111827]">Check-In Walk-In</span> untuk
                        memulai.
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                recentDisplay.map((res) => {
                  const statusMeta = RESERVATION_STATUS_META[res.status];
                  const roomMeta = ROOM_TYPE_META[res.roomType];
                  const bedInfo = getRoomBedInfo(res.roomType, res.roomNumber);
                  const grandTotal = res.totalRoomCharge + res.totalExtraCharges;
                  const netPaid = res.totalPayments - res.totalRefunds;
                  const balance = grandTotal - netPaid;

                  return (
                    <tr
                      key={res.id}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      onClick={() => onOpenFolio(res)}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#111827]">{res.fullName}</div>
                        <div className="text-[11px] font-mono text-[#64748B]">
                          {res.bookingCode}
                          {res.vehiclePlate ? ` · ${res.vehiclePlate}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#111827]">{res.channel}</div>
                        {res.channel === 'Corporate' && (
                          <div className="text-[11px] text-[#475569] mt-0.5 max-w-[200px] truncate">
                            {res.companyName}
                            {res.corporateRemarks ? ` — ${res.corporateRemarks}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#334155] whitespace-nowrap">
                        {formatDateID(res.checkInDate)} → {formatDateID(res.checkOutDate)}
                        <div className="font-sans text-[11px] text-[#64748B]">
                          {res.nights} malam
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#111827]">
                          {res.roomNumber ? (
                            <span className="font-mono font-semibold text-[#0F5C4D]">
                              Kamar {res.roomNumber}
                            </span>
                          ) : (
                            <span className="text-[#64748B]">Belum pilih</span>
                          )}{' '}
                          · {bedInfo.label}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          Lt. {roomMeta.floor} · {bedInfo.bedLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[#111827]">{formatIDR(grandTotal)}</div>
                        {balance < 0 ? (
                          <div className="text-[11px] font-medium text-[#0F5C4D]">
                            Lebih Bayar {formatIDR(Math.abs(balance))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-[#64748B]">
                            {formatIDR(res.ratePerNight)}/mlm
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${statusMeta.bgClass} ${statusMeta.textClass}`}
                        >
                          {statusMeta.label}
                        </span>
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
                            onClick={() => onPrintRegistrationA4(res)}
                            className="p-1.5 text-[#475569] border border-[#E2E8F0] rounded hover:bg-white"
                            title="Cetak Registration Form A4"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onPrintReceipt(res)}
                            className="p-1.5 text-[#475569] border border-[#E2E8F0] rounded hover:bg-white"
                            title="Cetak Struk / Billing"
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

        {!hasFilter && activeReservations.length > 12 && (
          <div className="px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] text-right">
            <button
              onClick={() => onNavigateTab('reservations')}
              className="text-xs font-medium text-[#0F5C4D] hover:underline"
            >
              Lihat semua {activeReservations.length} reservasi →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
