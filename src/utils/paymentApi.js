const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export async function createPayuPaymentLink({ amount, description, planTitle, customer }) {
  const response = await fetch(`${API_BASE}/api/payu/create-payment-link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount,
      description,
      planTitle,
      origin: typeof window !== 'undefined' ? window.location.origin : '',
      customer,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok || !data.paymentUrl) {
    throw new Error(data.error || 'Unable to generate PayU payment link.');
  }

  return data;
}

export async function fetchPayuCallbackData({ ref, txnid, invoiceNumber }) {
  const params = new URLSearchParams();
  if (ref) params.set('ref', ref);
  if (txnid) params.set('txnid', txnid);
  if (invoiceNumber) params.set('invoiceNumber', invoiceNumber);

  const response = await fetch(`${API_BASE}/api/payu/callback-data?${params.toString()}`);
  const data = await response.json().catch(() => ({}));
  return data;
}

export async function fetchPayuPaymentStatus(invoiceNumber) {
  const params = new URLSearchParams({ invoiceNumber });
  const response = await fetch(`${API_BASE}/api/payu/status?${params.toString()}`);
  const data = await response.json().catch(() => ({}));
  return data;
}

const PURCHASED_PLANS_KEY = 'apphany_purchased_plans_json';

function normalizeUserKey(userEmail) {
  return String(userEmail || 'guest').trim().toLowerCase();
}

export function getPurchasedPlans(userEmail) {
  try {
    const raw = localStorage.getItem(PURCHASED_PLANS_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw);
    if (!all || typeof all !== 'object') return [];
    const key = normalizeUserKey(userEmail);
    const list = all[key];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function savePurchasedPlan(record, userEmail) {
  try {
    const raw = localStorage.getItem(PURCHASED_PLANS_KEY);
    const all = raw ? JSON.parse(raw) : {};
    const store = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    const key = normalizeUserKey(userEmail);
    const existing = Array.isArray(store[key]) ? store[key] : [];

    const baseTitle = String(record.baseTitle || record.planTitle || '').replace(/\s*\((Monthly|Yearly) Plan\)$/i, '').trim();
    const entry = {
      baseTitle,
      planTitle: record.planTitle || baseTitle,
      amount: record.amount || '',
      invoiceNumber: record.invoiceNumber || '',
      payuId: record.payuId || '',
      purchasedAt: new Date().toISOString(),
    };

    const filtered = existing.filter(
      (item) => String(item.baseTitle || '').toLowerCase() !== baseTitle.toLowerCase()
    );
    store[key] = [entry, ...filtered];
    localStorage.setItem(PURCHASED_PLANS_KEY, JSON.stringify(store));
    return store[key];
  } catch {
    return [];
  }
}
