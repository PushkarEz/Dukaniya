import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Search, Minus, Plus, Loader2 } from 'lucide-react';
import { collection, doc, getDoc, onSnapshot } from 'firebase/firestore';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { DemoBanner } from '../components/DemoBanner';
import { ProductTile } from '../components/ProductTile';
import { Language, OrderItem, Product, Shop } from '../types';
import { STRINGS } from '../i18n/strings';
import { db } from '../firebase';
import { DEMO_PRODUCTS, DEMO_PUBLIC_SHOP, ensurePublicDemoStorefront } from '../seedDemo';
import { CATEGORIES, CATEGORY_EN } from '../utils/categoryStyles';
import { formatINR } from '../utils/format';
import { blobToBase64, isMediaRecorderSupported, pickAudioMimeType } from '../utils/audioRecorder';

export const Storefront: React.FC<{
  language: Language;
  onToggleLanguage: () => void;
}> = ({ language, onToggleLanguage }) => {
  const { shopId = 'demo-sharma-kirana' } = useParams();
  const navigate = useNavigate();
  const t = STRINGS[language];

  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [cart, setCart] = useState<Record<string, OrderItem>>(() => {
    try {
      return JSON.parse(localStorage.getItem(`cart_${shopId}`) || '{}');
    } catch {
      return {};
    }
  });

  const [voiceSearching, setVoiceSearching] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    localStorage.setItem(`cart_${shopId}`, JSON.stringify(cart));
  }, [cart, shopId]);

  useEffect(() => {
    let unsubShop: (() => void) | undefined;
    let unsubProds: (() => void) | undefined;

    (async () => {
      try {
        if (shopId === 'demo-sharma-kirana') {
          await ensurePublicDemoStorefront().catch(() => {});
        }
        const shopSnap = await getDoc(doc(db, 'shops', shopId));
        if (shopSnap.exists()) {
          unsubShop = onSnapshot(doc(db, 'shops', shopId), (s) => {
            if (s.exists()) setShop({ id: s.id, ...(s.data() as any) });
          });
        } else if (shopId === 'demo-sharma-kirana') {
          setShop(DEMO_PUBLIC_SHOP);
          setProducts(DEMO_PRODUCTS.map((p, i) => ({ id: `prod-${i + 1}`, ...p })));
          return;
        }

        unsubProds = onSnapshot(collection(db, 'shops', shopId, 'products'), (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Product[];
          list.sort((a, b) => Number(b.inStock) - Number(a.inStock));
          setProducts(list);
        });
      } catch {
        if (shopId === 'demo-sharma-kirana') {
          setShop(DEMO_PUBLIC_SHOP);
          setProducts(DEMO_PRODUCTS.map((p, i) => ({ id: `prod-${i + 1}`, ...p })));
        }
      }
    })();

    return () => {
      if (unsubShop) unsubShop();
      if (unsubProds) unsubProds();
    };
  }, [shopId]);

  const effectivePrice = (p: Product) => {
    if (!p.discountPercent) return p.price;
    return Math.round(p.price * (1 - p.discountPercent / 100));
  };

  const updateCart = (p: Product, delta: number) => {
    if (!p.inStock || shop?.isOpen === false) return;
    setCart((prev) => {
      const current = prev[p.id];
      const nextQty = (current?.qty || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[p.id];
        return copy;
      }
      return {
        ...prev,
        [p.id]: {
          productId: p.id,
          name: p.name,
          price: effectivePrice(p),
          unit: p.unit,
          qty: nextQty,
        },
      };
    });
  };

  const handleVoiceSearch = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!isMediaRecorderSupported()) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setVoiceSearching(true);
        try {
          const blob = new Blob(chunksRef.current, { type: mimeType });
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/voice-search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType, language }),
          });
          const data = await res.json();
          if (data.query) setSearch(data.query);
        } finally {
          setVoiceSearching(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
          setRecording(false);
        }
      }, 6000);
    } catch {
      // Ignore if mic blocked
    }
  };

  const filtered = products.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchesCat = selectedCat === 'ALL' || p.category === selectedCat;
    return matchesSearch && matchesCat;
  });

  const cartItems = Object.values(cart);
  const totalCount = cartItems.reduce((s, i) => s + i.qty, 0);
  const totalAmount = cartItems.reduce((s, i) => s + i.price * i.qty, 0);

  if (!shop) {
    return (
      <div className="min-h-screen max-w-[480px] mx-auto bg-cream flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brandGreen" />
      </div>
    );
  }

  const isOpen = shop.isOpen !== false;

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-24">
      <Header
        green
        title={shop.name}
        subtitle={`${shop.area} · ${shop.radiusKm} km · ${t.deliveryIn30}`}
        rightBadge={isOpen ? t.openNow : t.closedNow}
        language={language}
        onToggleLanguage={onToggleLanguage}
      />
      <DemoBanner language={language} isDemo={shop.isDemo} />

      {!isOpen && (
        <div className="bg-danger-bg border-b border-danger px-4 py-2.5 text-xs font-bold text-danger">
          {t.shopClosedNote}
        </div>
      )}

      <main className="p-4 space-y-3">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchStore}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-borderWarm bg-white"
            />
          </div>
          <button
            onClick={handleVoiceSearch}
            aria-label="Voice Search"
            className={`tap-target px-3.5 rounded-xl bg-marigold text-ink border border-ink/10 flex items-center justify-center ${
              recording ? 'animate-pulse' : ''
            }`}
          >
            {voiceSearching ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : recording ? (
              <Square className="w-5 h-5 fill-ink" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCat('ALL')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 min-h-[36px] ${
              selectedCat === 'ALL'
                ? 'bg-brandGreen text-white border-brandGreen'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.allCategories}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 min-h-[36px] ${
                selectedCat === cat
                  ? 'bg-brandGreen text-white border-brandGreen'
                  : 'bg-white border-borderWarm text-ink'
              }`}
            >
              {language === 'en' ? CATEGORY_EN[cat] : cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {filtered.map((p) => {
            const qty = cart[p.id]?.qty || 0;
            const finalPrice = effectivePrice(p);
            return (
              <div
                key={p.id}
                className={`card-base p-3 flex flex-col justify-between ${
                  !p.inStock ? 'opacity-55 bg-cream' : ''
                }`}
              >
                <div>
                  <ProductTile name={p.name} category={p.category} imageUrl={p.imageUrl} />
                  <p className="mt-2 font-heading font-bold text-base leading-snug">{p.name}</p>
                  <p className="text-xs text-muted">{p.unit}</p>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-heading text-lg font-bold">{formatINR(finalPrice)}</span>
                    {p.discountPercent ? (
                      <span className="text-xs line-through text-muted">{formatINR(p.price)}</span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3">
                  {!p.inStock ? (
                    <button
                      disabled
                      className="w-full min-h-[44px] px-2 rounded-xl bg-borderWarm text-muted text-xs font-bold cursor-not-allowed"
                    >
                      {t.notInStock}
                    </button>
                  ) : !isOpen ? (
                    <button
                      disabled
                      className="w-full min-h-[44px] px-2 rounded-xl bg-borderWarm text-muted text-xs font-bold cursor-not-allowed"
                    >
                      {t.closedNow}
                    </button>
                  ) : qty === 0 ? (
                    <button
                      onClick={() => updateCart(p, 1)}
                      className="w-full tap-target rounded-xl bg-brandGreen text-white font-bold text-sm"
                    >
                      {t.addBtn}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-brandGreen bg-brandGreen text-white min-h-[44px]">
                      <button
                        onClick={() => updateCart(p, -1)}
                        className="tap-target flex items-center justify-center px-3"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-bold">{qty}</span>
                      <button
                        onClick={() => updateCart(p, 1)}
                        className="tap-target flex items-center justify-center px-3"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {isOpen && totalCount > 0 && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[456px] z-40">
          <button
            onClick={() => navigate(`/store/${shop.id}/checkout`)}
            className="w-full tap-target px-5 py-3.5 rounded-2xl bg-brandGreen hover:bg-brandGreen-dark text-white flex items-center justify-between font-heading font-bold text-lg shadow-lg"
          >
            <span>
              {totalCount} {t.itemsCount} · {formatINR(totalAmount)}
            </span>
            <span>{t.orderNow}</span>
          </button>
        </div>
      )}
    </div>
  );
};