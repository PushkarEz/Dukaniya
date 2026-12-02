import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { addDoc, collection, doc, getDoc } from 'firebase/firestore';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { DemoBanner } from '../components/DemoBanner';
import { Language, OrderItem, Shop } from '../types';
import { STRINGS } from '../i18n/strings';
import { db } from '../firebase';
import { DEMO_PUBLIC_SHOP } from '../seedDemo';
import { buildUpiLink, buildWhatsAppLink, formatINR } from '../utils/format';

export const Checkout: React.FC<{
  language: Language;
  onToggleLanguage: () => void;
}> = ({ language, onToggleLanguage }) => {
  const { shopId = 'demo-sharma-kirana' } = useParams();
  const navigate = useNavigate();
  const t = STRINGS[language];

  const [shop, setShop] = useState<Shop | null>(null);
  const [items] = useState<OrderItem[]>(() => {
    try {
      return Object.values(JSON.parse(localStorage.getItem(`cart_${shopId}`) || '{}'));
    } catch {
      return [];
    }
  });

  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<'upi_now' | 'cod'>('upi_now');
  const [upiRef, setUpiRef] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [shortId] = useState(() => String(Math.floor(1000 + Math.random() * 9000)));
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const total = items.reduce((s, i) => s + i.price * i.qty, 0);

  useEffect(() => {
    (async () => {
      const snap = await getDoc(doc(db, 'shops', shopId)).catch(() => null);
      if (snap && snap.exists()) {
        setShop({ id: snap.id, ...(snap.data() as any) });
      } else if (shopId === 'demo-sharma-kirana') {
        setShop(DEMO_PUBLIC_SHOP);
      }
    })();
  }, [shopId]);

  const upiLink = shop
    ? buildUpiLink({
        upiId: shop.upiId,
        shopName: shop.name,
        amount: total,
        note: `Order-${shortId}`,
      })
    : '';

  useEffect(() => {
    if (!upiLink || total <= 0) return;
    QRCode.toDataURL(upiLink, { width: 200, margin: 1 }).then(setQrDataUrl).catch(() => {});
  }, [upiLink, total]);

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || items.length === 0) return;
    setSubmitting(true);

    try {
      await addDoc(collection(db, 'shops', shop.id, 'orders'), {
        shortId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.replace(/\D/g, ''),
        deliveryType,
        address: deliveryType === 'delivery' ? address.trim() : '',
        items,
        total,
        status: 'pending',
        paid: false,
        paymentMethod,
        upiRef: paymentMethod === 'upi_now' ? upiRef.trim() : '',
        createdAt: Date.now(),
      }).catch(() => {});

      const itemLines = items
        .map((i) => `- ${i.name} (${i.unit}) × ${i.qty} = ${formatINR(i.price * i.qty)}`)
        .join('\n');
      const deliveryLine =
        deliveryType === 'delivery' ? `डिलीवरी पता: ${address}` : 'दुकान से पिकअप';
      const payLine =
        paymentMethod === 'upi_now'
          ? `भुगतान: UPI से किया${upiRef.trim() ? ` (Ref: ${upiRef.trim()})` : ''}`
          : 'भुगतान: डिलीवरी पर कैश / UPI';

      const waMsg = `नमस्ते ${shop.ownerName} जी, नया ऑर्डर #${shortId}:\n${itemLines}\nकुल राशि: ${formatINR(
        total
      )}\nग्राहक: ${customerName} (${customerPhone})\n${deliveryLine}\n${payLine}`;

      localStorage.removeItem(`cart_${shop.id}`);
      setConfirmedOrderId(shortId);
      window.open(buildWhatsAppLink(shop.whatsapp, waMsg), '_blank');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrderId) {
    return (
      <div className="min-h-screen max-w-[480px] mx-auto bg-cream">
        <Header
          green
          title={shop?.name || t.appName}
          language={language}
          onToggleLanguage={onToggleLanguage}
        />
        <div className="p-6 text-center space-y-4">
          <div className="card-base p-6 space-y-3">
            <CheckCircle2 className="w-14 h-14 text-brandGreen mx-auto" />
            <h2 className="font-heading text-2xl font-bold">{t.orderConfirmed}</h2>
            <p className="text-sm font-bold text-muted">
              {t.orderIdLabel}: #{confirmedOrderId}
            </p>
            <p className="text-base">{t.ownerReplySoon}</p>
            <button
              onClick={() => navigate(`/store/${shopId}`)}
              className="w-full tap-target py-3 rounded-xl bg-brandGreen text-white font-bold"
            >
              {t.backToStore}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-10">
      <Header
        green
        title={t.checkoutTitle}
        language={language}
        onToggleLanguage={onToggleLanguage}
        onBack={() => navigate(`/store/${shopId}`)}
      />
      <DemoBanner language={language} isDemo={shop?.isDemo} />

      <form onSubmit={handleOrder} className="p-4 space-y-4">
        <div className="card-base p-4 space-y-2">
          {items.map((item) => (
            <div key={item.productId} className="flex justify-between text-sm">
              <span>
                {item.name} × {item.qty}
              </span>
              <span className="font-bold">{formatINR(item.price * item.qty)}</span>
            </div>
          ))}
          <div className="flex justify-between text-sm text-brandGreen pt-2 border-t border-borderWarm">
            <span>{t.deliveryFee}</span>
            <span className="font-bold">{t.free}</span>
          </div>
          <div className="flex justify-between font-heading text-xl font-bold pt-1">
            <span>{t.totalLabel}</span>
            <span>{formatINR(total)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDeliveryType('delivery')}
            className={`tap-target rounded-xl font-bold text-sm border ${
              deliveryType === 'delivery'
                ? 'bg-brandGreen text-white border-brandGreen'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.homeDelivery}
          </button>
          <button
            type="button"
            onClick={() => setDeliveryType('pickup')}
            className={`tap-target rounded-xl font-bold text-sm border ${
              deliveryType === 'pickup'
                ? 'bg-brandGreen text-white border-brandGreen'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.storePickup}
          </button>
        </div>

        <div className="card-base p-4 space-y-3">
          <input
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder={t.yourName}
            className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm"
          />
          <input
            required
            inputMode="numeric"
            maxLength={10}
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
            placeholder={t.phoneNumber}
            className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm"
          />
          {deliveryType === 'delivery' && (
            <textarea
              required
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={t.deliveryAddress}
              className="w-full p-3 rounded-xl border border-borderWarm"
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPaymentMethod('upi_now')}
            className={`tap-target px-2 rounded-xl font-bold text-xs border ${
              paymentMethod === 'upi_now'
                ? 'bg-marigold text-ink border-marigold'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.payNowUpi}
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod('cod')}
            className={`tap-target px-2 rounded-xl font-bold text-xs border ${
              paymentMethod === 'cod'
                ? 'bg-marigold text-ink border-marigold'
                : 'bg-white border-borderWarm text-ink'
            }`}
          >
            {t.payOnDelivery}
          </button>
        </div>

        {shop && total > 0 && paymentMethod === 'upi_now' && (
          <div className="card-base p-4 text-center space-y-3">
            <p className="font-heading font-bold text-lg">{t.payViaUpi}</p>
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="UPI QR"
                className="w-44 h-44 mx-auto border border-borderWarm rounded-xl p-2 bg-white"
              />
            )}
            <a
              href={upiLink}
              className="tap-target w-full py-2.5 rounded-xl bg-marigold text-ink font-bold text-sm inline-flex items-center justify-center gap-1.5"
            >
              <span>{t.openUpiApp}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <input
              value={upiRef}
              onChange={(e) => setUpiRef(e.target.value)}
              placeholder={t.upiRefPlaceholder}
              className="w-full min-h-[44px] px-3 rounded-xl border border-borderWarm text-sm"
            />
            <p className="text-xs text-muted">{t.cashOnDeliveryNote}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || items.length === 0}
          className="w-full tap-target py-3.5 rounded-2xl bg-brandGreen hover:bg-brandGreen-dark text-white font-heading font-bold text-lg"
        >
          {t.sendOrderWhatsapp}
        </button>
      </form>
    </div>
  );
};