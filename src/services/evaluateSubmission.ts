import { getSupabase } from '../lib/supabase';

export interface EvaluateSubmissionResponse {
  ai_feedback: any;
  mistakes_added: number;
  free_evaluations_remaining: number;
}

export interface EvaluateSubmissionOptions {
  onTrialExhausted?: () => void;
  refreshEntitlements?: () => Promise<void>;
}

export async function invokeEvaluateSubmission(
  submissionId: string,
  options?: EvaluateSubmissionOptions
): Promise<EvaluateSubmissionResponse> {
  const client = getSupabase();
  if (!client) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await client.functions.invoke('evaluate-submission', {
    body: { submissionId },
  });

  if (error) {
    const status = (error as any)?.context?.status;
    if (status === 402 || String(error.message).includes('FREE_TRIAL_EXHAUSTED')) {
      options?.onTrialExhausted?.();
      throw new Error(
        'You have used all 5 free AI evaluations. Purchase a pass to evaluate more essays.'
      );
    }
    throw new Error(error.message || 'Failed to evaluate submission.');
  }

  if (data?.error === 'FREE_TRIAL_EXHAUSTED') {
    options?.onTrialExhausted?.();
    throw new Error(
      data.message ||
        'You have used all 5 free AI evaluations. Purchase a pass to evaluate more essays.'
    );
  }

  if (options?.refreshEntitlements) {
    await options.refreshEntitlements();
  }

  return data as EvaluateSubmissionResponse;
}
