import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { HOTEL_NAME, LOBBY_IMAGE } from '../utils/hotelHelpers';
import { LogIn } from 'lucide-react';

export function LoginView() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] grid lg:grid-cols-12 items-stretch">
      {/* Left Architectural Image Panel */}
      <div className="relative hidden lg:block lg:col-span-7 overflow-hidden bg-[#1E293B]">
        <img
          src={LOBBY_IMAGE}
          alt="Lobi resepsionis HOTEL WILLY"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent flex flex-col justify-end p-12 text-white">
          <p className="text-sm font-medium tracking-wide text-white/80 mb-2">
            Front Desk & Property Management
          </p>
          <h2 className="text-4xl font-semibold tracking-tight leading-tight max-w-lg text-balance">
            Operasional resepsionis {HOTEL_NAME} dalam satu meja kerja.
          </h2>
          <p className="text-sm text-white/80 mt-4 max-w-md leading-relaxed">
            50 kamar real-time (25 Superior Lt. 1: 10 King & 15 Twin, 15 Deluxe King Lt. 2, 10
            Suite King Lt. 3) dengan reservasi OTA & Corporate, billing digital inkl. pajak 21%,
            cetak struk, dan Registration Form A4.
          </p>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <div className="lg:col-span-5 flex flex-col justify-center items-center p-8 sm:p-12 bg-white">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F5C4D]">{HOTEL_NAME}</h1>
            <p className="text-sm text-[#64748B] mt-1.5">
              Masuk untuk mengakses sistem resepsionis, status 50 kamar, dan laporan keuangan
              harian.
            </p>
          </div>

          <div className="space-y-4">
            <button
              onClick={handleSignIn}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>

            {errorMsg && (
              <p className="text-xs text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg px-3 py-2">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="mt-10 pt-6 border-t border-[#E2E8F0] grid grid-cols-3 gap-4 text-left">
            <div>
              <p className="font-mono text-base font-semibold text-[#111827] tabular-nums">50</p>
              <p className="text-xs text-[#64748B]">Total Kamar</p>
            </div>
            <div>
              <p className="font-mono text-base font-semibold text-[#111827] tabular-nums">21%</p>
              <p className="text-xs text-[#64748B]">Incl. Pajak & Svc</p>
            </div>
            <div>
              <p className="font-mono text-base font-semibold text-[#111827]">A4</p>
              <p className="text-xs text-[#64748B]">Reg. Form & Struk</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
