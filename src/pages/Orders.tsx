import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { Header } from '../components/Header';
import { BottomNav } from '../components/BottomNav';
import { DemoBanner } from '../components/DemoBanner';
import { Language, Order, OrderStatus, Shop } from '../types';
import { STRINGS } from '../i18n/strings';
import { db } from '../firebase';
import { buildWhatsAppLink, formatINR, formatPhone91 } from '../utils/format';

export const Orders: React.FC<{
  shop: Shop;
  language: Language;
  onToggleLanguage: () => void;
}> = ({ shop, language, onToggleLanguage }) => {
  const t = STRINGS[language];
  const [orders, setOrders] = useState<Order[]>([]);
  const [tab, setTab] = useState<'new' | 'active' | 'done'>('new');

  useEffect(() => {
    return onSnapshot(collection(db, 'shops', shop.id, 'orders'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Order[];
      list.sort((a, b) => b.createdAt - a.createdAt);
      setOrders(list);
    });
  }, [shop.id]);

  const filtered = orders.filter((o) => {
    if (tab === 'new') return o.status === 'pending';
    if (tab === 'active') return ['accepted', 'packed', 'dispatched'].includes(o.status);
    return o.status === 'completed';
  });

  const nextStatus = (current: OrderStatus): { next: OrderStatus; label: string } | null => {
    if (current === 'pending') return { next: 'accepted', label: t.stepAccept };
    if (current === 'accepted') return { next: 'packed', label: t.stepPacked };
    if (current === 'packed') return { next: 'dispatched', label: t.stepDispatched };
    if (current === 'dispatched') return { next: 'completed', label: t.stepCompleted };
    return null;
  };

  const advanceStatus = async (o: Order) => {
    const info = nextStatus(o.status);
    if (!info) return;
    await updateDoc(doc(db, 'shops', shop.id, 'orders', o.id), { status: info.next });
  };

  const togglePaid = async (o: Order) => {
    await updateDoc(doc(db, 'shops', shop.id, 'orders', o.id), { paid: !o.paid });
  };

  const moveOrderToUdhaar = async (o: Order) => {
    const custSnap = await getDocs(
      query(collection(db, 'shops', shop.id, 'customers'), where('name', '==', o.customerName))
    );
    const now = Date.now();
    let custId: string;

    if (!custSnap.empty) {
      const existing = custSnap.docs[0];
      custId = existing.id;
      const prevDue = existing.data().totalDue || 0;
      await updateDoc(doc(db, 'shops', shop.id, 'customers', custId), {
        totalDue: prevDue + o.total,
        phone: o.customerPhone,
        updatedAt: now,
      });
    } else {
      const added = await addDoc(collection(db, 'shops', shop.id, 'customers'), {
        name: o.customerName,
        phone: o.customerPhone,
        totalDue: o.total,
        oldestUnpaidAt: now,
        updatedAt: now,
      });
      custId = added.id;
    }

    await addDoc(collection(db, 'shops', shop.id, 'customers', custId, 'transactions'), {
      type: 'credit',
      amount: o.total,
      note: `Order #${o.shortId}`,
      date: new Date(now).toISOString().slice(0, 10),
      createdAt: now,
    });

    await updateDoc(doc(db, 'shops', shop.id, 'orders', o.id), { addedToUdhaar: true });
  };

  const notifyMessage = (o: Order) => {
    if (language === 'en') {
      return `Hello ${o.customerName}, your order #${o.shortId} (${formatINR(o.total)}) status is now: ${o.status}. - ${shop.name}`;
    }
    return `नमस्ते ${o.customerName} जी, आपका ऑर्डर #${o.shortId} (${formatINR(o.total)}) अभी "${o.status}" स्थिति में है। - ${shop.name}`;
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-24">
      <Header
        title={t.ordersTitle}
        language={language}
        onToggleLanguage={onToggleLanguage}
      />
      <DemoBanner language={language} isDemo={shop.isDemo} />

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: 'new', label: t.tabNew },
            { key: 'active', label: t.tabActive },
            { key: 'done', label: t.tabDone },
          ].map((tb) => (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key as any)}
              className={`tap-target rounded-xl font-bold text-sm border ${
                tab === tb.key
                  ? 'bg-brandGreen text-white border-brandGreen'
                  : 'bg-white border-borderWarm text-ink'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filtered.map((o) => {
            const step = nextStatus(o.status);
            return (
              <div key={o.id} className="card-base p-4 space-y-2.5">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-heading font-bold text-lg">
                      #{o.shortId} · {o.customerName}
                    </p>
                    <p className="text-xs text-muted">{formatPhone91(o.customerPhone)}</p>
                  </div>
                  <p className="font-heading text-xl font-bold">{formatINR(o.total)}</p>
                </div>

                <p className="text-sm">
                  {o.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                </p>

                {o.paymentMethod === 'upi_now' && (
                  <p className="text-xs font-bold text-brandGreen">
                    UPI {o.upiRef ? `· Ref: ${o.upiRef}` : ''}
                  </p>
                )}

                {o.address && <p className="text-xs text-muted">{o.address}</p>}

                <div className="flex flex-wrap gap-2 pt-1">
                  {step && (
                    <button
                      onClick={() => advanceStatus(o)}
                      className="tap-target px-3.5 rounded-xl bg-brandGreen text-white font-bold text-sm"
                    >
                      {step.label}
                    </button>
                  )}

                  <button
                    onClick={() => togglePaid(o)}
                    className={`tap-target px-3.5 rounded-xl font-bold text-sm border ${
                      o.paid
                        ? 'bg-marigold-tint border-marigold text-ink'
                        : 'bg-white border-borderWarm text-ink'
                    }`}
                  >
                    {o.paid ? t.paidBadge : t.markPaid}
                  </button>

                  <a
                    href={buildWhatsAppLink(o.customerPhone, notifyMessage(o))}
                    target="_blank"
                    rel="noreferrer"
                    className="tap-target px-3.5 rounded-xl border border-borderWarm font-bold text-sm flex items-center"
                  >
                    {t.notifyCustomer}
                  </a>

                  {!o.paid && !o.addedToUdhaar && (
                    <button
                      onClick={() => moveOrderToUdhaar(o)}
                      className="tap-target px-3.5 rounded-xl bg-danger-bg border border-danger text-danger font-bold text-sm"
                    >
                      {t.addToUdhaar}
                    </button>
                  )}
                  {o.addedToUdhaar && (
                    <span className="text-xs font-bold text-muted self-center">
                      {t.addedToUdhaar}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <BottomNav language={language} />
    </div>
  );
};