import React, { useState } from 'react';
import {
  Mic,
  CheckCircle2,
  ShoppingCart,
  Sparkles,
  Flame,
  Server,
  MessageCircle,
  QrCode,
  Loader2,
  LogIn,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Language } from '../types';
import { STRINGS } from '../i18n/strings';
import { db, ensureAnonAuth, signInWithGoogle } from '../firebase';
import { createSeededDemoShop } from '../seedDemo';

interface LandingProps {
  language: Language;
  onToggleLanguage: () => void;
  onShopSelected: (shopId: string) => void;
}

export const Landing: React.FC<LandingProps> = ({
  language,
  onToggleLanguage,
  onShopSelected,
}) => {
  const navigate = useNavigate();
  const t = STRINGS[language];
  const [loadingOwner, setLoadingOwner] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);

  const handleTryOwnerDemo = async () => {
    try {
      setLoadingOwner(true);
      const user = await ensureAnonAuth();
      const newShopId = await createSeededDemoShop(user.uid);
      onShopSelected(newShopId);
      navigate('/owner');
    } catch (e) {
      console.error(e);
      alert(t.retryPrompt);
    } finally {
      setLoadingOwner(false);
    }
  };

  const handleGoogleOwnerLogin = async () => {
    try {
      setLoadingLogin(true);
      const user = await signInWithGoogle();
      const snap = await getDocs(
        query(collection(db, 'shops'), where('ownerUid', '==', user.uid))
      );
      if (!snap.empty) {
        const realShop = snap.docs.find((d) => !d.data().isDemo) || snap.docs[0];
        onShopSelected(realShop.id);
        navigate('/owner');
      } else {
        navigate('/onboarding');
      }
    } catch (e: any) {
      console.error(e);
      alert(
        e?.code === 'auth/operation-not-allowed'
          ? 'Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.'
          : t.retryPrompt
      );
    } finally {
      setLoadingLogin(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream text-ink">
      <header className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-marigold flex items-center justify-center border border-ink/10">
            <Mic className="w-5 h-5 text-ink" />
          </div>
          <span className="font-heading text-xl font-bold">{t.appName}</span>
        </div>
        <button
          onClick={onToggleLanguage}
          className="tap-target px-4 py-2 rounded-xl bg-white border border-borderWarm font-bold text-sm"
        >
          {language === 'hi' ? 'हिं / EN' : 'EN / हिं'}
        </button>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 pb-16">
        <div className="card-base p-6 md:p-10 text-center">
          <h1 className="font-heading text-3xl md:text-5xl font-bold text-ink leading-tight">
            {t.pitch}
          </h1>
          <p className="mt-3 text-muted text-base md:text-lg max-w-2xl mx-auto">
            {language === 'hi'
              ? 'किराना दुकानदार हिंदी, मराठी या हिंग्लिश में बोलकर अपनी ऑनलाइन दुकान, WhatsApp ऑर्डर, UPI पेमेंट और उधार खाता चलाएँ।'
              : 'Indian kirana shop owners speak in Hindi, Marathi, or Hinglish to build an online store, receive WhatsApp orders, collect UPI, and track udhaar.'}
          </p>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
            <div className="p-4 rounded-2xl bg-marigold-tint border border-marigold flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-marigold flex items-center justify-center shrink-0">
                <Mic className="w-6 h-6 text-ink" />
              </div>
              <div>
                <p className="text-xs font-bold text-muted">1</p>
                <p className="font-heading font-bold text-base">{t.step1}</p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-cream border border-borderWarm flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-borderWarm flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-brandGreen" />
              </div>
              <div>
                <p className="text-xs font-bold text-muted">2</p>
                <p className="font-heading font-bold text-base">{t.step2}</p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-cream border border-borderWarm flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-brandGreen flex items-center justify-center shrink-0">
                <ShoppingCart className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-xs font-bold text-muted">3</p>
                <p className="font-heading font-bold text-base">{t.step3}</p>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={handleTryOwnerDemo}
              disabled={loadingOwner}
              className="tap-target px-6 py-3.5 rounded-2xl bg-brandGreen hover:bg-brandGreen-dark text-white font-heading font-bold text-lg flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loadingOwner && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>{t.tryOwnerDemo}</span>
            </button>

            <button
              onClick={() => navigate('/store/demo-sharma-kirana')}
              className="tap-target px-6 py-3.5 rounded-2xl bg-marigold text-ink font-heading font-bold text-lg border border-ink/10"
            >
              {t.seeCustomerDemo}
            </button>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={handleGoogleOwnerLogin}
              disabled={loadingLogin}
              className="tap-target px-5 py-2.5 rounded-xl bg-white border border-borderWarm font-bold text-sm inline-flex items-center gap-2"
            >
              {loadingLogin ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4 text-brandGreen" />
              )}
              <span>{t.ownerGoogleLogin}</span>
            </button>

            <button
              onClick={() => navigate('/onboarding')}
              className="tap-target px-4 py-2 text-brandGreen font-bold underline text-base"
            >
              {t.setupRealShop}
            </button>
          </div>
        </div>

        <section className="mt-8 card-base p-6">
          <h2 className="font-heading text-xl font-bold mb-4">{t.builtWith}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { name: 'Gemini Flash', icon: Sparkles },
              { name: 'Firebase', icon: Flame },
              { name: 'Cloud Run / Vercel', icon: Server },
              { name: 'WhatsApp', icon: MessageCircle },
              { name: 'UPI QR', icon: QrCode },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  className="p-3 rounded-xl bg-cream border border-borderWarm flex items-center gap-2 text-sm font-semibold"
                >
                  <Icon className="w-4 h-4 text-brandGreen shrink-0" />
                  <span>{item.name}</span>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};