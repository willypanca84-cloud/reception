import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ChannelType,
  HotelSettingDoc,
  PaymentMethod,
  ReservationDoc,
  RoomDoc,
  RoomStatus,
  RoomTypeKey,
  Salutation,
  TransactionKind,
} from '../types/hotel';
import {
  build50RoomBlueprint,
  buildFullGuestName,
  calculateNights,
  generateBookingCode,
  generateSafeId,
  getTodayISO,
  HOTEL_NAME,
  makeRoomDocId,
} from '../utils/hotelHelpers';

export const DEFAULT_HOTEL_SETTING = (ownerId: string): Omit<HotelSettingDoc, 'updatedAt'> => ({
  ownerId,
  hotelName: HOTEL_NAME,
  address: 'Jl. Jenderal Sudirman No. 88, Indonesia',
  phone: '(021) 555-0188',
  email: 'reservasi@hotelwilly.com',
  taxNote: 'Harga sudah termasuk Pajak & Pelayanan 21%',
  autoPrintReceipt: true,
  receiptSeq: 1,
});

/**
 * Automatically ensures all 50 HOTEL WILLY rooms exist for the authenticated user
 * (25 Superior Floor 1: 101-110 King & 111-125 Twin, 15 Deluxe King Floor 2, 10 Suite King Floor 3)
 * WITHOUT overwriting any existing/occupied/booked room.
 */
export async function ensure50RoomsExist(ownerId: string): Promise<number> {
  const path = 'rooms';
  try {
    const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(60));
    const snap = await getDocs(q);
    const existingNumbers = new Set<string>();
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<RoomDoc>;
      if (data.number) existingNumbers.add(String(data.number));
    });

    const blueprint = build50RoomBlueprint();
    const missing = blueprint.filter((rm) => !existingNumbers.has(rm.number));
    if (missing.length === 0) return 0;

    const batch = writeBatch(db);
    for (const rm of missing) {
      const roomId = makeRoomDocId(ownerId, rm.number);
      const ref = doc(db, path, roomId);
      batch.set(ref, {
        ownerId,
        number: rm.number,
        floor: rm.floor,
        type: rm.type,
        rate: rm.rate,
        status: 'READY',
        currentReservationId: '',
        currentGuestName: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureHotelSettingsExist(ownerId: string): Promise<HotelSettingDoc> {
  const path = 'hotel_settings';
  const ref = doc(db, path, ownerId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as HotelSettingDoc;
    }
    const defaults = DEFAULT_HOTEL_SETTING(ownerId);
    await setDoc(ref, {
      ...defaults,
      updatedAt: serverTimestamp(),
    });
    return { ...defaults, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${ownerId}`);
  }
}

export async function updateHotelSettings(
  ownerId: string,
  payload: Pick<
    HotelSettingDoc,
    'hotelName' | 'address' | 'phone' | 'email' | 'taxNote' | 'autoPrintReceipt' | 'receiptSeq'
  >
): Promise<void> {
  const path = `hotel_settings/${ownerId}`;
  try {
    await updateDoc(doc(db, 'hotel_settings', ownerId), {
      hotelName: payload.hotelName.trim().slice(0, 100) || HOTEL_NAME,
      address: payload.address.trim().slice(0, 300),
      phone: payload.phone.trim().slice(0, 60),
      email: payload.email.trim().slice(0, 120),
      taxNote: payload.taxNote.trim().slice(0, 150),
      autoPrintReceipt: Boolean(payload.autoPrintReceipt),
      receiptSeq: Math.max(0, Math.min(10000000, Number(payload.receiptSeq) || 1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomStatus(
  roomId: string,
  status: RoomStatus,
  clearOccupancy = false
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    if (clearOccupancy) {
      await updateDoc(doc(db, 'rooms', roomId), {
        status,
        currentReservationId: '',
        currentGuestName: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'rooms', roomId), {
        status,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreateReservationInput {
  ownerId: string;
  mode: 'RESERVED' | 'CHECKED_IN';
  salutation: Salutation;
  firstName: string;
  lastName: string;
  notes: string;
  channel: ChannelType;
  companyName: string;
  corporateRemarks: string;
  roomType: RoomTypeKey;
  room: RoomDoc | null;
  checkInDate: string;
  checkOutDate: string;
  ratePerNight: number;
  idNumber: string;
  phone: string;
  email: string;
  address: string;
  vehiclePlate: string;
  // Optional initial payment / deposit
  initialPaymentAmount?: number;
  initialPaymentMethod?: PaymentMethod;
  initialReceiptNumber?: string;
  initialCityLedgerRef?: string;
}

export async function createReservationOrCheckIn(
  input: CreateReservationInput
): Promise<string> {
  const reservationId = generateSafeId('res');
  const bookingCode = generateBookingCode();
  const firstName = input.firstName.trim().slice(0, 80);
  const lastName = input.lastName.trim().slice(0, 80);
  const fullName = buildFullGuestName(input.salutation, firstName, lastName);
  const nights = calculateNights(input.checkInDate, input.checkOutDate);
  const ratePerNight = Math.max(0, Math.round(input.ratePerNight));
  const totalRoomCharge = nights * ratePerNight;
  const initPayAmt = Math.max(0, Math.round(input.initialPaymentAmount || 0));
  const hasInitPayment = initPayAmt > 0 && Boolean(input.initialPaymentMethod);
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  const resRef = doc(db, 'reservations', reservationId);

  batch.set(resRef, {
    ownerId: input.ownerId,
    bookingCode,
    salutation: input.salutation,
    firstName,
    lastName,
    fullName,
    notes: input.notes.trim().slice(0, 1000),
    channel: input.channel,
    companyName: input.channel === 'Corporate' ? input.companyName.trim().slice(0, 150) : '',
    corporateRemarks: input.channel === 'Corporate' ? input.corporateRemarks.trim().slice(0, 500) : '',
    roomType: input.room ? input.room.type : input.roomType,
    roomId: input.room ? input.room.id : '',
    roomNumber: input.room ? input.room.number : '',
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    nights,
    ratePerNight,
    idNumber: input.idNumber.trim().slice(0, 80),
    phone: input.phone.trim().slice(0, 40),
    email: input.email.trim().slice(0, 120),
    address: input.address.trim().slice(0, 400),
    vehiclePlate: input.vehiclePlate.trim().toUpperCase().slice(0, 30),
    status: input.mode,
    totalRoomCharge,
    totalExtraCharges: 0,
    totalPayments: hasInitPayment ? initPayAmt : 0,
    totalRefunds: 0,
    checkedInAt: input.mode === 'CHECKED_IN' ? nowIso : '',
    checkedOutAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (input.room) {
    const roomRef = doc(db, 'rooms', input.room.id);
    batch.update(roomRef, {
      status: input.mode === 'CHECKED_IN' ? 'OCCUPIED' : 'BOOKED',
      currentReservationId: reservationId,
      currentGuestName: fullName,
      updatedAt: serverTimestamp(),
    });
  }

  if (hasInitPayment) {
    const txId = generateSafeId('tx');
    const txRef = doc(db, 'transactions', txId);
    batch.set(txRef, {
      ownerId: input.ownerId,
      reservationId,
      bookingCode,
      roomNumber: input.room ? input.room.number : '',
      guestName: fullName,
      kind: 'PAYMENT',
      category: input.mode === 'CHECKED_IN' ? 'Pembayaran Kamar' : 'Deposit Reservasi',
      description:
        input.mode === 'CHECKED_IN'
          ? `Pembayaran saat Check-In (${input.initialPaymentMethod})`
          : `Deposit Reservasi (${input.initialPaymentMethod})`,
      amount: initPayAmt,
      paymentMethod: input.initialPaymentMethod || 'Tunai',
      receiptNumber: (input.initialReceiptNumber || '').trim().slice(0, 60),
      cityLedgerRef:
        input.initialPaymentMethod === 'City Ledger'
          ? (input.initialCityLedgerRef || input.companyName || '').trim().slice(0, 150)
          : '',
      txDate: getTodayISO(),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return reservationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reservations/${reservationId}`);
  }
}

export interface PerformCheckInInput {
  reservation: ReservationDoc;
  salutation: Salutation;
  firstName: string;
  lastName: string;
  notes: string;
  channel: ChannelType;
  companyName: string;
  corporateRemarks: string;
  room: RoomDoc;
  checkInDate: string;
  checkOutDate: string;
  ratePerNight: number;
  idNumber: string;
  phone: string;
  email: string;
  address: string;
  vehiclePlate: string;
  initialPaymentAmount?: number;
  initialPaymentMethod?: PaymentMethod;
  initialReceiptNumber?: string;
  initialCityLedgerRef?: string;
}

export async function performCheckInFromReservation(input: PerformCheckInInput): Promise<void> {
  const { reservation, room } = input;
  const firstName = input.firstName.trim().slice(0, 80);
  const lastName = input.lastName.trim().slice(0, 80);
  const fullName = buildFullGuestName(input.salutation, firstName, lastName);
  const nights = calculateNights(input.checkInDate, input.checkOutDate);
  const ratePerNight = Math.max(0, Math.round(input.ratePerNight));
  const totalRoomCharge = nights * ratePerNight;
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  const resRef = doc(db, 'reservations', reservation.id);

  // Release old room if different
  if (reservation.roomId && reservation.roomId !== room.id) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: 'READY',
      currentReservationId: '',
      currentGuestName: '',
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(resRef, {
    status: 'CHECKED_IN',
    roomId: room.id,
    roomNumber: room.number,
    roomType: room.type,
    salutation: input.salutation,
    firstName,
    lastName,
    fullName,
    notes: input.notes.trim().slice(0, 1000),
    channel: input.channel,
    companyName: input.channel === 'Corporate' ? input.companyName.trim().slice(0, 150) : '',
    corporateRemarks: input.channel === 'Corporate' ? input.corporateRemarks.trim().slice(0, 500) : '',
    checkInDate: input.checkInDate,
    checkOutDate: input.checkOutDate,
    nights,
    ratePerNight,
    totalRoomCharge,
    idNumber: input.idNumber.trim().slice(0, 80),
    phone: input.phone.trim().slice(0, 40),
    email: input.email.trim().slice(0, 120),
    address: input.address.trim().slice(0, 400),
    vehiclePlate: input.vehiclePlate.trim().toUpperCase().slice(0, 30),
    checkedInAt: nowIso,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'rooms', room.id), {
    status: 'OCCUPIED',
    currentReservationId: reservation.id,
    currentGuestName: fullName,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }

  const initPayAmt = Math.max(0, Math.round(input.initialPaymentAmount || 0));
  if (initPayAmt > 0 && input.initialPaymentMethod) {
    await addFolioTransaction({
      ownerId: reservation.ownerId,
      reservation: {
        ...reservation,
        roomNumber: room.number,
        fullName,
      },
      kind: 'PAYMENT',
      category: 'Pembayaran Check-In',
      description: `Pembayaran saat Check-In (${input.initialPaymentMethod})`,
      amount: initPayAmt,
      paymentMethod: input.initialPaymentMethod,
      receiptNumber: input.initialReceiptNumber || '',
      cityLedgerRef:
        input.initialPaymentMethod === 'City Ledger'
          ? input.initialCityLedgerRef || input.companyName || ''
          : '',
      txDate: getTodayISO(),
    });
  }
}

export interface UpdateGuestDetailsInput {
  reservation: ReservationDoc;
  salutation: Salutation;
  firstName: string;
  lastName: string;
  notes: string;
  channel: ChannelType;
  companyName: string;
  corporateRemarks: string;
  idNumber: string;
  phone: string;
  email: string;
  address: string;
  vehiclePlate: string;
}

export async function updateGuestDetails(input: UpdateGuestDetailsInput): Promise<void> {
  const { reservation } = input;
  const firstName = input.firstName.trim().slice(0, 80);
  const lastName = input.lastName.trim().slice(0, 80);
  const fullName = buildFullGuestName(input.salutation, firstName, lastName);

  const batch = writeBatch(db);
  batch.update(doc(db, 'reservations', reservation.id), {
    salutation: input.salutation,
    firstName,
    lastName,
    fullName,
    notes: input.notes.trim().slice(0, 1000),
    channel: input.channel,
    companyName: input.channel === 'Corporate' ? input.companyName.trim().slice(0, 150) : '',
    corporateRemarks: input.channel === 'Corporate' ? input.corporateRemarks.trim().slice(0, 500) : '',
    idNumber: input.idNumber.trim().slice(0, 80),
    phone: input.phone.trim().slice(0, 40),
    email: input.email.trim().slice(0, 120),
    address: input.address.trim().slice(0, 400),
    vehiclePlate: input.vehiclePlate.trim().toUpperCase().slice(0, 30),
    updatedAt: serverTimestamp(),
  });

  if (
    reservation.roomId &&
    (reservation.status === 'CHECKED_IN' || reservation.status === 'RESERVED')
  ) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: reservation.status === 'CHECKED_IN' ? 'OCCUPIED' : 'BOOKED',
      currentReservationId: reservation.id,
      currentGuestName: fullName,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

export interface AddTransactionInput {
  ownerId: string;
  reservation: ReservationDoc;
  kind: TransactionKind;
  category: string;
  description: string;
  amount: number; // CHARGE can be negative for correction/discount; PAYMENT & REFUND positive
  paymentMethod: PaymentMethod;
  receiptNumber: string;
  cityLedgerRef: string;
  txDate?: string;
}

export async function addFolioTransaction(input: AddTransactionInput): Promise<void> {
  const { reservation } = input;
  const txId = generateSafeId('tx');
  const amount = Math.round(input.amount);

  const newTotalExtraCharges =
    input.kind === 'CHARGE'
      ? Math.round((reservation.totalExtraCharges || 0) + amount)
      : reservation.totalExtraCharges || 0;
  const newTotalPayments =
    input.kind === 'PAYMENT'
      ? Math.max(0, Math.round((reservation.totalPayments || 0) + amount))
      : reservation.totalPayments || 0;
  const newTotalRefunds =
    input.kind === 'REFUND'
      ? Math.max(0, Math.round((reservation.totalRefunds || 0) + Math.abs(amount)))
      : reservation.totalRefunds || 0;

  const normalizedAmount =
    input.kind === 'CHARGE' || input.kind === 'PAYMENT' ? amount : Math.abs(amount);

  const batch = writeBatch(db);
  batch.set(doc(db, 'transactions', txId), {
    ownerId: input.ownerId,
    reservationId: reservation.id,
    bookingCode: reservation.bookingCode,
    roomNumber: reservation.roomNumber || '',
    guestName: reservation.fullName,
    kind: input.kind,
    category: input.category.trim().slice(0, 60) || 'Lainnya',
    description: input.description.trim().slice(0, 300),
    amount: normalizedAmount,
    paymentMethod: input.kind === 'CHARGE' ? '' : input.paymentMethod || 'Tunai',
    receiptNumber: input.receiptNumber.trim().slice(0, 60),
    cityLedgerRef:
      input.paymentMethod === 'City Ledger' ? input.cityLedgerRef.trim().slice(0, 150) : '',
    txDate: input.txDate || getTodayISO(),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'reservations', reservation.id), {
    totalExtraCharges: newTotalExtraCharges,
    totalPayments: newTotalPayments,
    totalRefunds: newTotalRefunds,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function performCheckOut(reservation: ReservationDoc): Promise<void> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();

  batch.update(doc(db, 'reservations', reservation.id), {
    status: 'CHECKED_OUT',
    checkedOutAt: nowIso,
    updatedAt: serverTimestamp(),
  });

  // Automatically set room to DIRTY after being used (Check-Out) until cleaned by housekeeping
  if (reservation.roomId) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: 'DIRTY',
      currentReservationId: '',
      currentGuestName: '',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

export async function cancelCheckIn(
  reservation: ReservationDoc,
  releaseRoom = false
): Promise<void> {
  const batch = writeBatch(db);

  if (releaseRoom) {
    batch.update(doc(db, 'reservations', reservation.id), {
      status: 'RESERVED',
      checkedInAt: '',
      roomId: '',
      roomNumber: '',
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'reservations', reservation.id), {
      status: 'RESERVED',
      checkedInAt: '',
      updatedAt: serverTimestamp(),
    });
  }

  if (reservation.roomId) {
    if (releaseRoom) {
      batch.update(doc(db, 'rooms', reservation.roomId), {
        status: 'READY',
        currentReservationId: '',
        currentGuestName: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'rooms', reservation.roomId), {
        status: 'BOOKED',
        currentReservationId: reservation.id,
        currentGuestName: reservation.fullName,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

export async function cancelCheckOut(
  reservation: ReservationDoc,
  liveRoom?: RoomDoc
): Promise<void> {
  if (
    liveRoom &&
    liveRoom.status === 'OCCUPIED' &&
    liveRoom.currentReservationId &&
    liveRoom.currentReservationId !== reservation.id
  ) {
    throw new Error(
      `Kamar ${liveRoom.number} sedang terisi oleh ${liveRoom.currentGuestName || 'tamu lain'}. Kosongkan atau pindahkan kamar terlebih dahulu.`
    );
  }

  const batch = writeBatch(db);

  batch.update(doc(db, 'reservations', reservation.id), {
    status: 'CHECKED_IN',
    checkedOutAt: '',
    updatedAt: serverTimestamp(),
  });

  if (reservation.roomId) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: 'OCCUPIED',
      currentReservationId: reservation.id,
      currentGuestName: reservation.fullName,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

export async function cancelReservation(reservation: ReservationDoc): Promise<void> {
  const batch = writeBatch(db);

  batch.update(doc(db, 'reservations', reservation.id), {
    status: 'CANCELLED',
    updatedAt: serverTimestamp(),
  });

  if (reservation.roomId) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: 'READY',
      currentReservationId: '',
      currentGuestName: '',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}

export async function updateStayDatesAndRoom(
  reservation: ReservationDoc,
  newRoom: RoomDoc | null,
  roomType: RoomTypeKey,
  checkInDate: string,
  checkOutDate: string,
  ratePerNight: number
): Promise<void> {
  const nights = calculateNights(checkInDate, checkOutDate);
  const cleanRate = Math.max(0, Math.round(ratePerNight));
  const totalRoomCharge = nights * cleanRate;

  const batch = writeBatch(db);
  if (reservation.roomId && (!newRoom || newRoom.id !== reservation.roomId)) {
    batch.update(doc(db, 'rooms', reservation.roomId), {
      status: reservation.status === 'CHECKED_IN' ? 'DIRTY' : 'READY',
      currentReservationId: '',
      currentGuestName: '',
      updatedAt: serverTimestamp(),
    });
  }

  if (newRoom && (newRoom.id !== reservation.roomId)) {
    batch.update(doc(db, 'rooms', newRoom.id), {
      status: reservation.status === 'CHECKED_IN' ? 'OCCUPIED' : 'BOOKED',
      currentReservationId: reservation.id,
      currentGuestName: reservation.fullName,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'reservations', reservation.id), {
    roomType: newRoom ? newRoom.type : roomType,
    roomId: newRoom ? newRoom.id : '',
    roomNumber: newRoom ? newRoom.number : '',
    checkInDate,
    checkOutDate,
    nights,
    ratePerNight: cleanRate,
    totalRoomCharge,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reservations/${reservation.id}`);
  }
}
