import React, { useState } from 'react';
import { collection, doc, setDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { Language } from '../types';
import { STRINGS } from '../i18n/strings';
import { db, ensureAnonAuth } from '../firebase';

interface OnboardingProps {
  language: Language;
  onToggleLanguage: () => void;
  onShopSelected: (shopId: string) => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({
  language,
  onToggleLanguage,
  onShopSelected,
}) => {
  const navigate = useNavigate();
  const t = STRINGS[language];

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [upiId, setUpiId] = useState('');
  const [area, setArea] = useState('');
  const [radiusKm, setRadiusKm] = useState('2');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPhone = whatsapp.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError(t.invalidWhatsapp);
      return;
    }
    if (!/^[\w.\-]+@[\w.\-]+$/.test(upiId.trim())) {
      setError(t.invalidUpi);
      return;
    }

    try {
      setSaving(true);
      const user = await ensureAnonAuth();
      const shopRef = doc(collection(db, 'shops'));
      await setDoc(shopRef, {
        ownerUid: user.uid,
        name: name.trim(),
        ownerName: ownerName.trim(),
        whatsapp: cleanPhone,
        upiId: upiId.trim(),
        area: area.trim(),
        radiusKm: Number(radiusKm) || 2,
        isDemo: false,
        createdAt: Date.now(),
      });
      onShopSelected(shopRef.id);
      navigate('/owner');
    } catch (err) {
      console.error(err);
      setError(t.retryPrompt);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream">
      <Header
        title={t.onboardingTitle}
        language={language}
        onToggleLanguage={onToggleLanguage}
        onBack={() => navigate('/')}
      />
      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <div className="card-base p-4 space-y-3">
          <div>
            <label className="block text-sm font-bold mb-1">{t.shopNameLabel} *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="शर्मा किराना स्टोर"
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-bold mb-1">{t.ownerNameLabel} *</label>
            <input
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="रमेश"
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
            />
          </div>
          <div>
            <label className="block text-sm font-bold mb-1">{t.whatsappLabel} *</label>
            <div className="flex items-center gap-2">
              <span className="px-3 min-h-[44px] flex items-center rounded-xl border border-borderWarm bg-cream font-bold">
                +91
              </span>
              <input
                required
                inputMode="numeric"
                maxLength={10}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
                placeholder="9876543210"
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-bold mb-1">{t.upiLabel} *</label>
            <input
              required
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="ramesh@okicici"
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold mb-1">{t.areaLabel} *</label>
              <input
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="दादर वेस्ट"
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
              />
            </div>
            <div>
              <label className="block text-sm font-bold mb-1">{t.radiusLabel} *</label>
              <input
                required
                type="number"
                min={1}
                max={25}
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-danger-bg border border-danger text-danger text-sm font-semibold">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full tap-target py-3.5 rounded-2xl bg-brandGreen hover:bg-brandGreen-dark text-white font-heading font-bold text-lg"
        >
          {saving ? '...' : t.createShopBtn}
        </button>
      </form>
    </div>
  );
};