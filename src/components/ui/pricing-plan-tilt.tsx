"use client";

import * as React from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { Check, Sparkles, Globe } from "lucide-react";
import { cn } from "@/lib/utils";

export type CurrencyCode = "CAD" | "USD" | "EUR" | "INR";

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  multiplier: number;
  decimals: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  CAD: { code: "CAD", symbol: "$", label: "CAD ($)", multiplier: 1, decimals: 2 },
  USD: { code: "USD", symbol: "$", label: "USD ($)", multiplier: 0.72, decimals: 2 },
  EUR: { code: "EUR", symbol: "€", label: "EUR (€)", multiplier: 0.67, decimals: 2 },
  INR: { code: "INR", symbol: "₹", label: "INR (₹)", multiplier: 62, decimals: 0 },
};

export interface Plan {
  id: string;
  name: string;
  tagline: string;
  /** Monthly equivalent price in CAD. */
  monthly: number;
  /** Optional yearly price for backward compatibility. */
  yearly?: number;
  /** Original strikethrough monthly equivalent price in CAD. */
  originalMonthly?: number;
  /** One-time total price in CAD. */
  totalPrice?: number;
  /** Original strikethrough one-time total price in CAD. */
  originalTotalPrice?: number;
  /** Duration in months (1, 3, 6, 12). */
  durationMonths?: number;
  /** Discount / promo badge text. */
  discountBadge?: string;
  /** Custom billing subtext override. */
  billingSubtext?: string;
  features: string[];
  popular?: boolean;
  cta?: string;
}

export interface PricingPlanTiltProps {
  plans: Plan[];
  currency?: CurrencyCode;
  onCurrencyChange?: (currency: CurrencyCode) => void;
  title?: string;
  subtitle?: string;
  /** Id of the plan that starts selected. */
  defaultPlanId?: string;
  onSelect?: (planId: string, selectedCurrency: CurrencyCode) => void;
  onCheckout?: (planId: string, selectedCurrency: CurrencyCode) => void;
  checkoutLoading?: boolean;
  className?: string;
}

const BLUE = "#2563eb";
const INDIGO = "#4f46e5";
const GRADIENT = `linear-gradient(135deg, ${BLUE} 0%, ${INDIGO} 100%)`;

export function formatConvertedPrice(
  cadAmount: number,
  currencyCode: CurrencyCode
): string {
  const cfg = CURRENCIES[currencyCode];
  if (cadAmount === 0) {
    return cfg.decimals === 0 ? "0" : "0.00";
  }
  const converted = cadAmount * cfg.multiplier;
  if (cfg.decimals === 0) {
    return String(Math.round(converted));
  }
  return converted.toFixed(cfg.decimals);
}

/** Digits roll up or down when the number/string changes. */
function Roll({ value, dir }: { value: string | number; dir: 1 | -1 }) {
  const reduce = useReducedMotion();
  const str = String(value);
  return (
    <span className="inline-flex tabular-nums" aria-label={str}>
      {str.split("").map((d, i, a) => {
        if (d === "." || d === ",") {
          return (
            <span key={`sep-${a.length - i}`} className="inline-block">
              {d}
            </span>
          );
        }
        return (
          <span
            key={a.length - i}
            className="relative inline-block h-[1.1em] overflow-hidden"
            aria-hidden
          >
            <AnimatePresence custom={dir} initial={false} mode="popLayout">
              <motion.span
                key={d}
                className="inline-block"
                initial={{ y: reduce ? 0 : `${dir * 110}%`, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: reduce ? 0 : `${-dir * 110}%`, opacity: 0 }}
                transition={{
                  type: "spring",
                  stiffness: 260,
                  damping: 22,
                  delay: i * 0.03,
                }}
              >
                {d}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}

function PlanCard({
  plan,
  dir,
  currencyCode,
  selected,
  dim,
  onPick,
  onCheckout,
  checkoutLoading,
}: {
  plan: Plan;
  dir: 1 | -1;
  currencyCode: CurrencyCode;
  selected: boolean;
  dim: boolean;
  onPick: () => void;
  onCheckout?: () => void;
  checkoutLoading?: boolean;
}) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [9, -9]), {
    stiffness: 160,
    damping: 14,
  });
  const ry = useSpring(useTransform(mx, [0, 1], [-11, 11]), {
    stiffness: 160,
    damping: 14,
  });
  const lift = useSpring(0, { stiffness: 200, damping: 16 });
  const gx = useTransform(mx, (v) => `${v * 100}%`);
  const gy = useTransform(my, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(200px circle at ${gx} ${gy}, rgba(255,255,255,0.45), transparent 65%)`;

  const cfg = CURRENCIES[currencyCode];
  const isFree = (plan.totalPrice ?? plan.monthly) === 0;
  const displayPrice = plan.totalPrice ?? plan.monthly;
  const displayOriginalPrice = plan.originalTotalPrice ?? plan.originalMonthly;

  const formattedPrice = isFree
    ? "0"
    : formatConvertedPrice(displayPrice, currencyCode);
  const formattedOriginalPrice =
    displayOriginalPrice && displayOriginalPrice > 0
      ? formatConvertedPrice(displayOriginalPrice, currencyCode)
      : null;

  const durationLabel =
    plan.durationMonths === 1
      ? "1 month"
      : plan.durationMonths === 3
      ? "3 months"
      : plan.durationMonths === 6
      ? "6 months"
      : plan.durationMonths === 12
      ? "1 year"
      : "";

  const periodSuffix = isFree
    ? "/ forever"
    : durationLabel
    ? `/ ${durationLabel}`
    : "/ pass";

  const badgeText = plan.discountBadge || (plan.popular ? "Most Popular" : null);

  return (
    <motion.li
      className="relative list-none cursor-pointer"
      style={{ perspective: 900 }}
      onClick={onPick}
      onPointerMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - b.left) / b.width);
        my.set((e.clientY - b.top) / b.height);
        lift.set(32);
      }}
      onPointerLeave={() => {
        mx.set(0.5);
        my.set(0.5);
        lift.set(0);
      }}
      animate={{ opacity: dim ? 0.78 : 1, scale: dim ? 0.985 : 1 }}
      transition={{ duration: 0.3 }}
    >
      <motion.div
        style={{
          rotateX: reduce ? 0 : rx,
          rotateY: reduce ? 0 : ry,
          z: reduce ? 0 : lift,
          transformStyle: "preserve-3d",
        }}
        className={cn(
          "relative flex h-full flex-col overflow-hidden rounded-[22px] p-5 transition-all duration-300",
          selected
            ? "bg-gradient-to-br from-blue-600 to-indigo-700 text-white border border-blue-400/50 shadow-[10px_10px_24px_#b8c6db,-10px_-10px_24px_#ffffff]"
            : plan.popular
            ? "bg-[#e8edf5] text-slate-800 border border-indigo-300/60 shadow-[8px_8px_20px_#c2cee0,-8px_-8px_20px_#ffffff]"
            : "bg-[#e8edf5] text-slate-800 border border-white/80 shadow-[6px_6px_16px_#c2cee0,-6px_-6px_16px_#ffffff]"
        )}
      >
        {/* Running light on popular plan, steady ring on selected */}
        {(plan.popular || selected) && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]"
          >
            <motion.span
              className="absolute left-1/2 top-1/2 aspect-square w-[250%] -translate-x-1/2 -translate-y-1/2"
              style={{
                background: `conic-gradient(from 0deg, transparent 0 55%, ${BLUE}, ${INDIGO}, transparent)`,
                opacity: selected ? 0.95 : 0.55,
              }}
              animate={reduce ? undefined : { rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            />
            <span
              className={cn(
                "absolute inset-[2px] rounded-[20px]",
                selected ? "bg-gradient-to-br from-blue-600 to-indigo-700" : "bg-[#e8edf5]"
              )}
            />
          </span>
        )}

        {!reduce && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[22px] mix-blend-soft-light"
            style={{ background: glare }}
          />
        )}

        {/* Promo / Popular Badge */}
        {badgeText && (
          <motion.span
            style={{
              transform: "translateZ(40px)",
              background: selected ? "#e2e8f0" : GRADIENT,
            }}
            animate={reduce || !plan.popular ? undefined : { y: [0, -2, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            className={cn(
              "absolute right-3 top-0 z-10 inline-flex items-center gap-1 rounded-b-lg px-2.5 py-1 text-[10px] font-bold tracking-wide shadow-md",
              selected ? "text-slate-800" : "text-white"
            )}
          >
            {plan.popular && <Sparkles aria-hidden className="size-3" />}
            {badgeText}
          </motion.span>
        )}

        <div className="relative pt-2" style={{ transform: "translateZ(26px)" }}>
          <h3 className={cn("text-base font-extrabold", selected ? "text-white" : "text-slate-900")}>{plan.name}</h3>
          <p className={cn("mt-0.5 min-h-[2rem] text-xs", selected ? "text-blue-100" : "text-slate-500")}>
            {plan.tagline}
          </p>

          {/* Price Row (strikethrough above, main price + duration cleanly aligned) */}
          <div className="mt-3" style={{ transform: "translateZ(22px)" }}>
            <div className={cn("min-h-[1rem] text-xs font-semibold", selected ? "text-blue-200" : "text-slate-400")}>
              {formattedOriginalPrice ? (
                <span className="line-through">
                  {cfg.symbol}
                  {formattedOriginalPrice}
                </span>
              ) : (
                <span className="invisible select-none">—</span>
              )}
            </div>
            <div className="mt-0.5 flex flex-nowrap items-baseline gap-1 whitespace-nowrap">
              <span className={cn("text-base font-bold", selected ? "text-blue-200" : "text-blue-600")}>
                {cfg.symbol}
              </span>
              <span className={cn("text-3xl font-black tracking-tight", selected ? "text-white" : "text-slate-900")}>
                <Roll dir={dir} value={formattedPrice} />
              </span>
              <span className={cn("ml-1 text-xs font-semibold", selected ? "text-blue-100" : "text-slate-500")}>
                {periodSuffix}
              </span>
            </div>
          </div>

          {/* Billing Subtext */}
          <div className={cn("mt-1.5 min-h-[2.4rem] text-[11px] leading-snug", selected ? "text-blue-100" : "text-slate-600")}>
            {isFree ? (
              <span>{plan.billingSubtext || "Free forever • No card required"}</span>
            ) : (
              <>
                <span>
                  <strong className={selected ? "text-white" : "text-slate-800"}>One-time payment</strong> •
                  Stops after {durationLabel} (no auto-renew)
                </span>
                {currencyCode !== "CAD" && (
                  <span className={cn("mt-0.5 block text-[10px] font-semibold", selected ? "text-blue-200" : "text-indigo-600")}>
                    Converted estimate • Charged in CAD at checkout
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        {/* Features List */}
        <ul
          className={cn("relative mt-4 flex-1 space-y-2.5 text-[12.5px]", selected ? "text-blue-50" : "text-slate-700")}
          style={{ transform: "translateZ(14px)" }}
        >
          {plan.features.map((f, i) => (
            <motion.li
              key={f}
              className="flex items-start gap-2"
              initial={{ opacity: 0, x: reduce ? 0 : -8 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 + i * 0.05 }}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full shadow-xs",
                  selected ? "bg-slate-200 text-slate-800" : "text-white"
                )}
                style={selected ? undefined : { background: GRADIENT }}
              >
                <Check aria-hidden className="size-2.5" strokeWidth={3.5} />
              </span>
              <span className="leading-snug">{f}</span>
            </motion.li>
          ))}
        </ul>

        {/* CTA Button */}
        <motion.button
          type="button"
          disabled={selected && checkoutLoading}
          onClick={(e) => {
            e.stopPropagation();
            if (selected && onCheckout) {
              onCheckout();
            } else {
              onPick();
            }
          }}
          aria-pressed={selected}
          whileTap={reduce ? undefined : { scale: 0.96 }}
          whileHover={reduce ? undefined : { y: -1 }}
          style={{ transform: "translateZ(30px)" }}
          className={cn(
            "relative mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-xl text-xs sm:text-sm font-bold outline-none transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500",
            selected
              ? "text-white shadow-md hover:brightness-105"
              : "bg-slate-200/80 text-slate-700 border border-white/80 hover:bg-slate-200"
          )}
        >
          {selected && (
            <motion.span
              layoutId="plan-cta"
              className="absolute inset-0 bg-emerald-500"
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
            />
          )}
          <span className="relative inline-flex items-center gap-1.5">
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                key={selected ? "s" : "n"}
                className="inline-flex items-center gap-1.5"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
              >
                {selected && (
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden
                  >
                    <motion.path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ delay: 0.1, duration: 0.3 }}
                    />
                  </svg>
                )}
                {selected
                  ? isFree
                    ? "Start free"
                    : checkoutLoading
                    ? "Redirecting..."
                    : "Checkout →"
                  : plan.cta ?? "Choose plan"}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.button>
      </motion.div>

      {selected && !reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 rounded-[22px] blur-xl"
          style={{ background: GRADIENT }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 2.4, repeat: Infinity }}
        />
      )}
    </motion.li>
  );
}

export const TCF_PRICING_PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    tagline: "Try the simulator & AI feedback",
    monthly: 0,
    totalPrice: 0,
    billingSubtext: "Free forever • No card required",
    cta: "Start free",
    features: [
      "Unlimited full 60-min exam & single-task practice",
      "5 free AI evaluations & NCLC scores",
      "Mistake Bank & Dashboard active for 5 evals",
      "Read-only / frozen after 5 free evaluations",
    ],
  },
  {
    id: "pass-1m",
    name: "1 Month Pass",
    tagline: "Final-month exam cramming",
    monthly: 4.99,
    originalMonthly: 9.99,
    totalPrice: 4.99,
    originalTotalPrice: 9.99,
    durationMonths: 1,
    discountBadge: "50% OFF",
    cta: "Get 1 Month Pass",
    features: [
      "Full Pro access for 30 days (one-time payment)",
      "Unlimited AI evaluations & NCLC breakdowns",
      "Live Mistake Bank & mastery tracking",
      "Live Analytics Dashboard & full history",
    ],
  },
  {
    id: "pass-3m",
    name: "3 Months Pass",
    tagline: "Standard Express Entry prep",
    monthly: 4.33,
    originalMonthly: 10.0,
    totalPrice: 12.99,
    originalTotalPrice: 29.99,
    durationMonths: 3,
    popular: true,
    discountBadge: "Most Popular • Save 57%",
    cta: "Get 3 Months Pass",
    features: [
      "Full Pro access for 90 days (one-time payment)",
      "Unlimited AI evaluations & NCLC breakdowns",
      "Live Mistake Bank & mastery tracking",
      "Live Analytics Dashboard & full history",
    ],
  },
  {
    id: "pass-6m",
    name: "6 Months Pass",
    tagline: "Steady B1 to B2/C1 progression",
    monthly: 3.67,
    originalMonthly: 10.0,
    totalPrice: 21.99,
    originalTotalPrice: 59.99,
    durationMonths: 6,
    discountBadge: "Save 63%",
    cta: "Get 6 Months Pass",
    features: [
      "Full Pro access for 180 days (one-time payment)",
      "Unlimited AI evaluations & NCLC breakdowns",
      "Live Mistake Bank & mastery tracking",
      "Live Analytics Dashboard & full history",
    ],
  },
  {
    id: "pass-1y",
    name: "1 Year Pass",
    tagline: "Long-term study & repeat attempts",
    monthly: 3.33,
    originalMonthly: 10.0,
    totalPrice: 39.99,
    originalTotalPrice: 119.99,
    durationMonths: 12,
    discountBadge: "Best Value • Save 67%",
    cta: "Get 1 Year Pass",
    features: [
      "Full Pro access for 365 days (one-time payment)",
      "Unlimited AI evaluations & NCLC breakdowns",
      "Live Mistake Bank & mastery tracking",
      "Live Analytics Dashboard & full history",
    ],
  },
];

export function PricingPlanTilt({
  plans,
  currency: controlledCurrency,
  onCurrencyChange,
  title = "Simple, One-Time Study Passes",
  subtitle = "Launch Offer • One-time payment • No auto-renewal",
  defaultPlanId = "pass-3m",
  onSelect,
  onCheckout,
  checkoutLoading = false,
  className,
}: PricingPlanTiltProps) {
  const [internalCurrency, setInternalCurrency] =
    React.useState<CurrencyCode>("CAD");
  const activeCurrency = controlledCurrency ?? internalCurrency;
  const [dir, setDir] = React.useState<1 | -1>(1);
  const [selectedId, setSelectedId] = React.useState<string>(defaultPlanId);

  const handleCurrencySwitch = (next: CurrencyCode) => {
    if (next === activeCurrency) return;
    const prevMult = CURRENCIES[activeCurrency].multiplier;
    const nextMult = CURRENCIES[next].multiplier;
    setDir(nextMult >= prevMult ? 1 : -1);
    if (onCurrencyChange) {
      onCurrencyChange(next);
    } else {
      setInternalCurrency(next);
    }
  };

  const handlePick = (planId: string) => {
    setSelectedId(planId);
    if (onSelect) {
      onSelect(planId, activeCurrency);
    }
  };

  return (
    <section
      className={cn(
        "w-full rounded-[28px] bg-[#e8edf5] p-5 sm:p-8 shadow-[8px_8px_20px_#c2cee0,-8px_-8px_20px_#ffffff] border border-white/80",
        className
      )}
    >
      {/* Header + Multi-Currency Switcher */}
      <div className="mb-8 flex flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8edf5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700 shadow-[inset_2px_2px_5px_#c2cee0,inset_-2px_-2px_5px_#ffffff]">
            <Sparkles className="size-3 text-amber-500" />
            {subtitle}
          </span>
          <h2 className="mt-2.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
            {title}
          </h2>
        </div>

        {/* Neumorphic Currency Switcher Pill */}
        <div
          className="inline-flex flex-wrap items-center justify-center gap-1 rounded-2xl bg-[#e8edf5] p-1.5 shadow-[inset_3px_3px_7px_#c2cee0,inset_-3px_-3px_7px_#ffffff]"
          role="group"
          aria-label="Currency selector"
        >
          <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-bold text-slate-500">
            <Globe className="size-3.5" />
          </span>
          {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => {
            const isCurrActive = activeCurrency === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handleCurrencySwitch(code)}
                className={cn(
                  "cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-all",
                  isCurrActive
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {CURRENCIES[code].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive 5-Card Grid */}
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            dir={dir}
            currencyCode={activeCurrency}
            selected={selectedId === plan.id}
            dim={selectedId !== plan.id}
            onPick={() => handlePick(plan.id)}
            onCheckout={
              onCheckout ? () => onCheckout(plan.id, activeCurrency) : undefined
            }
            checkoutLoading={checkoutLoading}
          />
        ))}
      </ul>
    </section>
  );
}
