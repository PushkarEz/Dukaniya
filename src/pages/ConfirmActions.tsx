import React, { useState } from 'react';
import { Trash2, AlertTriangle, Volume2, Mic } from 'lucide-react';
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { ProductTile } from '../components/ProductTile';
import { Language, ParsedCatalogAction, Product, Shop } from '../types';
import { STRINGS } from '../i18n/strings';
import { db } from '../firebase';

interface ConfirmActionsProps {
  shop: Shop;
  language: Language;
  onToggleLanguage: () => void;
  transcript: string;
  initialActions: ParsedCatalogAction[];
  audioUrl: string | null;
  onToast: (msg: string) => void;
}

export const ConfirmActions: React.FC<ConfirmActionsProps> = ({
  shop,
  language,
  onToggleLanguage,
  transcript,
  initialActions,
  audioUrl,
  onToast,
}) => {
  const navigate = useNavigate();
  const t = STRINGS[language];
  const [actions, setActions] = useState<ParsedCatalogAction[]>(initialActions);
  const [saving, setSaving] = useState(false);

  const statusLabel = (type: ParsedCatalogAction['type']) => {
    switch (type) {
      case 'add':
        return t.statusNew;
      case 'update_price':
        return t.statusPrice;
      case 'out_of_stock':
        return t.statusOOS;
      case 'back_in_stock':
        return t.statusBack;
      case 'remove':
        return t.statusRemove;
      case 'discount':
        return t.statusDiscount;
    }
  };

  const updatePrice = (id: string, val: string) => {
    const num = val === '' ? null : Number(val);
    setActions((prev) => prev.map((a) => (a.id === id ? { ...a, price: num } : a)));
  };

  const removeAction = (id: string) => {
    setActions((prev) => prev.filter((a) => a.id !== id));
  };

  const handlePublish = async () => {
    if (actions.length === 0) return;
    setSaving(true);
    try {
      const snap = await getDocs(collection(db, 'shops', shop.id, 'products'));
      const existingProducts = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Product[];

      const batch = writeBatch(db);
      const now = Date.now();

      for (const act of actions) {
        const targetId =
          act.matchedProductId ||
          existingProducts.find(
            (p) => p.name.toLowerCase() === act.productName.toLowerCase()
          )?.id ||
          null;

        if (act.type === 'discount' && act.appliesToCategory) {
          const pct = act.discountPercent || 0;
          existingProducts
            .filter((p) => p.category === act.appliesToCategory)
            .forEach((p) => {
              batch.update(doc(db, 'shops', shop.id, 'products', p.id), {
                discountPercent: pct,
                updatedAt: now,
              });
            });
          continue;
        }

        if (act.type === 'remove' && targetId) {
          batch.delete(doc(db, 'shops', shop.id, 'products', targetId));
          continue;
        }

        if (targetId) {
          const patch: any = { updatedAt: now };
          if (act.type === 'out_of_stock') patch.inStock = false;
          if (act.type === 'back_in_stock') patch.inStock = true;
          if (act.price !== null) patch.price = act.price;
          if (act.discountPercent) patch.discountPercent = act.discountPercent;
          batch.update(doc(db, 'shops', shop.id, 'products', targetId), patch);
        } else if (act.type === 'add' || act.type === 'update_price' || act.type === 'back_in_stock') {
          const newRef = doc(collection(db, 'shops', shop.id, 'products'));
          batch.set(newRef, {
            name: act.productName,
            category: act.category,
            price: act.price ?? 0,
            unit: act.unit || '1 pc',
            inStock: act.type !== 'out_of_stock',
            discountPercent: act.discountPercent || null,
            updatedAt: now,
          });
        }
      }

      await batch.commit();

      const msg =
        language === 'hi'
          ? `${actions.length} सामान दुकान पर डाल दिए गए`
          : `${actions.length} items updated in your shop`;
      onToast(msg);

      if ('speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(msg);
        utter.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
        window.speechSynthesis.speak(utter);
      }

      navigate('/owner');
    } catch (err) {
      console.error(err);
      alert(t.retryPrompt);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-28">
      <Header
        title={t.confirmTitle}
        language={language}
        onToggleLanguage={onToggleLanguage}
        onBack={() => navigate('/owner')}
      />

      <main className="p-4 space-y-4">
        <div className="card-base p-4">
          <p className="text-xs font-bold text-muted mb-1">Transcript</p>
          <p className="text-base font-medium">{transcript}</p>
          {audioUrl && (
            <div className="mt-3 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-brandGreen" />
              <audio controls src={audioUrl} className="h-9 w-full" />
            </div>
          )}
        </div>

        <p className="font-heading font-bold text-base">
          {language === 'hi'
            ? `${actions.length} सामान मिले, ${actions.length} बदलाव`
            : `${actions.length} items found, ${actions.length} changes`}
        </p>

        <div className="space-y-3">
          {actions.map((act) => {
            const needsPrice =
              act.type === 'add' || act.type === 'update_price' || act.type === 'back_in_stock';
            const lowConfidence =
              act.confidence < 0.75 || (needsPrice && (act.price === null || act.price <= 0));

            return (
              <div
                key={act.id}
                className={`rounded-2xl p-3.5 border ${
                  lowConfidence
                    ? 'bg-amberWarn-bg border-amberWarn-border'
                    : 'bg-white border-borderWarm'
                }`}
              >
                <div className="flex items-start gap-3">
                  <ProductTile name={act.productName} category={act.category} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-heading font-bold text-base truncate">{act.productName}</p>
                      <button
                        onClick={() => removeAction(act.id)}
                        aria-label="Remove"
                        className="tap-target flex items-center justify-center text-muted hover:text-danger"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-marigold-tint text-ink">
                        {statusLabel(act.type)}
                      </span>
                      {act.unit && <span className="text-xs text-muted">{act.unit}</span>}
                      {act.discountPercent ? (
                        <span className="text-xs font-bold text-brandGreen">
                          -{act.discountPercent}%
                        </span>
                      ) : null}
                    </div>

                    {act.type !== 'out_of_stock' && act.type !== 'remove' && act.type !== 'discount' && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <span className="font-bold">₹</span>
                        <input
                          type="number"
                          value={act.price ?? ''}
                          onChange={(e) => updatePrice(act.id, e.target.value)}
                          placeholder="0"
                          className="w-28 min-h-[44px] px-3 rounded-xl border border-borderWarm bg-white font-bold"
                        />
                      </div>
                    )}

                    {lowConfidence && (
                      <p className="mt-2 text-xs font-semibold text-ink flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amberWarn-border shrink-0" />
                        <span>
                          {language === 'hi'
                            ? `आवाज़ साफ़ नहीं थी — ₹${act.price ?? '?'} सही है?`
                            : `Didn't catch that clearly — is ₹${act.price ?? '?'} right?`}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-borderWarm p-3 flex gap-2.5">
        <button
          onClick={() => navigate('/owner')}
          className="tap-target px-4 py-3 rounded-xl bg-marigold text-ink font-bold text-sm flex items-center gap-1.5"
        >
          <Mic className="w-4 h-4" />
          <span>{t.speakAgain}</span>
        </button>
        <button
          onClick={handlePublish}
          disabled={saving || actions.length === 0}
          className="flex-1 tap-target py-3 rounded-xl bg-brandGreen hover:bg-brandGreen-dark text-white font-heading font-bold text-base disabled:opacity-50"
        >
          {saving ? '...' : t.confirmPublish}
        </button>
      </footer>
    </div>
  );
};