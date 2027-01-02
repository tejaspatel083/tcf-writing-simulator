import React, { useState } from "react";
import {
  PricingPlanTilt,
  TCF_PRICING_PLANS,
  CurrencyCode,
  CURRENCIES,
  formatConvertedPrice,
} from "@/components/ui/pricing-plan-tilt";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { useEntitlements } from "@/hooks/useEntitlements";

export interface PricingSectionProps {
  onRequireAuth?: () => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({
  onRequireAuth,
}) => {
  const { user, isAdmin } = useAuth();
  const { isPro, daysRemaining, proExpiresAt, planTier, freeEvaluationsRemaining } = useEntitlements();
  const [selectedPass, setSelectedPass] = useState<{
    planId: string;
    currency: CurrencyCode;
  }>({
    planId: "pass-3m",
    currency: "CAD",
  });
  const [checkoutLoading, setCheckoutLoading] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [showActiveWarningModal, setShowActiveWarningModal] = useState<boolean>(false);
  const [stackConsentChecked, setStackConsentChecked] = useState<boolean>(false);

  const handleSelect = (planId: string, selectedCurrency: CurrencyCode) => {
    setSelectedPass({ planId, currency: selectedCurrency });
    setCheckoutError(null);
  };

  const startStripeCheckout = async () => {
    setCheckoutError(null);
    const client = getSupabase();
    if (!client) {
      setCheckoutError("Supabase is not configured.");
      return;
    }

    setCheckoutLoading(true);
    try {
      const originUrl = window.location.origin + window.location.pathname;
      const { data, error } = await client.functions.invoke("create-checkout", {
        body: {
          planId: selectedPass.planId,
          successUrl: `${originUrl}?checkout=success&plan=${selectedPass.planId}`,
          cancelUrl: `${originUrl}?view=pricing`,
        },
      });

      if (error) {
        throw new Error(error.message || "Could not start checkout.");
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error(data?.message || "Checkout URL not returned.");
      }
    } catch (err: any) {
      setCheckoutError(
        err?.message?.includes("Edge Function")
          ? "Stripe checkout Edge Function is not deployed to Supabase yet. Deploy `create-checkout` to enable live payments."
          : err?.message || "Could not start checkout."
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleProceedToCheckout = async () => {
    setCheckoutError(null);

    if (selectedPass.planId === "free") {
      return;
    }

    if (!user) {
      if (onRequireAuth) {
        onRequireAuth();
      } else {
        setCheckoutError("Please sign in first to purchase a study pass.");
      }
      return;
    }

    // If user already has an active paid pass, show warning + consent modal
    if (isPro && !isAdmin) {
      setStackConsentChecked(false);
      setShowActiveWarningModal(true);
      return;
    }

    await startStripeCheckout();
  };

  const activePlan = TCF_PRICING_PLANS.find(
    (p) => p.id === selectedPass.planId
  );
  const cfg = CURRENCIES[selectedPass.currency];
  const isPaidPlan = Boolean(activePlan?.totalPrice && activePlan.totalPrice > 0);

  return (
    <div className="w-full space-y-4">
      {user && (
        <div
          className={`w-full rounded-2xl bg-[#e8edf5] shadow-[4px_4px_12px_#c2cee0,-4px_-4px_12px_#ffffff] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
            !isPro
              ? 'border border-white/80'
              : (daysRemaining ?? 0) > 200
                ? 'border-2 border-yellow-500'
                : (daysRemaining ?? 0) > 100
                  ? 'border-2 border-slate-400'
                  : (daysRemaining ?? 0) > 35
                    ? 'border-2 border-amber-600'
                    : 'border-2 border-blue-500'
          }`}
        >
          <div className="flex items-center gap-3">
            {isPro ? (
              <img
                src={`${import.meta.env.BASE_URL}badges/${
                  (daysRemaining ?? 0) > 200
                    ? 'pass-1y.jpg'
                    : (daysRemaining ?? 0) > 100
                      ? 'pass-6m.jpg'
                      : (daysRemaining ?? 0) > 35
                        ? 'pass-3m.jpg'
                        : 'pass-1m.jpg'
                }`}
                alt="Active Pro Pass"
                className="w-20 h-20 rounded-2xl object-cover shadow-[4px_4px_10px_#c2cee0,-4px_-4px_10px_#ffffff] border border-white/80"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-[#e8edf5] shadow-[4px_4px_10px_#c2cee0,-4px_-4px_10px_#ffffff] border border-white/80 flex flex-col items-center justify-center text-slate-600">
                <span className="text-xs font-extrabold uppercase tracking-wider">Free</span>
                <span className="text-[11px] font-bold text-slate-400">Plan</span>
              </div>
            )}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Current Subscription
              </p>
              <p className="text-sm font-extrabold text-slate-900">
                {isPro
                  ? `Pro Pass (${(daysRemaining ?? 0) > 200 ? '1 Year' : (daysRemaining ?? 0) > 100 ? '6 Months' : (daysRemaining ?? 0) > 35 ? '3 Months' : '1 Month'})`
                  : `Free Plan (${planTier || 'free'})`}
              </p>
            </div>
          </div>
          <div className="text-right">
            {isPro ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                {daysRemaining} days left{proExpiresAt ? ` · Expires ${new Date(proExpiresAt).toLocaleDateString()}` : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                {freeEvaluationsRemaining} / 5 free AI evaluations left
              </span>
            )}
          </div>
        </div>
      )}

      <PricingPlanTilt
        plans={TCF_PRICING_PLANS}
        currency={selectedPass.currency}
        onCurrencyChange={(c) =>
          setSelectedPass((prev) => ({ ...prev, currency: c }))
        }
        defaultPlanId={selectedPass.planId}
        onSelect={handleSelect}
        onCheckout={async (planId, curr) => {
          setSelectedPass({ planId, currency: curr });
          await handleProceedToCheckout();
        }}
        checkoutLoading={checkoutLoading}
      />

      {checkoutError && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3 text-xs font-medium text-amber-900">
          {checkoutError}
        </div>
      )}

      {/* Active Subscription Warning & Consent Modal */}
      {showActiveWarningModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => setShowActiveWarningModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-[#e8edf5] p-6 text-slate-800 shadow-[10px_10px_28px_#b8c6db,-10px_-10px_28px_#ffffff] border border-white/80 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-base font-black text-amber-900">
                ⚠️ You Already Have an Active Pass
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Your current{" "}
                <strong className="text-slate-800">
                  {planTier.replace("_", " ").toUpperCase()}
                </strong>{" "}
                is active until{" "}
                <strong className="text-slate-800">
                  {proExpiresAt ? new Date(proExpiresAt).toLocaleDateString() : "—"}
                </strong>{" "}
                (<strong>{daysRemaining} days left</strong>).
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                If you purchase <strong>{activePlan?.name}</strong> now, its days will be{" "}
                <strong>added on top of your current expiry date</strong> so you won&apos;t lose any remaining time.
              </p>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-white/70 p-3 border border-slate-200 cursor-pointer text-xs text-slate-700">
              <input
                type="checkbox"
                checked={stackConsentChecked}
                onChange={(e) => setStackConsentChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>
                I understand I already have an active pass ({daysRemaining} days left) and want to add this new pass to my current expiry date.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowActiveWarningModal(false)}
                className="px-4 py-2 rounded-xl bg-[#e8edf5] border border-white/80 shadow-[3px_3px_8px_#c2cee0,-3px_-3px_8px_#ffffff] text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!stackConsentChecked || checkoutLoading}
                onClick={async () => {
                  setShowActiveWarningModal(false);
                  await startStripeCheckout();
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {checkoutLoading ? "Redirecting..." : "Proceed to Checkout →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
