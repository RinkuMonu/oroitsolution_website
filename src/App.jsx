import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';

import Navbar from './components/Navbar';
import Hero from './components/Hero';
import OurStory from './components/OurStory';
import Services from './components/Services';
import Empowering from './components/Empowering';
import Software from './components/Software';
import MobileApp from './components/MobileApp';
import WebApplication from './components/WebApplication';
import AiMl from './components/AiMl';
import CrmHrm from './components/CrmHrm';
import Blog from './components/Blog';
import Product from './components/Product';
import Partners from './components/Partners';
import Contact from './components/Contact';
import Connect from './components/Connect';
import CancellationRefundPolicy from './components/CancellationRefundPolicy';
import TermsConditions from './components/TermsConditions';
import Documentation from './components/Documentation';
import PrivacyPolicy from './components/PrivacyPolicy';
import AboutUs from './components/AboutUs';
import Footer from './components/Footer';
import AuthModals from './components/AuthModals';
import PaymentCallback from './components/PaymentCallback';
import { getCurrentUser, logoutUserJson } from './utils/authStorage';
import {
  createPayuPaymentLink,
  fetchPayuPaymentStatus,
  getPurchasedPlans,
  savePurchasedPlan,
} from './utils/paymentApi';

// Home Page
function Home({ onStartPayment, launchingPlanTitle }) {
  return (
    <>
      <Hero
        onGetStarted={() =>
          onStartPayment({
            title: 'E-Commerce (Monthly Plan)',
            amount: 2600,
          })
        }
        isLaunching={Boolean(launchingPlanTitle)}
      />
      <OurStory />
      <Services />
      <Empowering />
      <Blog />
      <Partners />
      <Contact />
    </>
  );
}

// 404 Not Found Page
function NotFound() {
  return (
    <section className="flex-1 bg-[#0B1120] text-slate-50 flex items-center justify-center px-4 py-16 sm:py-24">
      <div className="max-w-lg w-full bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-800 shadow-[0_20px_50px_rgba(2,6,23,0.7)] p-8 sm:p-10 text-center">
        <span className="inline-block px-3.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-bold tracking-wider uppercase mb-3">
          404 Error
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-50 tracking-tight">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto px-6 py-2.5 rounded-lg bg-gradient-to-r from-sky-400 to-blue-600 text-slate-950 text-sm font-bold hover:brightness-110 transition-all shadow-[0_0_20px_rgba(14,165,233,0.28)]"
          >
            Back to Home
          </Link>
          <Link
            to="/contact"
            className="w-full sm:w-auto px-6 py-2.5 rounded-lg border border-slate-700 bg-slate-800/70 hover:border-sky-400/50 text-slate-100 text-sm font-semibold transition-colors"
          >
            Contact Us
          </Link>
        </div>
      </div>
    </section>
  );
}

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const [purchasedPlans, setPurchasedPlans] = useState(() =>
    getPurchasedPlans(getCurrentUser()?.email)
  );
  const [launchingPlanTitle, setLaunchingPlanTitle] = useState(null);
  const [paymentError, setPaymentError] = useState('');
  const [pendingPayment, setPendingPayment] = useState(() => {
    try {
      const raw = localStorage.getItem('apphany_pending_payment');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'login' // 'login' | 'register'
  });

  const hashModalMode =
    location.hash === '#register'
      ? 'register'
      : location.hash === '#login'
        ? 'login'
        : null;

  const isModalOpen = hashModalMode !== null || modalState.isOpen;
  const activeModalMode = hashModalMode ?? modalState.mode;

  const handleOpenLogin = () => {
    setModalState({
      isOpen: true,
      mode: 'login'
    });
  };

  const handleOpenRegister = () => {
    setModalState({
      isOpen: true,
      mode: 'register'
    });
  };

  const handleCloseModal = () => {
    setModalState((prev) => ({
      ...prev,
      isOpen: false
    }));

    if (hashModalMode !== null) {
      navigate(`${location.pathname}${location.search}`, { replace: true });
    }
  };

  // Sync route scroll position and section hashes (#services, #contact)
  useEffect(() => {
    if (hashModalMode !== null) {
      return;
    }

    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = setTimeout(() => {
        const target = document.getElementById(targetId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
      return () => clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname, location.hash, hashModalMode]);

  const handleSwitchMode = (newMode) => {
    if (hashModalMode !== null) {
      navigate(`${location.pathname}${location.search}#${newMode}`, { replace: true });
      return;
    }
    setModalState((prev) => ({
      ...prev,
      mode: newMode
    }));
  };

  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    setPurchasedPlans(getPurchasedPlans(user?.email));
  };

  const handleLogout = () => {
    logoutUserJson();
    setCurrentUser(null);
    setPurchasedPlans(getPurchasedPlans(null));
  };

  const clearPendingPayment = () => {
    setPendingPayment(null);
    try {
      localStorage.removeItem('apphany_pending_payment');
    } catch {
      // Ignore storage errors
    }
  };

  const checkAndNavigatePayment = async (invoiceNumber, forceNavigate = false) => {
    if (!invoiceNumber) return;
    setCheckingStatus(true);
    try {
      const statusRes = await fetchPayuPaymentStatus(invoiceNumber);
      const st = statusRes?.status || 'pending';
      if (st === 'success') {
        const updated = savePurchasedPlan(
          {
            planTitle: pendingPayment?.planTitle || statusRes?.data?.planTitle || statusRes?.data?.description || '',
            amount: pendingPayment?.amount || statusRes?.data?.totalAmount || '',
            invoiceNumber,
            payuId: statusRes?.data?.mihpayid || '',
          },
          currentUser?.email
        );
        setPurchasedPlans(updated);
      }
      if (st === 'success' || st === 'failure' || forceNavigate) {
        clearPendingPayment();
        navigate(
          `/payment-callback?invoiceNumber=${encodeURIComponent(invoiceNumber)}&status=${encodeURIComponent(st)}`
        );
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  useEffect(() => {
    if (!pendingPayment?.invoiceNumber) return;

    const invoice = pendingPayment.invoiceNumber;
    const interval = setInterval(() => {
      checkAndNavigatePayment(invoice, false);
    }, 2500);

    const onFocus = () => {
      checkAndNavigatePayment(invoice, false);
    };
    window.addEventListener('focus', onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [pendingPayment?.invoiceNumber]);

  const handleOpenPayment = async (plan) => {
    const selectedPlan = plan || {
      title: 'E-Commerce (Monthly Plan)',
      amount: 2600,
    };

    setPaymentError('');
    setLaunchingPlanTitle(selectedPlan.title);

    try {
      const cleanPhone = String(currentUser?.phone || '').replace(/\D/g, '').slice(-10);
      const res = await createPayuPaymentLink({
        amount: selectedPlan.amount,
        planTitle: selectedPlan.title,
        description: `Payment for ${selectedPlan.title}`,
        customer: {
          name: currentUser?.fullName || 'Apphany Customer',
          email: currentUser?.email || 'customer@apphany.in',
          phone: cleanPhone.length === 10 ? cleanPhone : '9876543210',
        },
      });

      const pendingInfo = {
        invoiceNumber: res.invoiceNumber,
        planTitle: selectedPlan.title,
        amount: selectedPlan.amount,
        paymentUrl: res.paymentUrl,
      };
      setPendingPayment(pendingInfo);
      try {
        localStorage.setItem('apphany_pending_payment', JSON.stringify(pendingInfo));
      } catch {
        // Ignore storage errors
      }

      setLaunchingPlanTitle(null);
      const payuWindow = window.open(res.paymentUrl, '_blank');
      if (!payuWindow) {
        window.location.assign(res.paymentUrl);
      }
    } catch (err) {
      setPaymentError(err?.message || 'Unable to launch PayU payment gateway.');
      setLaunchingPlanTitle(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-50 flex flex-col font-sans selection:bg-sky-400 selection:text-slate-950 overflow-x-clip w-full max-w-full relative">
      {/* Navbar */}
      <Navbar
        currentUser={currentUser}
        onOpenLogin={handleOpenLogin}
        onOpenRegister={handleOpenRegister}
        onLogout={handleLogout}
      />

      {/* Page Routes */}
      <main className="flex-grow w-full min-w-0 flex flex-col">
        <Routes>
          {/* Home Page */}
          <Route
            path="/"
            element={
              <Home
                onStartPayment={handleOpenPayment}
                launchingPlanTitle={launchingPlanTitle}
              />
            }
          />

          {/* Software Page */}
          <Route path="/software" element={<Software />} />

          {/* Mobile App Solutions Page */}
          <Route path="/mobile-app" element={<MobileApp />} />

          {/* Web Application Solutions Page */}
          <Route path="/web-application" element={<WebApplication />} />

          {/* AI/ML Solutions Page */}
          <Route path="/ai-ml" element={<AiMl />} />

          {/* CRM/HRM Solutions Page */}
          <Route path="/crm-hrm" element={<CrmHrm />} />

          {/* Product Page */}
          <Route
            path="/product"
            element={
              <Product
                onStartPayment={handleOpenPayment}
                launchingPlanTitle={launchingPlanTitle}
                purchasedPlans={purchasedPlans}
              />
            }
          />

          {/* PayU Callback Page */}
          <Route
            path="/payment-callback"
            element={
              <PaymentCallback
                currentUser={currentUser}
                onPlanPurchased={setPurchasedPlans}
              />
            }
          />

          {/* Connect Page - Navbar Contact */}
          <Route path="/contact" element={<Connect />} />

          {/* Cancellation & Refund Policy Page */}
          <Route path="/cancellation-refund-policy" element={<CancellationRefundPolicy />} />

          {/* Terms & Conditions Page */}
          <Route path="/terms-and-conditions" element={<TermsConditions />} />

          {/* Documentation Page */}
          <Route path="/documentation" element={<Documentation />} />

          {/* Privacy Policy Page */}
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />

          {/* About Us Page */}
          <Route path="/about" element={<AboutUs />} />

          {/* 404 Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      {/* Footer */}
      <Footer />

      {/* Login/Register Modals */}
      <AuthModals
        isOpen={isModalOpen}
        mode={activeModalMode}
        onClose={handleCloseModal}
        onSwitchMode={handleSwitchMode}
        onAuthSuccess={handleAuthSuccess}
      />

      {pendingPayment && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Waiting for PayU Payment"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        >
          <div className="w-full max-w-md bg-[#0F172A] border border-slate-800 rounded-2xl p-6 sm:p-8 text-center shadow-[0_25px_75px_rgba(2,6,23,0.9)] space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full border-4 border-sky-400/30 border-t-sky-400 animate-spin" />
            <h3 className="text-xl font-extrabold text-slate-50">
              Complete Payment in PayU Tab
            </h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Plan: <span className="text-slate-200 font-semibold">{pendingPayment.planTitle}</span>
              <br />
              Amount: <span className="text-sky-400 font-bold">₹{Number(pendingPayment.amount).toLocaleString('en-IN')}</span>
              {' • '}
              Invoice: <span className="font-mono text-slate-300">{pendingPayment.invoiceNumber}</span>
            </p>
            <p className="text-xs text-slate-400">
              Jaise hi payment complete ya fail hogi, ye page automatically callback result par redirect ho jayega.
            </p>

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                disabled={checkingStatus}
                onClick={() => checkAndNavigatePayment(pendingPayment.invoiceNumber, true)}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-slate-950 font-bold text-sm hover:brightness-110 transition cursor-pointer disabled:opacity-70"
              >
                {checkingStatus ? 'Checking PayU Status...' : 'Check Payment Status Now'}
              </button>
              <a
                href={pendingPayment.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-800/80 text-slate-100 font-semibold text-xs flex items-center justify-center hover:border-sky-400/50 transition"
              >
                Open PayU Gateway Again
              </a>
              <button
                type="button"
                onClick={clearPendingPayment}
                className="text-xs text-slate-400 hover:text-rose-300 py-1 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentError && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl bg-rose-950/95 border border-rose-500/40 text-rose-100 px-4 py-3 text-xs shadow-2xl flex items-center justify-between gap-3">
          <span>{paymentError}</span>
          <button
            type="button"
            onClick={() => setPaymentError('')}
            className="text-rose-300 hover:text-white font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

// Main App
export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
