export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatPhone91(phone: string): string {
  const digits = phone.replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return phone;
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function buildUpiLink(params: {
  upiId: string;
  shopName: string;
  amount: number;
  note: string;
}): string {
  const q = new URLSearchParams({
    pa: params.upiId,
    pn: params.shopName,
    am: String(Math.round(params.amount)),
    cu: 'INR',
    tn: params.note,
  });
  return `upi://pay?${q.toString()}`;
}

export function buildWhatsAppLink(phone10Or91: string, message: string): string {
  const digits = phone10Or91.replace(/\D/g, '');
  const fullPhone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
}

export function daysSince(timestamp: number): number {
  return Math.max(0, Math.floor((Date.now() - timestamp) / (1000 * 60 * 60 * 24)));
}