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
  const { isPro, daysRemaining, proExpiresAt, planTier } = useEntitlements();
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
      <PricingPlanTilt
        plans={TCF_PRICING_PLANS}
        currency={selectedPass.currency}
        onCurrencyChange={(c) =>
          setSelectedPass((prev) => ({ ...prev, currency: c }))
        }
        defaultPlanId={selectedPass.planId}
        onSelect={handleSelect}
      />

      {checkoutError && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3 text-xs font-medium text-amber-900">
          {checkoutError}
        </div>
      )}

      {activePlan && (
        <div className="rounded-2xl bg-[#e8edf5] px-5 py-4 text-xs text-slate-600 shadow-[inset_2px_2px_6px_#c2cee0,inset_-2px_-2px_6px_#ffffff] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-bold text-slate-800">Selected Pass: </span>
            <span className="font-semibold text-slate-900">{activePlan.name}</span>
            {isPaidPlan && activePlan.totalPrice ? (
              <span className="ml-2 font-bold text-blue-700">
                ({cfg.symbol}
                {formatConvertedPrice(
                  activePlan.totalPrice,
                  selectedPass.currency
                )}{" "}
                {cfg.code} one-time)
              </span>
            ) : (
              <span className="ml-2 font-bold text-emerald-700">(Free)</span>
            )}
            <p className="mt-0.5 text-[11px] text-slate-500">
              Secured by Stripe • Charged in CAD • No auto-renewal
            </p>
          </div>

          {isPaidPlan && (
            <button
              type="button"
              onClick={handleProceedToCheckout}
              disabled={checkoutLoading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 shrink-0"
            >
              {checkoutLoading ? "Redirecting to Stripe..." : "Continue to Checkout →"}
            </button>
          )}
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
