import React, { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Clock, ArrowLeft, RefreshCw } from 'lucide-react';
import { fetchPayuCallbackData, fetchPayuPaymentStatus, savePurchasedPlan } from '../utils/paymentApi';

export default function PaymentCallback({ currentUser, onPlanPurchased }) {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [callbackData, setCallbackData] = useState(null);

  const ref = searchParams.get('ref') || '';
  const queryStatus = searchParams.get('status') || '';
  const queryTxnid = searchParams.get('txnid') || searchParams.get('invoiceNumber') || '';
  const queryMihpayid = searchParams.get('mihpayid') || '';
  const queryAmount = searchParams.get('amount') || '';
  const queryError = searchParams.get('error') || '';

  const loadCallback = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      let finalData = null;

      if (ref) {
        const res = await fetchPayuCallbackData({
          ref,
          txnid: queryTxnid,
          invoiceNumber: queryTxnid,
        });
        if (res?.ok && res?.data) {
          finalData = res.data;
        }
      }

      if (!finalData && queryTxnid) {
        const statusRes = await fetchPayuPaymentStatus(queryTxnid);
        if (statusRes?.data) {
          finalData = statusRes.data;
        }
      }

      if (!finalData) {
        finalData = {
          status: queryStatus || 'pending',
          txnid: queryTxnid,
          invoiceNumber: queryTxnid,
          mihpayid: queryMihpayid,
          amount: queryAmount,
          error: queryError,
        };
      }

      setCallbackData(finalData);

      const st = String(
        finalData?.status || finalData?.paymentStatus || queryStatus || ''
      ).toLowerCase();
      const paid = Number(finalData?.totalAmountCollected || 0) > 0;
      if (st === 'success' || st === 'paid' || st === 'captured' || paid) {
        const rawTitle = String(
          finalData?.planTitle ||
            finalData?.productinfo ||
            finalData?.description ||
            ''
        )
          .replace(/^Payment for\s+/i, '')
          .trim();

        if (rawTitle) {
          const updated = savePurchasedPlan(
            {
              planTitle: rawTitle,
              amount: finalData?.amount || finalData?.totalAmount || queryAmount,
              invoiceNumber: finalData?.txnid || finalData?.invoiceNumber || queryTxnid,
              payuId: finalData?.mihpayid || queryMihpayid,
            },
            currentUser?.email
          );
          onPlanPurchased?.(updated);
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [ref, queryStatus, queryTxnid, queryMihpayid, queryAmount, queryError, currentUser?.email, onPlanPurchased]);

  useEffect(() => {
    loadCallback(false);
  }, [loadCallback]);

  const rawStatus = String(
    callbackData?.status || callbackData?.paymentStatus || queryStatus || 'pending'
  ).toLowerCase();
  const collected = Number(callbackData?.totalAmountCollected || 0);

  const isSuccess =
    rawStatus === 'success' ||
    rawStatus === 'paid' ||
    rawStatus === 'captured' ||
    collected > 0;
  const isFailed =
    !isSuccess &&
    (rawStatus.includes('fail') ||
      rawStatus.includes('error') ||
      rawStatus.includes('cancel') ||
      rawStatus.includes('expir'));

  const resolvedAmount =
    callbackData?.amount || callbackData?.totalAmount || callbackData?.subAmount || queryAmount;
  const resolvedId = callbackData?.txnid || callbackData?.invoiceNumber || queryTxnid || '—';
  const resolvedPayId = callbackData?.mihpayid || queryMihpayid;

  return (
    <section className="flex-1 bg-[#0B1120] text-slate-50 flex items-center justify-center px-4 sm:px-6 py-12 sm:py-16">
      <div className="w-full max-w-md bg-[#0F172A] border border-slate-800 rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-[0_25px_75px_rgba(2,6,23,0.85)] text-center">
        {loading ? (
          <div className="py-10 space-y-3">
            <RefreshCw className="w-9 h-9 text-sky-400 animate-spin mx-auto" />
            <p className="text-sm text-slate-300 font-medium">Checking payment status...</p>
          </div>
        ) : (
          <>
            <div
              className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center border mb-4 ${
                isSuccess
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  : isFailed
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="w-9 h-9" />
              ) : isFailed ? (
                <XCircle className="w-9 h-9" />
              ) : (
                <Clock className="w-9 h-9" />
              )}
            </div>

            <h1 className="text-2xl font-extrabold text-slate-50">
              {isSuccess
                ? 'Payment Successful!'
                : isFailed
                  ? 'Payment Failed'
                  : 'Payment Pending'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5 mb-6">
              {isSuccess
                ? 'Your payment has been completed successfully.'
                : isFailed
                  ? 'Your payment could not be completed. Please try again.'
                  : 'Waiting for payment confirmation from PayU.'}
            </p>

            {/* Minimal Summary */}
            <div className="rounded-xl bg-[#0B1120] border border-slate-800 divide-y divide-slate-800/80 text-left text-sm mb-6">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-slate-400">Status</span>
                <span
                  className={`font-bold ${
                    isSuccess ? 'text-emerald-400' : isFailed ? 'text-rose-400' : 'text-amber-400'
                  }`}
                >
                  {isSuccess ? 'Success' : isFailed ? 'Failed' : 'Pending'}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 gap-3">
                <span className="text-slate-400 shrink-0">Transaction ID</span>
                <span className="font-mono text-xs text-slate-100 truncate">{resolvedId}</span>
              </div>
              {resolvedAmount && (
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-400">Amount</span>
                  <span className="font-bold text-slate-100">₹{resolvedAmount}</span>
                </div>
              )}
              {resolvedPayId && (
                <div className="flex items-center justify-between px-4 py-3 gap-3">
                  <span className="text-slate-400 shrink-0">PayU ID</span>
                  <span className="font-mono text-xs text-slate-100 truncate">{resolvedPayId}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              {!isSuccess && !isFailed && (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => loadCallback(true)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-300 font-bold text-sm hover:bg-sky-500/20 transition cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Checking...' : 'Refresh Status'}</span>
                </button>
              )}

              <Link
                to="/product"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-slate-950 font-bold text-sm hover:brightness-110 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Plans</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
