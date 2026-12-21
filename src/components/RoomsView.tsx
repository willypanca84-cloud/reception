import { useMemo, useState } from 'react';
import type { ReservationDoc, RoomDoc, RoomStatus, RoomTypeKey } from '../types/hotel';
import {
  formatIDR,
  getRoomBedInfo,
  isSuperiorKingRoom,
  ROOM_STATUS_META,
  ROOM_TYPE_META,
} from '../utils/hotelHelpers';
import { updateRoomStatus } from '../services/hotelService';

interface RoomsViewProps {
  rooms: RoomDoc[];
  reservations: ReservationDoc[];
  onCheckInRoom: (room: RoomDoc) => void;
  onOpenFolioById: (reservationId: string) => void;
}

export function RoomsView({
  rooms,
  reservations,
  onCheckInRoom,
  onOpenFolioById,
}: RoomsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | RoomStatus>('ALL');
  const [selectedRoom, setSelectedRoom] = useState<RoomDoc | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const sortedRooms = useMemo(
    () => [...rooms].sort((a, b) => Number(a.number) - Number(b.number)),
    [rooms]
  );

  const filteredRooms = useMemo(() => {
    if (statusFilter === 'ALL') return sortedRooms;
    return sortedRooms.filter((r) => r.status === statusFilter);
  }, [sortedRooms, statusFilter]);

  const counts = useMemo(() => {
    return {
      ALL: rooms.length,
      READY: rooms.filter((r) => r.status === 'READY').length,
      OCCUPIED: rooms.filter((r) => r.status === 'OCCUPIED').length,
      BOOKED: rooms.filter((r) => r.status === 'BOOKED').length,
      DIRTY: rooms.filter((r) => r.status === 'DIRTY').length,
      MAINTENANCE: rooms.filter((r) => r.status === 'MAINTENANCE').length,
    };
  }, [rooms]);

  const availableSummary = useMemo(() => {
    const supKing = sortedRooms.filter((r) => r.type === 'SUPERIOR_TWIN' && isSuperiorKingRoom(r.number));
    const supTwin = sortedRooms.filter((r) => r.type === 'SUPERIOR_TWIN' && !isSuperiorKingRoom(r.number));
    const deluxe = sortedRooms.filter((r) => r.type === 'DELUXE_KING');
    const suite = sortedRooms.filter((r) => r.type === 'SUITE_KING');
    return [
      {
        label: 'Superior King',
        range: '101–110',
        ready: supKing.filter((r) => r.status === 'READY').length,
        total: supKing.length,
      },
      {
        label: 'Superior Twin',
        range: '111–125',
        ready: supTwin.filter((r) => r.status === 'READY').length,
        total: supTwin.length,
      },
      {
        label: 'Deluxe King',
        range: '201–215',
        ready: deluxe.filter((r) => r.status === 'READY').length,
        total: deluxe.length,
      },
      {
        label: 'Suite King',
        range: '301–310',
        ready: suite.filter((r) => r.status === 'READY').length,
        total: suite.length,
      },
    ];
  }, [sortedRooms]);

  const handleRoomClick = (room: RoomDoc) => {
    if (
      (room.status === 'OCCUPIED' || room.status === 'BOOKED') &&
      room.currentReservationId &&
      reservations.some((r) => r.id === room.currentReservationId)
    ) {
      onOpenFolioById(room.currentReservationId);
      return;
    }
    setSelectedRoom(room);
  };

  const handleManualStatus = async (room: RoomDoc, nextStatus: RoomStatus) => {
    setBusyId(room.id);
    try {
      await updateRoomStatus(room.id, nextStatus, nextStatus === 'READY');
      setSelectedRoom(null);
    } finally {
      setBusyId(null);
    }
  };

  const floors: Array<{ floor: number; type: RoomTypeKey }> = [
    { floor: 1, type: 'SUPERIOR_TWIN' },
    { floor: 2, type: 'DELUXE_KING' },
    { floor: 3, type: 'SUITE_KING' },
  ];

  return (
    <div className="space-y-5">
      {/* Room Available Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {availableSummary.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setStatusFilter('READY')}
            className="text-left bg-white border border-[#E2E8F0] hover:border-[#0F5C4D] rounded-xl p-3.5 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#334155]">{item.label}</p>
              <span className="font-mono text-[10px] text-[#64748B]">{item.range}</span>
            </div>
            <p
              className={`font-mono tabular-nums text-xl font-semibold mt-1 ${
                item.ready > 0 ? 'text-[#15803D]' : 'text-[#BE123C]'
              }`}
            >
              {item.ready}
              <span className="text-xs font-normal text-[#64748B]"> / {item.total} available</span>
            </p>
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E2E8F0] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          {(
            [
              ['ALL', `Semua (${counts.ALL})`],
              ['READY', `Ready (${counts.READY})`],
              ['OCCUPIED', `Terisi (${counts.OCCUPIED})`],
              ['BOOKED', `Dipesan (${counts.BOOKED})`],
              ['DIRTY', `Kotor (${counts.DIRTY})`],
              ['MAINTENANCE', `Perbaikan (${counts.MAINTENANCE})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#64748B] hover:text-[#111827]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#64748B] px-2">
          Total <span className="font-mono font-semibold text-[#111827]">{rooms.length}</span>{' '}
          kamar real-time
        </p>
      </div>

      {/* Floor-by-Floor Room Grid */}
      {floors.map(({ floor, type }) => {
        const meta = ROOM_TYPE_META[type];
        const floorRooms = filteredRooms.filter((r) => r.floor === floor);
        if (floorRooms.length === 0) return null;

        return (
          <div key={floor} className="bg-white border border-[#E2E8F0] rounded-xl p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4 pb-3 border-b border-[#E2E8F0]">
              <div>
                <h2 className="text-sm font-semibold text-[#111827]">
                  Lantai {floor} — {meta.label} ({meta.bedLabel})
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">{meta.description}</p>
              </div>
              <p className="font-mono tabular-nums text-xs font-semibold text-[#0F5C4D]">
                {formatIDR(meta.defaultRate)} / malam (incl. 21%)
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-5 gap-2.5">
              {floorRooms.map((room) => {
                const st = ROOM_STATUS_META[room.status];
                const bedInfo = getRoomBedInfo(room.type, room.number);
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleRoomClick(room)}
                    className={`text-left border rounded-lg p-3 transition-colors hover:border-[#0F5C4D] cursor-pointer ${st.bgClass} ${st.borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-base font-semibold text-[#111827]">
                        {room.number}
                      </span>
                      <span className={`text-[10px] font-semibold tracking-wide ${st.textClass}`}>
                        {st.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#475569] mt-1.5 truncate">
                      {room.currentGuestName || bedInfo.bedLabel}
                    </p>
                    {room.currentGuestName && (
                      <p className="text-[10px] text-[#64748B] truncate">{bedInfo.bedLabel}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Quick Room Action Drawer/Modal */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-xl space-y-4">
            <div>
              <p className="text-xs text-[#64748B]">
                Lantai {selectedRoom.floor} ·{' '}
                {getRoomBedInfo(selectedRoom.type, selectedRoom.number).label} (
                {getRoomBedInfo(selectedRoom.type, selectedRoom.number).bedLabel})
              </p>
              <h3 className="text-lg font-semibold text-[#111827] mt-0.5 font-mono">
                Kamar {selectedRoom.number}
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Status saat ini:{' '}
                <strong className={ROOM_STATUS_META[selectedRoom.status].textClass}>
                  {ROOM_STATUS_META[selectedRoom.status].label}
                </strong>{' '}
                · {formatIDR(selectedRoom.rate)}/mlm
              </p>
            </div>

            {selectedRoom.status === 'READY' && (
              <button
                onClick={() => {
                  const rm = selectedRoom;
                  setSelectedRoom(null);
                  onCheckInRoom(rm);
                }}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B]"
              >
                Check-In Tamu ke Kamar {selectedRoom.number}
              </button>
            )}

            <div className="pt-3 border-t border-[#E2E8F0]">
              <p className="text-xs font-medium text-[#334155] mb-2">
                Ubah Status Kamar Manual
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['READY', 'DIRTY', 'MAINTENANCE'] as RoomStatus[]).map((st) => (
                  <button
                    key={st}
                    disabled={busyId === selectedRoom.id || selectedRoom.status === st}
                    onClick={() => handleManualStatus(selectedRoom, st)}
                    className={`py-2 px-2 text-[11px] font-semibold border rounded-lg disabled:opacity-50 ${ROOM_STATUS_META[st].bgClass} ${ROOM_STATUS_META[st].borderClass} ${ROOM_STATUS_META[st].textClass}`}
                  >
                    {ROOM_STATUS_META[st].label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setSelectedRoom(null)}
              className="w-full py-2 text-xs text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC]"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
