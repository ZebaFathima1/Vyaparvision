export function isValidUpiId(raw?: string): boolean {
  if (!raw) return false;
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(raw.trim());
}

export function buildUpiPaymentUrl(opts: {
  upiId: string;
  payeeName: string;
  amountPaise?: number;
  note?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', opts.upiId.trim());
  params.set('pn', opts.payeeName.trim().slice(0, 50) || 'Shop');
  if (typeof opts.amountPaise === 'number' && opts.amountPaise > 0) {
    params.set('am', (opts.amountPaise / 100).toFixed(2));
  }
  params.set('cu', 'INR');
  if (opts.note?.trim()) {
    params.set('tn', opts.note.trim().slice(0, 60));
  }
  return `upi://pay?${params.toString()}`;
}
