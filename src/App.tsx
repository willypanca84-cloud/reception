import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BedDouble,
  CalendarCheck,
  CalendarClock,
  FileBarChart2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, testFirestoreConnection } from './firebase';
import type {
  ActiveTab,
  HotelSettingDoc,
  PrintDocumentType,
  ReservationDoc,
  RoomDoc,
  TransactionDoc,
} from './types/hotel';
import { HOTEL_NAME } from './utils/hotelHelpers';
import {
  DEFAULT_HOTEL_SETTING,
  ensure50RoomsExist,
  ensureHotelSettingsExist,
} from './services/hotelService';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { RoomsView } from './components/RoomsView';
import { ReservationsView } from './components/ReservationsView';
import { FinanceView } from './components/FinanceView';
import { SettingsView } from './components/SettingsView';
import { BookingModal } from './components/BookingModal';
import { FolioModal } from './components/FolioModal';
import { PrintPreviewModal } from './components/PrintViews';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [bootstrapping, setBootstrapping] = useState(false);
  const [rooms, setRooms] = useState<RoomDoc[]>([]);
  const [reservations, setReservations] = useState<ReservationDoc[]>([]);
  const [transactions, setTransactions] = useState<TransactionDoc[]>([]);
  const [settings, setSettings] = useState<HotelSettingDoc | null>(null);

  // Modal states
  const [bookingModal, setBookingModal] = useState<{
    mode: 'RESERVE' | 'WALK_IN' | 'CHECK_IN_FROM_RESERVATION';
    initialRoom?: RoomDoc | null;
    sourceReservation?: ReservationDoc | null;
  } | null>(null);
  const [activeFolioId, setActiveFolioId] = useState<string | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintDocumentType | null>(null);
  const [pendingAutoPrintId, setPendingAutoPrintId] = useState<string | null>(null);

  // Test Firestore connection on boot
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Bootstrap 50 rooms & hotel settings on sign-in (never overwrites existing occupied/booked rooms)
  const uid = user?.uid || null;
  useEffect(() => {
    if (!authReady || !uid) {
      setRooms([]);
      setReservations([]);
      setTransactions([]);
      setSettings(null);
      return;
    }

    let cancelled = false;
    setBootstrapping(true);

    (async () => {
      try {
        await ensure50RoomsExist(uid);
        const loadedSettings = await ensureHotelSettingsExist(uid);
        if (!cancelled) {
          setSettings(loadedSettings);
        }
      } finally {
        if (!cancelled) setBootstrapping(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, uid]);

  // Real-time Firestore listeners (bounded with limit & scoped by ownerId)
  useEffect(() => {
    if (!authReady || !uid) return;

    const roomsQuery = query(
      collection(db, 'rooms'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const unsubRooms = onSnapshot(
      roomsQuery,
      (snap) => {
        const list: RoomDoc[] = snap.docs.map((d) => ({
          ...(d.data() as Omit<RoomDoc, 'id'>),
          id: d.id,
        }));
        setRooms(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    const resQuery = query(
      collection(db, 'reservations'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const unsubRes = onSnapshot(
      resQuery,
      (snap) => {
        const list: ReservationDoc[] = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<ReservationDoc, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => {
            const ta = a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const tb = b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setReservations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reservations')
    );

    const txQuery = query(
      collection(db, 'transactions'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list: TransactionDoc[] = snap.docs
          .map((d) => ({
            ...(d.data() as Omit<TransactionDoc, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    return () => {
      unsubRooms();
      unsubRes();
      unsubTx();
    };
  }, [authReady, uid]);

  // Trigger automatic receipt print once Firestore snapshot delivers the freshly updated reservation
  useEffect(() => {
    if (!pendingAutoPrintId) return;
    const found = reservations.find((r) => r.id === pendingAutoPrintId);
    if (found) {
      const resTxs = transactions.filter((t) => t.reservationId === found.id);
      setPrintDoc({ type: 'RECEIPT', reservation: found, transactions: resTxs });
      setPendingAutoPrintId(null);
    }
  }, [pendingAutoPrintId, reservations, transactions]);

  const activeFolio = useMemo(
    () => (activeFolioId ? reservations.find((r) => r.id === activeFolioId) || null : null),
    [activeFolioId, reservations]
  );

  const effectiveSettings: HotelSettingDoc =
    settings || DEFAULT_HOTEL_SETTING(uid || 'guest');

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div className="text-center">
          <p className="text-lg font-bold tracking-tight text-[#0F5C4D]">{HOTEL_NAME}</p>
          <p className="text-xs text-[#64748B] mt-1">Memuat sistem resepsionis...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const inHouseCount = reservations.filter((r) => r.status === 'CHECKED_IN').length;
  const arrivalsCount = reservations.filter((r) => r.status === 'RESERVED').length;
  const checkedOutCount = reservations.filter((r) => r.status === 'CHECKED_OUT').length;

  const navItems: Array<{ key: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'inhouse', label: `Tamu In-House (${inHouseCount})`, icon: UserCheck },
    { key: 'arrivals', label: `Kedatangan (${arrivalsCount})`, icon: CalendarClock },
    { key: 'checkedout', label: `Sudah Check-Out (${checkedOutCount})`, icon: History },
    { key: 'rooms', label: `Status Kamar (${rooms.length})`, icon: BedDouble },
    { key: 'reservations', label: 'Reservasi Kamar', icon: CalendarCheck },
    { key: 'finance', label: 'Laporan Keuangan', icon: FileBarChart2 },
    { key: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  const pageTitleMap: Record<ActiveTab, string> = {
    dashboard: 'Dashboard Resepsionis',
    inhouse: 'Daftar Tamu In-House',
    arrivals: 'Daftar Kedatangan (Arrivals)',
    checkedout: 'Daftar Tamu Sudah Check-Out',
    rooms: 'Status Kamar Real-Time (50 Kamar)',
    reservations: 'Folder Reservasi Kamar (Semua)',
    finance: 'Laporan Keuangan Harian',
    settings: 'Pengaturan HOTEL WILLY',
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 shrink-0 bg-white border-r border-[#E2E8F0]">
        <div className="px-5 py-5 border-b border-[#E2E8F0]">
          <h1 className="text-lg font-bold tracking-tight text-[#0F5C4D] whitespace-nowrap">
            {effectiveSettings.hotelName || HOTEL_NAME}
          </h1>
          <p className="text-[11px] text-[#64748B] mt-0.5">Front Desk & Billing</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ECF5F3] text-[#0F5C4D] font-semibold'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E8F0] space-y-3">
          <div className="text-xs">
            <p className="font-medium text-[#111827] truncate">{user.displayName || 'Resepsionis'}</p>
            <p className="text-[11px] text-[#64748B] truncate">{user.email}</p>
          </div>
          <button
            onClick={() => void signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-[#E2E8F0] z-50">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h1 className="text-base font-bold text-[#0F5C4D]">{HOTEL_NAME}</h1>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 rounded-md text-[#64748B]"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                      active
                        ? 'bg-[#ECF5F3] text-[#0F5C4D] font-semibold'
                        : 'text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#E2E8F0]">
              <button
                onClick={() => void signOut(auth)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-[#E2E8F0] text-[#475569]"
              aria-label="Buka menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h2 className="text-sm sm:text-base font-semibold text-[#111827] truncate">
              {pageTitleMap[activeTab]}
            </h2>
          </div>

          <button
            onClick={() => setBookingModal({ mode: 'WALK_IN' })}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Walk In Guest
          </button>
        </header>

        <main className="no-print flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {bootstrapping && rooms.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-[#111827]">
                Menyiapkan 50 kamar {HOTEL_NAME}...
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                25 Superior (10 King & 15 Twin, Lt. 1) · 15 Deluxe King (Lt. 2) · 10 Suite King (Lt. 3)
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  rooms={rooms}
                  reservations={reservations}
                  transactions={transactions}
                  onOpenWalkIn={() => setBookingModal({ mode: 'WALK_IN' })}
                  onOpenReserve={() => setBookingModal({ mode: 'RESERVE' })}
                  onOpenFolio={(res) => setActiveFolioId(res.id)}
                  onCheckInFromReservation={(res) =>
                    setBookingModal({
                      mode: 'CHECK_IN_FROM_RESERVATION',
                      sourceReservation: res,
                    })
                  }
                  onPrintReceipt={(res) =>
                    setPrintDoc({
                      type: 'RECEIPT',
                      reservation: res,
                      transactions: transactions.filter((t) => t.reservationId === res.id),
                    })
                  }
                  onPrintRegistrationA4={(res) =>
                    setPrintDoc({ type: 'REGISTRATION_A4', reservation: res })
                  }
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'rooms' && (
                <RoomsView
                  rooms={rooms}
                  reservations={reservations}
                  onCheckInRoom={(room) =>
                    setBookingModal({ mode: 'WALK_IN', initialRoom: room })
                  }
                  onOpenFolioById={(id) => setActiveFolioId(id)}
                />
              )}

              {(activeTab === 'inhouse' ||
                activeTab === 'arrivals' ||
                activeTab === 'checkedout' ||
                activeTab === 'reservations') && (
                <ReservationsView
                  key={activeTab}
                  mode={
                    activeTab === 'inhouse'
                      ? 'IN_HOUSE'
                      : activeTab === 'arrivals'
                      ? 'ARRIVALS'
                      : activeTab === 'checkedout'
                      ? 'CHECKED_OUT'
                      : 'ALL'
                  }
                  reservations={reservations}
                  rooms={rooms}
                  onOpenReserve={() => setBookingModal({ mode: 'RESERVE' })}
                  onOpenWalkIn={() => setBookingModal({ mode: 'WALK_IN' })}
                  onOpenFolio={(res) => setActiveFolioId(res.id)}
                  onCheckInFromReservation={(res) =>
                    setBookingModal({
                      mode: 'CHECK_IN_FROM_RESERVATION',
                      sourceReservation: res,
                    })
                  }
                  onPrintReceipt={(res) =>
                    setPrintDoc({
                      type: 'RECEIPT',
                      reservation: res,
                      transactions: transactions.filter((t) => t.reservationId === res.id),
                    })
                  }
                  onPrintRegistrationA4={(res) =>
                    setPrintDoc({ type: 'REGISTRATION_A4', reservation: res })
                  }
                />
              )}

              {activeTab === 'finance' && (
                <FinanceView
                  transactions={transactions}
                  reservations={reservations}
                  onPrintReport={(date) =>
                    setPrintDoc({
                      type: 'FINANCE_REPORT',
                      date,
                      transactions,
                      reservations,
                    })
                  }
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  ownerId={user.uid}
                  settings={effectiveSettings}
                  onUpdated={(next) => setSettings(next)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Booking / Walk-In / Check-In Modal */}
      {bookingModal && (
        <BookingModal
          ownerId={user.uid}
          rooms={rooms}
          mode={bookingModal.mode}
          initialRoom={bookingModal.initialRoom}
          sourceReservation={bookingModal.sourceReservation}
          autoPrintDefault={effectiveSettings.autoPrintReceipt}
          onClose={() => setBookingModal(null)}
          onCompleted={({ reservationId, mode, shouldAutoPrint }) => {
            setBookingModal(null);
            if (shouldAutoPrint && mode === 'CHECKED_IN') {
              setPendingAutoPrintId(reservationId);
            } else {
              setActiveFolioId(reservationId);
            }
          }}
        />
      )}

      {/* Folio / Digital Billing Modal */}
      {activeFolio && (
        <FolioModal
          ownerId={user.uid}
          reservation={activeFolio}
          transactions={transactions}
          rooms={rooms}
          autoPrintDefault={effectiveSettings.autoPrintReceipt}
          onClose={() => setActiveFolioId(null)}
          onCheckInFromReservation={(res) => {
            setActiveFolioId(null);
            setBookingModal({
              mode: 'CHECK_IN_FROM_RESERVATION',
              sourceReservation: res,
            });
          }}
          onPrintReceipt={(res, resTxs) =>
            setPrintDoc({ type: 'RECEIPT', reservation: res, transactions: resTxs })
          }
          onPrintRegistrationA4={(res) =>
            setPrintDoc({ type: 'REGISTRATION_A4', reservation: res })
          }
          onCheckedOut={(res, shouldAutoPrint) => {
            setActiveFolioId(null);
            if (shouldAutoPrint) {
              setPendingAutoPrintId(res.id);
            }
          }}
        />
      )}

      {/* Print Preview Modal (Receipt, Registration Form A4, Daily Finance Report) */}
      {printDoc && (
        <PrintPreviewModal
          docData={printDoc}
          settings={effectiveSettings}
          onClose={() => setPrintDoc(null)}
        />
      )}
    </div>
  );
}
