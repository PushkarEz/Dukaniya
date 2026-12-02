import React, { useEffect, useRef, useState } from 'react';
import { Camera, Mic, Square, Send, Loader2, ChevronRight, X } from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Header } from '../components/Header';
import { BottomNav } from '../components/BottomNav';
import { DemoBanner } from '../components/DemoBanner';
import { Language, ParsedLedgerEntry, Shop, UdhaarCustomer, UdhaarTransaction } from '../types';
import { STRINGS } from '../i18n/strings';
import { auth, db } from '../firebase';
import { buildUpiLink, buildWhatsAppLink, daysSince, formatINR } from '../utils/format';
import { blobToBase64, isMediaRecorderSupported, pickAudioMimeType } from '../utils/audioRecorder';

export const Udhaar: React.FC<{
  shop: Shop;
  language: Language;
  onToggleLanguage: () => void;
}> = ({ shop, language, onToggleLanguage }) => {
  const t = STRINGS[language];
  const [customers, setCustomers] = useState<UdhaarCustomer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<UdhaarCustomer | null>(null);
  const [txs, setTxs] = useState<UdhaarTransaction[]>([]);

  const [pendingEntries, setPendingEntries] = useState<ParsedLedgerEntry[] | null>(null);
  const [ledgerTranscript, setLedgerTranscript] = useState('');
  const [parsing, setParsing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [quickTxType, setQuickTxType] = useState<'payment' | 'credit' | null>(null);
  const [quickAmount, setQuickAmount] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    return onSnapshot(collection(db, 'shops', shop.id, 'customers'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as UdhaarCustomer[];
      list.sort((a, b) => a.oldestUnpaidAt - b.oldestUnpaidAt);
      setCustomers(list);
    });
  }, [shop.id]);

  useEffect(() => {
    if (!selectedCustomer) return;
    return onSnapshot(
      collection(db, 'shops', shop.id, 'customers', selectedCustomer.id, 'transactions'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        })) as UdhaarTransaction[];
        list.sort((a, b) => b.createdAt - a.createdAt);
        setTxs(list);
      }
    );
  }, [shop.id, selectedCustomer]);

  const totalDue = customers.reduce((s, c) => s + (c.totalDue || 0), 0);
  const overdueCustomers = customers.filter((c) => c.totalDue > 0 && daysSince(c.oldestUnpaidAt) > 15);

  const reminderMessage = (c: UdhaarCustomer) => {
    const upi = buildUpiLink({
      upiId: shop.upiId,
      shopName: shop.name,
      amount: c.totalDue,
      note: `Udhaar-${c.name}`,
    });
    return `नमस्ते ${c.name} जी, ${shop.name} पर आपका ${formatINR(
      c.totalDue
    )} बाकी है। सुविधा हो तो इस UPI लिंक से दे दीजिए: ${upi} धन्यवाद!`;
  };

  const remindOne = (c: UdhaarCustomer) => {
    const phone = c.phone || '';
    const msg = reminderMessage(c);
    if (phone) {
      window.open(buildWhatsAppLink(phone, msg), '_blank');
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    }
  };

  const remindAllOverdue = () => {
    overdueCustomers.forEach((c, idx) => {
      setTimeout(() => remindOne(c), idx * 450);
    });
  };

  const parseLedgerPayload = async (payload: {
    imageBase64?: string;
    audioBase64?: string;
    mimeType?: string;
    text?: string;
  }) => {
    setParsing(true);
    try {
      const res = await fetch('/api/parse-ledger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': auth.currentUser?.uid || shop.ownerUid,
        },
        body: JSON.stringify({ ...payload, language }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.retryPrompt);
      setLedgerTranscript(data.transcript || '');
      setPendingEntries(
        (data.entries || []).map((e: any, i: number) => ({
          ...e,
          id: `led-${Date.now()}-${i}`,
        }))
      );
    } catch (err: any) {
      alert(err.message || t.retryPrompt);
    } finally {
      setParsing(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await blobToBase64(file);
    await parseLedgerPayload({ imageBase64: base64, mimeType: file.type || 'image/jpeg' });
    e.target.value = '';
  };

  const toggleVoiceUdhaar = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!isMediaRecorderSupported()) {
      const typed = window.prompt(
        language === 'hi' ? 'उधार लिखें (जैसे: राजेश को 200 का उधार दिया)' : 'Type udhaar entry'
      );
      if (typed) await parseLedgerPayload({ text: typed });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => ev.data.size > 0 && chunksRef.current.push(ev.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const audioBase64 = await blobToBase64(blob);
        await parseLedgerPayload({ audioBase64, mimeType });
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      const typed = window.prompt('उधार लिखें (जैसे: राजेश को 200 का उधार दिया)');
      if (typed) await parseLedgerPayload({ text: typed });
    }
  };

  const saveConfirmedEntries = async () => {
    if (!pendingEntries) return;
    const now = Date.now();

    for (const entry of pendingEntries) {
      const snap = await getDocs(
        query(collection(db, 'shops', shop.id, 'customers'), where('name', '==', entry.customerName))
      );

      let custId: string;
      const delta = entry.type === 'credit' ? entry.amount : -entry.amount;

      if (!snap.empty) {
        const docSnap = snap.docs[0];
        custId = docSnap.id;
        const nextDue = Math.max(0, (docSnap.data().totalDue || 0) + delta);
        await updateDoc(doc(db, 'shops', shop.id, 'customers', custId), {
          totalDue: nextDue,
          updatedAt: now,
        });
      } else {
        const created = await addDoc(collection(db, 'shops', shop.id, 'customers'), {
          name: entry.customerName,
          totalDue: Math.max(0, delta),
          oldestUnpaidAt: now,
          updatedAt: now,
        });
        custId = created.id;
      }

      await addDoc(collection(db, 'shops', shop.id, 'customers', custId, 'transactions'), {
        type: entry.type,
        amount: entry.amount,
        date: entry.date || new Date(now).toISOString().slice(0, 10),
        createdAt: now,
      });
    }

    setPendingEntries(null);
  };

  const handleQuickTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !quickTxType) return;
    const amt = Number(quickAmount);
    if (!amt || amt <= 0) return;

    const now = Date.now();
    const nextDue =
      quickTxType === 'credit'
        ? selectedCustomer.totalDue + amt
        : Math.max(0, selectedCustomer.totalDue - amt);

    await updateDoc(doc(db, 'shops', shop.id, 'customers', selectedCustomer.id), {
      totalDue: nextDue,
      updatedAt: now,
    });
    await addDoc(
      collection(db, 'shops', shop.id, 'customers', selectedCustomer.id, 'transactions'),
      {
        type: quickTxType,
        amount: amt,
        date: new Date(now).toISOString().slice(0, 10),
        createdAt: now,
      }
    );

    setSelectedCustomer({ ...selectedCustomer, totalDue: nextDue });
    setQuickTxType(null);
    setQuickAmount('');
  };

  return (
    <div className="min-h-screen max-w-[480px] mx-auto bg-cream pb-24">
      <Header
        title={t.udhaarTitle}
        language={language}
        onToggleLanguage={onToggleLanguage}
      />
      <DemoBanner language={language} isDemo={shop.isDemo} />

      <main className="p-4 space-y-4">
        <div className="card-base p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-muted">{t.totalUdhaarDue}</p>
              <p className="font-heading text-3xl font-bold text-danger">{formatINR(totalDue)}</p>
            </div>
            <div className="text-right text-xs font-semibold text-muted">
              <p>
                {customers.length} {t.customersLabel}
              </p>
              <p className="text-danger font-bold">
                {overdueCustomers.length} {t.overdueLabel}
              </p>
            </div>
          </div>

          {overdueCustomers.length > 0 && (
            <button
              onClick={remindAllOverdue}
              className="w-full tap-target py-2.5 rounded-xl bg-danger text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>{t.remindAll}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoSelect}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={parsing}
            className="tap-target py-3 px-3 rounded-2xl bg-white border border-borderWarm font-bold text-sm flex items-center justify-center gap-2"
          >
            <Camera className="w-5 h-5 text-brandGreen" />
            <span>{t.photoLedger}</span>
          </button>

          <button
            onClick={toggleVoiceUdhaar}
            disabled={parsing}
            className={`tap-target py-3 px-3 rounded-2xl bg-marigold text-ink font-bold text-sm flex items-center justify-center gap-2 ${
              recording ? 'animate-pulse' : ''
            }`}
          >
            {parsing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : recording ? (
              <Square className="w-5 h-5 fill-ink" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
            <span>{recording ? t.tapToStop : t.voiceUdhaar}</span>
          </button>
        </div>

        {pendingEntries && (
          <div className="card-base p-4 space-y-3 border-marigold bg-marigold-tint/40">
            <h3 className="font-heading font-bold text-lg">{t.confirmTitle}</h3>
            {ledgerTranscript && <p className="text-xs text-muted">{ledgerTranscript}</p>}
            {pendingEntries.map((entry) => (
              <div
                key={entry.id}
                className={`p-3 rounded-xl border bg-white flex items-center justify-between ${
                  entry.confidence < 0.75 ? 'border-amberWarn-border bg-amberWarn-bg' : 'border-borderWarm'
                }`}
              >
                <div>
                  <p className="font-bold">{entry.customerName}</p>
                  <p className="text-xs text-muted">
                    {entry.type === 'credit' ? t.addCredit : t.addPayment}
                    {entry.date ? ` · ${entry.date}` : ''}
                  </p>
                </div>
                <p
                  className={`font-heading font-bold text-lg ${
                    entry.type === 'credit' ? 'text-danger' : 'text-brandGreen'
                  }`}
                >
                  {entry.type === 'credit' ? '+' : '-'}
                  {formatINR(entry.amount)}
                </p>
              </div>
            ))}
            <div className="flex gap-2">
              <button
                onClick={() => setPendingEntries(null)}
                className="flex-1 tap-target rounded-xl border border-borderWarm bg-white font-bold text-sm"
              >
                {t.cancel}
              </button>
              <button
                onClick={saveConfirmedEntries}
                className="flex-1 tap-target rounded-xl bg-brandGreen text-white font-bold text-sm"
              >
                {t.save}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {customers.map((c) => {
            const days = daysSince(c.oldestUnpaidAt);
            const isOverdue = c.totalDue > 0 && days > 15;
            return (
              <div key={c.id} className="card-base p-3.5 flex items-center gap-3">
                <button
                  onClick={() => setSelectedCustomer(c)}
                  className="flex-1 flex items-center gap-3 text-left min-w-0"
                >
                  <div className="w-11 h-11 rounded-full bg-marigold-tint border border-marigold flex items-center justify-center font-heading font-bold text-lg shrink-0">
                    {c.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-heading font-bold text-base truncate">{c.name}</p>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${
                        isOverdue ? 'bg-danger-bg text-danger' : 'bg-cream text-muted'
                      }`}
                    >
                      {days} {t.daysDueSuffix}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-heading font-bold text-lg ${isOverdue ? 'text-danger' : 'text-ink'}`}>
                      {formatINR(c.totalDue)}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                </button>

                <button
                  onClick={() => remindOne(c)}
                  className="tap-target px-3 rounded-xl bg-brandGreen text-white font-bold text-xs shrink-0"
                >
                  {t.sendReminder}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      {selectedCustomer && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="card-base w-full max-w-[480px] p-5 space-y-4 rounded-b-none sm:rounded-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-heading text-xl font-bold">{selectedCustomer.name}</h3>
                <p className="text-sm font-bold text-danger">
                  {t.totalUdhaarDue}: {formatINR(selectedCustomer.totalDue)}
                </p>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="tap-target flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setQuickTxType('payment')}
                className="tap-target rounded-xl bg-brandGreen text-white font-bold text-sm"
              >
                {t.addPayment}
              </button>
              <button
                onClick={() => setQuickTxType('credit')}
                className="tap-target rounded-xl bg-danger-bg border border-danger text-danger font-bold text-sm"
              >
                {t.addCredit}
              </button>
            </div>

            {quickTxType && (
              <form onSubmit={handleQuickTx} className="flex gap-2">
                <input
                  required
                  type="number"
                  min={1}
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  placeholder={t.amountLabel}
                  className="flex-1 min-h-[44px] px-3 rounded-xl border border-borderWarm"
                />
                <button type="submit" className="tap-target px-4 rounded-xl bg-ink text-white font-bold text-sm">
                  {t.save}
                </button>
              </form>
            )}

            <div className="space-y-2 border-t border-borderWarm pt-3">
              {txs.map((tx) => (
                <div key={tx.id} className="flex justify-between text-sm py-1.5 border-b border-borderWarm/60">
                  <div>
                    <p className="font-semibold">
                      {tx.type === 'credit' ? t.addCredit : t.addPayment}
                    </p>
                    <p className="text-xs text-muted">{tx.date}</p>
                  </div>
                  <p className={`font-bold ${tx.type === 'credit' ? 'text-danger' : 'text-brandGreen'}`}>
                    {tx.type === 'credit' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BottomNav language={language} />
    </div>
  );
};