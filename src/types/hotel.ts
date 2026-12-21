import { Timestamp } from 'firebase/firestore';

export type RoomTypeKey = 'SUPERIOR_TWIN' | 'DELUXE_KING' | 'SUITE_KING';
export type RoomStatus = 'READY' | 'OCCUPIED' | 'BOOKED' | 'DIRTY' | 'MAINTENANCE';
export type Salutation = 'Mr' | 'Mrs';
export type ChannelType =
  | 'Walk-in'
  | 'Traveloka'
  | 'Agoda'
  | 'Booking.com'
  | 'Tiket.com'
  | 'Corporate'
  | 'Phone / WhatsApp';
export type ReservationStatus = 'RESERVED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED';
export type TransactionKind = 'CHARGE' | 'PAYMENT' | 'REFUND';
export type PaymentMethod =
  | ''
  | 'Tunai'
  | 'Transfer Bank'
  | 'QRIS'
  | 'Kartu Debit'
  | 'Kartu Kredit'
  | 'City Ledger';

export interface RoomDoc {
  id: string;
  ownerId: string;
  number: string;
  floor: number;
  type: RoomTypeKey;
  rate: number;
  status: RoomStatus;
  currentReservationId: string;
  currentGuestName: string;
  updatedAt?: Timestamp | null;
}

export interface ReservationDoc {
  id: string;
  ownerId: string;
  bookingCode: string;
  salutation: Salutation;
  firstName: string;
  lastName: string;
  fullName: string;
  notes: string;
  channel: ChannelType;
  companyName: string;
  corporateRemarks: string;
  roomType: RoomTypeKey;
  roomId: string;
  roomNumber: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  ratePerNight: number;
  idNumber: string;
  phone: string;
  email: string;
  address: string;
  vehiclePlate: string;
  status: ReservationStatus;
  totalRoomCharge: number;
  totalExtraCharges: number;
  totalPayments: number;
  totalRefunds: number;
  checkedInAt: string;
  checkedOutAt: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TransactionDoc {
  id: string;
  ownerId: string;
  reservationId: string;
  bookingCode: string;
  roomNumber: string;
  guestName: string;
  kind: TransactionKind;
  category: string;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  receiptNumber: string;
  cityLedgerRef: string;
  txDate: string;
  createdAt?: Timestamp | null;
}

export interface HotelSettingDoc {
  ownerId: string;
  hotelName: string;
  address: string;
  phone: string;
  email: string;
  taxNote: string;
  autoPrintReceipt: boolean;
  receiptSeq: number;
  updatedAt?: Timestamp | null;
}

export type ActiveTab =
  | 'dashboard'
  | 'inhouse'
  | 'arrivals'
  | 'checkedout'
  | 'rooms'
  | 'reservations'
  | 'finance'
  | 'settings';

export type PrintDocumentType =
  | { type: 'RECEIPT'; reservation: ReservationDoc; transactions: TransactionDoc[] }
  | { type: 'REGISTRATION_A4'; reservation: ReservationDoc }
  | { type: 'FINANCE_REPORT'; date: string; transactions: TransactionDoc[]; reservations: ReservationDoc[] };
