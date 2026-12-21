import type { ChannelType, PaymentMethod, RoomStatus, RoomTypeKey, ReservationStatus } from '../types/hotel';

export const HOTEL_NAME = 'HOTEL WILLY';

export const ROOM_TYPE_META: Record<
  RoomTypeKey,
  {
    label: string;
    bedLabel: string;
    floor: number;
    defaultRate: number;
    count: number;
    startNum: number;
    image: string;
    description: string;
  }
> = {
  SUPERIOR_TWIN: {
    label: 'Superior',
    bedLabel: '10 King · 15 Twin',
    floor: 1,
    defaultRate: 250000,
    count: 25,
    startNum: 101,
    image: '/src/assets/images/room_superior_twin_1797647297985.jpg',
    description: '25 kamar di Lantai 1 · 10 King Bed (101–110) & 15 Twin Bed (111–125)',
  },
  DELUXE_KING: {
    label: 'Deluxe',
    bedLabel: 'King Bed',
    floor: 2,
    defaultRate: 400000,
    count: 15,
    startNum: 201,
    image: '/src/assets/images/room_deluxe_king_1797647298134.jpg',
    description: '15 kamar di Lantai 2 · King Bed',
  },
  SUITE_KING: {
    label: 'Suite King',
    bedLabel: 'King Bed',
    floor: 3,
    defaultRate: 750000,
    count: 10,
    startNum: 301,
    image: '/src/assets/images/room_suite_king_1797647298915.jpg',
    description: '10 kamar di Lantai 3 · King Bed',
  },
};

export const LOBBY_IMAGE = '/src/assets/images/hotel_willy_lobby_1797647297394.jpg';

export const CHANNELS: ChannelType[] = [
  'Walk-in',
  'Traveloka',
  'Agoda',
  'Booking.com',
  'Tiket.com',
  'Corporate',
  'Phone / WhatsApp',
];

export const OTA_HIDE_PRICE_CHANNELS: ChannelType[] = [
  'Traveloka',
  'Agoda',
  'Booking.com',
  'Tiket.com',
];

export const PAYMENT_METHODS: Exclude<PaymentMethod, ''>[] = [
  'Tunai',
  'Transfer Bank',
  'QRIS',
  'Kartu Debit',
  'Kartu Kredit',
  'City Ledger',
];

export const CHARGE_CATEGORIES = [
  'Extra Bed',
  'Breakfast',
  'Laundry',
  'Minibar',
  'Room Service',
  'Early Check-In',
  'Late Check-Out',
  'Kerusakan / Kehilangan',
  'Biaya Lainnya',
  'Koreksi / Diskon',
];

export const ROOM_STATUS_META: Record<
  RoomStatus,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  READY: {
    label: 'READY',
    textClass: 'text-[#15803D]',
    bgClass: 'bg-[#F0FDF4]',
    borderClass: 'border-[#BBF7D0]',
  },
  OCCUPIED: {
    label: 'TERISI',
    textClass: 'text-[#1D4ED8]',
    bgClass: 'bg-[#EFF6FF]',
    borderClass: 'border-[#BFDBFE]',
  },
  BOOKED: {
    label: 'DIPESAN',
    textClass: 'text-[#B45309]',
    bgClass: 'bg-[#FFFBEB]',
    borderClass: 'border-[#FDE68A]',
  },
  DIRTY: {
    label: 'KOTOR',
    textClass: 'text-[#BE123C]',
    bgClass: 'bg-[#FFF1F2]',
    borderClass: 'border-[#FECDD3]',
  },
  MAINTENANCE: {
    label: 'PERBAIKAN',
    textClass: 'text-[#475569]',
    bgClass: 'bg-[#F1F5F9]',
    borderClass: 'border-[#CBD5E1]',
  },
};

export const RESERVATION_STATUS_META: Record<
  ReservationStatus,
  { label: string; shortLabel: string; textClass: string; bgClass: string }
> = {
  RESERVED: {
    label: 'RESERVED',
    shortLabel: 'Reservasi',
    textClass: 'text-[#B45309]',
    bgClass: 'bg-[#FFFBEB]',
  },
  CHECKED_IN: {
    label: 'CHECK IN',
    shortLabel: 'In-House',
    textClass: 'text-[#1D4ED8]',
    bgClass: 'bg-[#EFF6FF]',
  },
  CHECKED_OUT: {
    label: 'CHECK OUT',
    shortLabel: 'Check Out',
    textClass: 'text-[#15803D]',
    bgClass: 'bg-[#F0FDF4]',
  },
  CANCELLED: {
    label: 'BATAL',
    shortLabel: 'Dibatalkan',
    textClass: 'text-[#BE123C]',
    bgClass: 'bg-[#FFF1F2]',
  },
};

export function formatIDR(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumberID(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

/**
 * Harga sudah termasuk Pajak & Pelayanan 21% (PB1 / Tax & Service included).
 */
export function calculateTaxBreakdown(grossAmount: number): {
  gross: number;
  base: number;
  taxAndService: number;
} {
  const gross = Math.max(0, Math.round(grossAmount));
  const base = Math.round(gross / 1.21);
  const taxAndService = gross - base;
  return { gross, base, taxAndService };
}

export function isOtaHidePriceChannel(channel: ChannelType): boolean {
  return OTA_HIDE_PRICE_CHANNELS.includes(channel);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const parts = dateISO.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function calculateNights(checkInISO: string, checkOutISO: string): number {
  if (!checkInISO || !checkOutISO) return 1;
  const a = new Date(`${checkInISO}T00:00:00`);
  const b = new Date(`${checkOutISO}T00:00:00`);
  const diffMs = b.getTime() - a.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, Math.min(365, days || 1));
}

export function formatDateID(dateISO: string): string {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return dateISO || '-';
  const [y, m, d] = dateISO.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthLabel = months[Number(m) - 1] || m;
  return `${d} ${monthLabel} ${y}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateBookingCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `HW-${yy}${mm}${dd}-${rand}`;
}

export function buildFullGuestName(salutation: 'Mr' | 'Mrs', firstName: string, lastName: string): string {
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const combined = cleanLast ? `${cleanFirst} ${cleanLast}` : cleanFirst;
  return `${salutation}. ${combined}`.slice(0, 180);
}

export function isSuperiorKingRoom(roomNumber?: string): boolean {
  const num = Number(roomNumber);
  return Number.isFinite(num) && num >= 101 && num <= 110;
}

export function getRoomBedInfo(
  roomType: RoomTypeKey,
  roomNumber?: string
): { label: string; bedLabel: string } {
  if (roomType === 'SUPERIOR_TWIN') {
    if (roomNumber && isSuperiorKingRoom(roomNumber)) {
      return { label: 'Superior King', bedLabel: 'King Bed' };
    }
    if (roomNumber && Number.isFinite(Number(roomNumber))) {
      return { label: 'Superior Twin', bedLabel: 'Twin Type' };
    }
    return { label: 'Superior', bedLabel: '10 King · 15 Twin' };
  }
  const meta = ROOM_TYPE_META[roomType];
  return { label: meta.label, bedLabel: meta.bedLabel };
}

/**
 * Generates the exact 50-room HOTEL WILLY blueprint:
 * - 25 Superior (Floor 1: 101-110 King Bed, 111-125 Twin Bed, Rp 250.000)
 * - 15 Deluxe King (Floor 2: 201-215, Rp 400.000)
 * - 10 Suite King (Floor 3: 301-310, Rp 750.000)
 */
export function build50RoomBlueprint(): Array<{
  number: string;
  floor: number;
  type: RoomTypeKey;
  rate: number;
}> {
  const result: Array<{ number: string; floor: number; type: RoomTypeKey; rate: number }> = [];
  (['SUPERIOR_TWIN', 'DELUXE_KING', 'SUITE_KING'] as RoomTypeKey[]).forEach((type) => {
    const meta = ROOM_TYPE_META[type];
    for (let i = 0; i < meta.count; i++) {
      result.push({
        number: String(meta.startNum + i),
        floor: meta.floor,
        type,
        rate: meta.defaultRate,
      });
    }
  });
  return result;
}

export function makeRoomDocId(ownerId: string, roomNumber: string): string {
  const safeOwner = ownerId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  return `rm_${safeOwner}_${roomNumber}`;
}
