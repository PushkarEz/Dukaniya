import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { Language, ParsedCatalogAction, Shop } from './types';
import { auth, db, signOutUser } from './firebase';
import { Landing } from './pages/Landing';
import { Onboarding } from './pages/Onboarding';
import { OwnerHome } from './pages/OwnerHome';
import { ConfirmActions } from './pages/ConfirmActions';
import { Inventory } from './pages/Inventory';
import { Storefront } from './pages/Storefront';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/Orders';
import { Udhaar } from './pages/Udhaar';

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('vts_lang');
    return saved === 'en' ? 'en' : 'hi';
  });

  const [activeShopId, setActiveShopId] = useState<string | null>(() =>
    localStorage.getItem('vts_shop_id')
  );
  const [shop, setShop] = useState<Shop | null>(null);
  const [toast, setToast] = useState('');

  const [parsedState, setParsedState] = useState<{
    transcript: string;
    actions: ParsedCatalogAction[];
    audioUrl: string | null;
  }>({ transcript: '', actions: [], audioUrl: null });

  const toggleLanguage = () => {
    setLanguage((prev) => {
      const next = prev === 'hi' ? 'en' : 'hi';
      localStorage.setItem('vts_lang', next);
      return next;
    });
  };

  const handleShopSelected = (id: string) => {
    localStorage.setItem('vts_shop_id', id);
    setActiveShopId(id);
  };

  const handleLogout = async () => {
    await signOutUser().catch(() => {});
    localStorage.removeItem('vts_shop_id');
    setActiveShopId(null);
    setShop(null);
  };

  // Restore signed-in owner's shop automatically across reloads/devices
  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      if (user && !activeShopId) {
        const snap = await getDocs(
          query(collection(db, 'shops'), where('ownerUid', '==', user.uid))
        ).catch(() => null);
        if (snap && !snap.empty) {
          handleShopSelected(snap.docs[0].id);
        }
      }
    });
  }, [activeShopId]);

  useEffect(() => {
    if (!activeShopId) {
      setShop(null);
      return;
    }
    return onSnapshot(doc(db, 'shops', activeShopId), (snap) => {
      if (snap.exists()) {
        setShop({ id: snap.id, ...(snap.data() as any) });
      }
    });
  }, [activeShopId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  return (
    <BrowserRouter>
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-brandGreen text-white font-bold text-sm shadow-lg">
          {toast}
        </div>
      )}

      <Routes>
        <Route
          path="/"
          element={
            <Landing
              language={language}
              onToggleLanguage={toggleLanguage}
              onShopSelected={handleShopSelected}
            />
          }
        />
        <Route
          path="/onboarding"
          element={
            <Onboarding
              language={language}
              onToggleLanguage={toggleLanguage}
              onShopSelected={handleShopSelected}
            />
          }
        />
        <Route
          path="/owner"
          element={
            shop ? (
              <OwnerHome
                shop={shop}
                language={language}
                onToggleLanguage={toggleLanguage}
                onParsedResult={setParsedState}
                onLogout={handleLogout}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/owner/confirm"
          element={
            shop ? (
              <ConfirmActions
                shop={shop}
                language={language}
                onToggleLanguage={toggleLanguage}
                transcript={parsedState.transcript}
                initialActions={parsedState.actions}
                audioUrl={parsedState.audioUrl}
                onToast={showToast}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/owner/inventory"
          element={
            shop ? (
              <Inventory
                shop={shop}
                language={language}
                onToggleLanguage={toggleLanguage}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/owner/orders"
          element={
            shop ? (
              <Orders shop={shop} language={language} onToggleLanguage={toggleLanguage} />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/owner/udhaar"
          element={
            shop ? (
              <Udhaar shop={shop} language={language} onToggleLanguage={toggleLanguage} />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/store/:shopId"
          element={<Storefront language={language} onToggleLanguage={toggleLanguage} />}
        />
        <Route
          path="/store/:shopId/checkout"
          element={<Checkout language={language} onToggleLanguage={toggleLanguage} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}