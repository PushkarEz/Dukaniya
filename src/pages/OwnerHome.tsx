import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Share2,
  Copy,
  Check,
  ExternalLink,
  Keyboard,
  Loader2,
  AlertCircle,
  LogOut,
} from 'lucide-react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { BottomNav } from '../components/BottomNav';
import { DemoBanner } from '../components/DemoBanner';
import { Language, Order, ParsedCatalogAction, Product, Shop, UdhaarCustomer } from '../types';
import { STRINGS } from '../i18n/strings';
import { auth, db } from '../firebase';
import { buildWhatsAppLink, formatINR } from '../utils/format';
import { blobToBase64, isMediaRecorderSupported, pickAudioMimeType } from '../utils/audioRecorder';

interface OwnerHomeProps {
  shop: Shop;
  language: Language;
  onToggleLanguage: () => void;
  onParsedResult: (data: {
    transcript: string;
    actions: ParsedCatalogAction[];
    audioUrl: string | null;
  }) => void;
  onLogout: () => Promise<void>;
}

const PREFILLED_TEXT =
  'आज नया स्टॉक आया — Parle-G दस रुपये, Amul बटर पचपन, Tata नमक अट्ठाईस। Maggi खत्म हो गया।';

const EXAMPLE_CHIPS = [
  'आज नया स्टॉक आया — Parle-G दस रुपये, Amul बटर पचपन, Tata नमक अट्ठाईस। Maggi खत्म हो गया।',
  'सब बिस्किट पे 10% off लगा दो और Maggi वापस आया 14 रुपये।',
  'Amul Taaza दूध सत्ताईस रुपये, Lays बीस रुपये, Kissan जाम साठ रुपये।',
];

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // Ignore autoplay block
  }
}

export const OwnerHome: React.FC<OwnerHomeProps> = ({
  shop,
  language,
  onToggleLanguage,
  onParsedResult,
  onLogout,
}) => {
  const navigate = useNavigate();
  const t = STRINGS[language];

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UdhaarCustomer[]>([]);
  const [copied, setCopied] = useState(false);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [showTyping, setShowTyping] = useState(false);
  const [typedText, setTypedText] = useState(PREFILLED_TEXT);
  const [processingState, setProcessingState] = useState<'idle' | 'listening' | 'understanding'>('idle');
  const [aiError, setAiError] = useState('');
  const [micWarning, setMicWarning] = useState('');
  const [lastPayload, setLastPayload] = useState<{
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    audioUrl?: string | null;
  } | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [editShopName, setEditShopName] = useState(shop.name);
  const [editWhatsapp, setEditWhatsapp] = useState(shop.whatsapp);
  const [editUpi, setEditUpi] = useState(shop.upiId);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const prevPendingCount = useRef<number | null>(null);

  useEffect(() => {
    const unsub1 = onSnapshot(collection(db, 'shops', shop.id, 'products'), (snap) => {
      setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    });
    const unsub2 = onSnapshot(collection(db, 'shops', shop.id, 'orders'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Order[];
      list.sort((a, b) => b.createdAt - a.createdAt);
      const pendingCount = list.filter((o) => o.status === 'pending').length;
      if (prevPendingCount.current !== null && pendingCount > prevPendingCount.current) {
        playOrderChime();
      }
      prevPendingCount.current = pendingCount;
      setOrders(list);
    });
    const unsub3 = onSnapshot(collection(db, 'shops', shop.id, 'customers'), (snap) => {
      setCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    });
    return () => {
      unsub1();
      unsub2();
      unsub3();
    };
  }, [shop.id]);

  const isOpen = shop.isOpen !== false;
  const storeUrl = `${window.location.origin}/store/${shop.id}`;

  const toggleShopOpen = async () => {
    await updateDoc(doc(db, 'shops', shop.id), { isOpen: !isOpen });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(storeUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = () => {
    const msg =
      language === 'hi'
        ? `नमस्ते! ${shop.name} अब ऑनलाइन है। यहाँ से ऑर्डर करें: ${storeUrl}`
        : `Hello! ${shop.name} is now online. Order here: ${storeUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const callParseApi = async (payload: {
    audioBase64?: string;
    mimeType?: string;
    text?: string;
    audioUrl?: string | null;
  }) => {
    setLastPayload(payload);
    setAiError('');
    setProcessingState('understanding');

    try {
      const res = await fetch('/api/parse-voice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': auth.currentUser?.uid || shop.ownerUid,
        },
        body: JSON.stringify({
          audioBase64: payload.audioBase64,
          mimeType: payload.mimeType,
          text: payload.text,
          language,
          catalog: products.map((p) => ({
            id: p.id,
            name: p.name,
            price: p.price,
            unit: p.unit,
            inStock: p.inStock,
          })),
        }),
      });

      const raw = await res.text();
      let data: any = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(t.retryPrompt);
      }

      if (!res.ok) {
        throw new Error(data.error || t.retryPrompt);
      }

      const actions: ParsedCatalogAction[] = (data.actions || []).map((a: any, idx: number) => ({
        ...a,
        id: `act-${Date.now()}-${idx}`,
      }));

      setProcessingState('idle');
      onParsedResult({
        transcript: data.transcript || payload.text || '',
        actions,
        audioUrl: payload.audioUrl || null,
      });
      navigate('/owner/confirm');
    } catch (err: any) {
      setProcessingState('idle');
      setAiError(err.message || t.retryPrompt);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const toggleRecording = async () => {
    if (recording) {
      stopRecording();
      return;
    }

    if (!isMediaRecorderSupported()) {
      setMicWarning(t.micDenied);
      setShowTyping(true);
      return;
    }

    try {
      setAiError('');
      setMicWarning('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size > 5 * 1024 * 1024) {
          setAiError(
            language === 'hi'
              ? 'ऑडियो 5 MB से बड़ा है। कृपया छोटा संदेश बोलें।'
              : 'Audio exceeds 5 MB limit. Please record a shorter clip.'
          );
          return;
        }
        const audioUrl = URL.createObjectURL(blob);
        const audioBase64 = await blobToBase64(blob);
        await callParseApi({ audioBase64, mimeType, audioUrl });
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsed(0);
      timerRef.current = window.setInterval(() => {
        setElapsed((prev) => {
          if (prev + 1 >= 60) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setMicWarning(t.micDenied);
      setShowTyping(true);
    }
  };

  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const latestPending = pendingOrders[0];
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const todayOrderCount = orders.filter((o) => o.createdAt >= todayStart).length;
  const totalUdhaar = customers.reduce((sum, c) => sum + (c.totalDue || 0), 0);

  const acceptOrder = async (orderId: string) => {
    await updateDoc(doc(db, 'shops', shop.id, 'orders', orderId), { status: 'accepted' });
  };

  const saveSettings = async () => {
    const cleanPhone = editWhatsapp.replace(/\D/g, '').slice(-10);
    await updateDoc(doc(db, 'shops', shop.id), {
      name: editShopName.trim() || shop.name,
      whatsapp: cleanPhone.length === 10 ? cleanPhone : shop.whatsapp,
      upiId: editUpi.trim() || shop.upiId,
    });
    setShowSettings(false);
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-24">
      <Header
        title={`${t.namaste}, ${shop.ownerName}${t.ji ? ' ' + t.ji : ''}`}
        subtitle={shop.name}
        language={language}
        onToggleLanguage={onToggleLanguage}
        onSettings={() => setShowSettings(true)}
      />
      <DemoBanner language={language} isDemo={shop.isDemo} />

      <main className="p-4 space-y-4">
        <div className="rounded-2xl bg-brandGreen text-white p-4">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-xs font-semibold text-white/80">{t.yourStoreLink}</p>
            <button
              onClick={toggleShopOpen}
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                isOpen ? 'bg-marigold text-ink' : 'bg-danger-bg text-danger'
              }`}
            >
              {isOpen ? t.openNow : t.closedNow}
            </button>
          </div>
          <p className="text-sm font-bold truncate mt-0.5">{storeUrl}</p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={handleShare}
              className="tap-target flex-1 px-3 py-2 rounded-xl bg-white text-brandGreen font-bold text-sm flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>{t.share}</span>
            </button>
            <button
              onClick={handleCopy}
              className="tap-target flex-1 px-3 py-2 rounded-xl bg-brandGreen-dark border border-white/25 text-white font-bold text-sm flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? t.copied : t.copyLink}</span>
            </button>
          </div>
          <a
            href={`/store/${shop.id}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-marigold underline"
          >
            <span>{t.viewAsCustomer}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="card-base p-3 text-center">
            <p className="text-xs text-muted font-semibold">{t.todayOrders}</p>
            <p className="font-heading text-2xl font-bold mt-0.5">{todayOrderCount}</p>
          </div>
          <div className="card-base p-3 text-center">
            <p className="text-xs text-muted font-semibold">{t.totalItems}</p>
            <p className="font-heading text-2xl font-bold mt-0.5">{products.length}</p>
          </div>
          <div className="card-base p-3 text-center">
            <p className="text-xs text-muted font-semibold">{t.totalUdhaarDue}</p>
            <p className="font-heading text-2xl font-bold text-danger mt-0.5">
              {formatINR(totalUdhaar)}
            </p>
          </div>
        </div>

        <div className="card-base p-5 flex flex-col items-center text-center">
          <div
            className={`w-[196px] h-[196px] rounded-full bg-marigold-tint flex items-center justify-center ${
              recording ? 'animate-pulse ring-4 ring-marigold' : ''
            }`}
          >
            <button
              onClick={toggleRecording}
              disabled={processingState !== 'idle'}
              className="w-[140px] h-[140px] rounded-full bg-marigold text-ink border-2 border-ink/10 flex flex-col items-center justify-center gap-1.5 shadow-sm"
            >
              {processingState !== 'idle' ? (
                <Loader2 className="w-10 h-10 animate-spin" />
              ) : recording ? (
                <Square className="w-10 h-10 fill-ink" />
              ) : (
                <Mic className="w-11 h-11" />
              )}
              <span className="font-heading text-sm font-bold leading-tight px-2">
                {processingState === 'understanding'
                  ? t.understanding
                  : recording
                  ? `00:${String(elapsed).padStart(2, '0')} / 01:00`
                  : t.speakToAdd}
              </span>
            </button>
          </div>

          <p className="mt-3 text-sm font-semibold text-muted">
            {recording ? t.tapToStop : t.tapAndSpeak}
          </p>

          <button
            onClick={() => setShowTyping((s) => !s)}
            className="mt-3 tap-target inline-flex items-center gap-1.5 text-sm font-bold text-brandGreen underline"
          >
            <Keyboard className="w-4 h-4" />
            <span>{t.tryByTyping}</span>
          </button>

          {micWarning && (
            <p className="mt-2 text-xs font-semibold text-danger bg-danger-bg px-3 py-1.5 rounded-xl">
              {micWarning}
            </p>
          )}

          {showTyping && (
            <div className="w-full mt-4 text-left space-y-2.5 border-t border-borderWarm pt-3">
              <textarea
                rows={3}
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                className="w-full p-3 rounded-xl border border-borderWarm bg-cream text-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_CHIPS.map((chip, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setTypedText(chip)}
                    className="text-xs px-2.5 py-1.5 rounded-lg bg-marigold-tint border border-marigold text-ink font-medium text-left"
                  >
                    {chip.slice(0, 42)}…
                  </button>
                ))}
              </div>
              <button
                onClick={() => callParseApi({ text: typedText })}
                disabled={!typedText.trim() || processingState !== 'idle'}
                className="w-full tap-target py-2.5 rounded-xl bg-brandGreen text-white font-heading font-bold"
              >
                {processingState === 'understanding' ? t.understanding : t.parseNow}
              </button>
            </div>
          )}

          {aiError && (
            <div className="w-full mt-3 p-3 rounded-xl bg-danger-bg border border-danger text-danger text-sm flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{aiError}</span>
              </div>
              {lastPayload && (
                <button
                  onClick={() => callParseApi(lastPayload)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-danger font-bold text-xs shrink-0"
                >
                  {t.retry}
                </button>
              )}
            </div>
          )}
        </div>

        <section className="card-base p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-heading text-lg font-bold">{t.newOrder}</h2>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-marigold-tint text-ink">
              {pendingOrders.length}
            </span>
          </div>

          {!latestPending ? (
            <p className="text-sm text-muted">{t.noPendingOrders}</p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-bold">
                    #{latestPending.shortId} · {latestPending.customerName}
                  </p>
                  <p className="text-xs text-muted">
                    {latestPending.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                  </p>
                </div>
                <p className="font-heading text-xl font-bold">{formatINR(latestPending.total)}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => acceptOrder(latestPending.id)}
                  className="flex-1 tap-target py-2 rounded-xl bg-brandGreen text-white font-bold text-sm"
                >
                  {t.acceptBtn}
                </button>
                <a
                  href={buildWhatsAppLink(
                    latestPending.customerPhone,
                    language === 'hi'
                      ? `नमस्ते ${latestPending.customerName} जी, आपका ऑर्डर #${latestPending.shortId} मिल गया है।`
                      : `Hello ${latestPending.customerName}, we received your order #${latestPending.shortId}.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="tap-target px-4 py-2 rounded-xl border border-borderWarm font-bold text-sm flex items-center"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          )}
        </section>
      </main>

      {showSettings && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="card-base w-full max-w-sm p-5 space-y-3">
            <h3 className="font-heading text-xl font-bold">{t.settingsTitle}</h3>
            <div>
              <label className="text-sm font-bold">{t.shopNameLabel}</label>
              <input
                value={editShopName}
                onChange={(e) => setEditShopName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-bold">{t.whatsappLabel}</label>
              <input
                inputMode="numeric"
                maxLength={10}
                value={editWhatsapp}
                onChange={(e) => setEditWhatsapp(e.target.value.replace(/\D/g, ''))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm mt-1"
              />
            </div>
            <div>
              <label className="text-sm font-bold">{t.upiLabel}</label>
              <input
                value={editUpi}
                onChange={(e) => setEditUpi(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm mt-1"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowSettings(false)}
                className="flex-1 tap-target rounded-xl border border-borderWarm font-bold"
              >
                {t.cancel}
              </button>
              <button
                onClick={saveSettings}
                className="flex-1 tap-target rounded-xl bg-brandGreen text-white font-bold"
              >
                {t.save}
              </button>
            </div>
            <button
              onClick={async () => {
                await onLogout();
                navigate('/');
              }}
              className="w-full tap-target rounded-xl bg-danger-bg border border-danger text-danger font-bold text-sm flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      )}

      <BottomNav language={language} />
    </div>
  );
};