import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  ShieldCheck,
  ExternalLink,
  Loader2,
  User,
  Mail,
  Phone,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { acquireScrollLock } from '../utils/scrollLock';
import { createPayuPaymentLink } from '../utils/paymentApi';

const DEFAULT_PLANS = [
  { title: 'E-Commerce (Monthly)', amount: 2600 },
  { title: 'HRMS App (Monthly)', amount: 3400 },
  { title: 'Lead Management System (Monthly)', amount: 4600 },
  { title: 'Apphany Technologies Academy For Student', amount: 10500 },
];

export default function PaymentModal({ isOpen, plan, currentUser, onClose }) {
  const [selectedPlanIdx, setSelectedPlanIdx] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [paymentData, setPaymentData] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setPaymentData(null);
    setLoading(false);
    setName(currentUser?.fullName || '');
    setEmail(currentUser?.email || '');
    setPhone(currentUser?.phone || '');
  }, [isOpen, currentUser, plan]);

  useEffect(() => {
    if (!isOpen) return;
    const release = acquireScrollLock();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      release();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activePlan = plan || DEFAULT_PLANS[selectedPlanIdx];
  const amount = Number(activePlan.amount) || 2600;
  const planTitle = activePlan.title || 'Apphany Technologies Plan';

  const handlePayNow = async (e) => {
    e.preventDefault();
    setError('');

    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    try {
      const data = await createPayuPaymentLink({
        amount,
        planTitle,
        description: `Payment for ${planTitle}`,
        customer: {
          name: name.trim(),
          email: email.trim(),
          phone: cleanPhone,
        },
      });

      setPaymentData(data);

      // Open PayU Payment Gateway URL immediately
      const win = window.open(data.paymentUrl, '_blank', 'noopener,noreferrer');
      if (!win) {
        window.location.assign(data.paymentUrl);
      }
    } catch (err) {
      setError(err?.message || 'Failed to initiate PayU payment. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PayU Payment Checkout"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#0F172A] text-slate-50 rounded-2xl sm:rounded-3xl border border-slate-800 shadow-[0_25px_75px_rgba(2,6,23,0.9)] p-6 sm:p-8 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-50 flex items-center justify-center transition cursor-pointer border border-slate-700"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-50">
              PayU Secure Checkout
            </h2>
            <p className="text-xs text-slate-400">
              Instant payment gateway powered by PayU India
            </p>
          </div>
        </div>

        {paymentData?.paymentUrl ? (
          <div className="space-y-4 py-3 text-center">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-50">Payment Gateway URL Ready</h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Invoice <span className="font-mono text-sky-400">{paymentData.invoiceNumber}</span> for{' '}
              <span className="font-bold text-slate-200">₹{amount.toLocaleString('en-IN')}</span>
            </p>

            <div className="p-3 rounded-xl bg-[#0B1120] border border-slate-800 text-xs text-sky-300 break-all font-mono">
              {paymentData.paymentUrl}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <a
                href={paymentData.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-slate-950 font-bold text-sm hover:brightness-110 transition"
              >
                <span>Open PayU Gateway</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-5 min-h-[44px] rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePayNow} className="space-y-4">
            {/* Plan Selector or Summary */}
            <div className="rounded-xl bg-[#0B1120] border border-slate-800 p-4">
              {plan ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Selected Plan
                    </p>
                    <p className="text-sm sm:text-base font-bold text-slate-100 mt-0.5">
                      {planTitle}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xl sm:text-2xl font-extrabold text-slate-50">
                      ₹{amount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-sky-400 mb-1.5">
                    Select Plan
                  </label>
                  <select
                    value={selectedPlanIdx}
                    onChange={(e) => setSelectedPlanIdx(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                  >
                    {DEFAULT_PLANS.map((p, idx) => (
                      <option key={p.title} value={idx}>
                        {p.title} — ₹{p.amount.toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Full Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-700 bg-[#0B1120] pl-9 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-700 bg-[#0B1120] pl-9 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mobile Number *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="w-full rounded-xl border border-slate-700 bg-[#0B1120] pl-9 pr-4 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 hover:brightness-110 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-[0_0_24px_rgba(14,165,233,0.3)] disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating PayU Payment URL...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Proceed to PayU Gateway (₹{amount.toLocaleString('en-IN')})</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
