import { useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import type { HotelSettingDoc } from '../types/hotel';
import { updateHotelSettings } from '../services/hotelService';

interface SettingsViewProps {
  ownerId: string;
  settings: HotelSettingDoc;
  onUpdated: (next: HotelSettingDoc) => void;
}

export function SettingsView({ ownerId, settings, onUpdated }: SettingsViewProps) {
  const [hotelName, setHotelName] = useState(settings.hotelName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [taxNote, setTaxNote] = useState(settings.taxNote);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(settings.autoPrintReceipt);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        hotelName,
        address,
        phone,
        email,
        taxNote,
        autoPrintReceipt,
        receiptSeq: settings.receiptSeq || 1,
      };
      await updateHotelSettings(ownerId, payload);
      onUpdated({ ...settings, ...payload });
      setMessage({ type: 'ok', text: 'Pengaturan profil HOTEL WILLY berhasil disimpan.' });
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl bg-white border border-[#E2E8F0] rounded-xl p-6">
      <h2 className="text-base font-semibold text-[#111827]">
        Profil Properti & Pengaturan Cetak
      </h2>
      <p className="text-xs text-[#64748B] mt-1 mb-5">
        Informasi ini ditampilkan pada kop Struk Pembayaran, Registration Form A4, dan Laporan
        Keuangan Harian.
      </p>

      {message && (
        <div
          className={`text-xs px-3.5 py-2.5 rounded-lg border mb-4 ${
            message.type === 'ok'
              ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
              : 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#334155] mb-1">Nama Hotel</label>
          <input
            type="text"
            required
            maxLength={100}
            value={hotelName}
            onChange={(e) => setHotelName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#334155] mb-1">Alamat Lengkap</label>
          <input
            type="text"
            maxLength={300}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">Telepon</label>
            <input
              type="text"
              maxLength={60}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1">Email</label>
            <input
              type="email"
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#334155] mb-1">
            Catatan Pajak pada Struk
          </label>
          <input
            type="text"
            maxLength={150}
            value={taxNote}
            onChange={(e) => setTaxNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>
        <label className="flex items-center gap-2.5 text-xs text-[#334155] pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={autoPrintReceipt}
            onChange={(e) => setAutoPrintReceipt(e.target.checked)}
            className="rounded border-[#CBD5E1] text-[#0F5C4D]"
          />
          Aktifkan pratinjau cetak struk otomatis setelah Check-In & Check-Out
        </label>

        <div className="pt-3 border-t border-[#E2E8F0] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#0F5C4D] rounded-lg hover:bg-[#0B473B] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}
