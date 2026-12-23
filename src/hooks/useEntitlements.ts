import { useState, useEffect, useCallback } from 'react';
import { getSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export interface UserEntitlements {
  isPro: boolean;
  freeEvaluationsRemaining: number;
  canRunAiEvaluation: boolean;
  isFrozen: boolean;
  daysRemaining: number | null;
  proExpiresAt: string | null;
  planTier: string;
  loading: boolean;
  refreshEntitlements: () => Promise<void>;
}

interface ProfileEntitlementRow {
  plan_tier?: string | null;
  free_evaluations_remaining?: number | null;
  pro_expires_at?: string | null;
}

export function useEntitlements(): UserEntitlements {
  const { user, isAdmin } = useAuth();
  const [profile, setProfile] = useState<ProfileEntitlementRow | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchEntitlements = useCallback(async () => {
    if (!user?.id) {
      setProfile(null);
      return;
    }

    const client = getSupabase();
    if (!client) return;

    setLoading(true);
    try {
      const { data, error } = await client
        .from('profiles')
        .select('plan_tier, free_evaluations_remaining, pro_expires_at')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data) {
        setProfile(data as ProfileEntitlementRow);
      }
    } catch (err) {
      console.warn('Could not fetch user entitlements:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchEntitlements();
    const handleRefresh = () => {
      fetchEntitlements();
    };
    window.addEventListener('tcf-entitlements-updated', handleRefresh);
    return () => {
      window.removeEventListener('tcf-entitlements-updated', handleRefresh);
    };
  }, [fetchEntitlements]);

  const now = new Date();
  const expiresAt = profile?.pro_expires_at
    ? new Date(profile.pro_expires_at)
    : null;
  const isPro = isAdmin || Boolean(expiresAt && expiresAt > now);

  const daysRemaining = isAdmin
    ? 999
    : isPro && expiresAt
    ? Math.max(
        1,
        Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      )
    : null;

  // Local fallback tracking for free evaluations used when testing locally
  let localUsed = 0;
  if (user?.id) {
    try {
      localUsed = Number(localStorage.getItem(`tcf_free_evals_used_${user.id}`) || '0');
    } catch {}
  }

  // Default to 5 if profile hasn't been loaded/migrated yet
  const dbRemaining =
    typeof profile?.free_evaluations_remaining === 'number'
      ? Math.max(0, profile.free_evaluations_remaining)
      : 5;
  const freeEvaluationsRemaining = Math.max(0, Math.min(dbRemaining, 5 - localUsed));

  const canRunAiEvaluation = isPro || freeEvaluationsRemaining > 0;
  const isFrozen = Boolean(user?.id) && !isPro && freeEvaluationsRemaining <= 0;
  const planTier = profile?.plan_tier || 'free';

  return {
    isPro,
    freeEvaluationsRemaining,
    canRunAiEvaluation,
    isFrozen,
    daysRemaining,
    proExpiresAt: profile?.pro_expires_at ?? null,
    planTier,
    loading,
    refreshEntitlements: fetchEntitlements,
  };
}
