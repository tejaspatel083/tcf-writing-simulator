import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY") ?? "";

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse(
        { error: "SERVER_MISCONFIGURED", message: "Missing Supabase env vars." },
        500
      );
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "UNAUTHORIZED" }, 401);
    }

    // 1. Verify authenticated user
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();

    if (userErr || !user) {
      return jsonResponse({ error: "UNAUTHORIZED" }, 401);
    }

    const { submissionId } = await req.json().catch(() => ({}));
    if (!submissionId || typeof submissionId !== "string") {
      return jsonResponse(
        { error: "INVALID_REQUEST", message: "submissionId is required." },
        400
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Fetch user's profile
    const { data: profile, error: profileErr } = await adminClient
      .from("profiles")
      .select("id, plan_tier, free_evaluations_remaining, pro_expires_at")
      .eq("id", user.id)
      .single();

    if (profileErr || !profile) {
      return jsonResponse({ error: "UNAUTHORIZED" }, 401);
    }

    // 2. Entitlement & Guardrail Checks
    const isPro = Boolean(
      profile.pro_expires_at && new Date(profile.pro_expires_at) > new Date()
    );

    if (!isPro && (profile.free_evaluations_remaining ?? 0) <= 0) {
      return jsonResponse(
        {
          error: "FREE_TRIAL_EXHAUSTED",
          message:
            "You have used all 5 free AI evaluations. Purchase a pass to evaluate more essays.",
        },
        402
      );
    }

    if (isPro) {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { count } = await adminClient
        .from("submissions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_evaluated", true)
        .gte("created_at", since24h);

      if ((count ?? 0) >= 20) {
        return jsonResponse(
          {
            error: "RATE_LIMIT_EXCEEDED",
            message:
              "Daily fair-use limit (20 evaluations per 24 hours) reached. Please try again later.",
          },
          429
        );
      }
    }

    // 3. Fetch & Validate Submission
    const { data: submission, error: subErr } = await adminClient
      .from("submissions")
      .select("*")
      .eq("id", submissionId)
      .eq("user_id", user.id)
      .single();

    if (subErr || !submission) {
      return jsonResponse({ error: "SUBMISSION_NOT_FOUND" }, 404);
    }

    if (submission.is_evaluated && submission.ai_feedback) {
      return jsonResponse(
        {
          ai_feedback: submission.ai_feedback,
          mistakes_added: 0,
          free_evaluations_remaining: profile.free_evaluations_remaining,
        },
        200
      );
    }

    const answers = submission.answers || {
      task1: submission.task1_answer || "",
      task2: submission.task2_answer || "",
      task3: submission.task3_answer || "",
    };
    const mode = submission.mode || "full_exam";
    const taskNum = submission.task_number;

    let combinedText = "";
    if (mode === "single_task" && taskNum) {
      const key = `task${taskNum}`;
      combinedText = `Tâche ${taskNum}:\n${answers[key] || ""}`;
    } else {
      combinedText = [1, 2, 3]
        .map((n) => {
          const txt = (answers[`task${n}`] || "").trim();
          return txt ? `Tâche ${n}:\n${txt}` : "";
        })
        .filter(Boolean)
        .join("\n\n");
    }

    if (countWords(combinedText) === 0) {
      combinedText = "(Aucune réponse saisie / 0 mot)";
    }

    if (!geminiApiKey) {
      return jsonResponse(
        { error: "AI_NOT_CONFIGURED", message: "GEMINI_API_KEY is not set." },
        500
      );
    }

    // 4. Structured AI Evaluation (TCF Canada Expression Écrite & NCLC)
    const allTaskKeys: Array<"task1" | "task2" | "task3"> = ["task1", "task2", "task3"];
    const nonEmptyKeys = allTaskKeys.filter(
      (k) => countWords(String(answers[k] ?? "")) > 0
    );
    const evalKeys: Array<"task1" | "task2" | "task3"> =
      mode === "single_task" && [1, 2, 3].includes(Number(taskNum))
        ? [`task${taskNum}` as "task1" | "task2" | "task3"]
        : nonEmptyKeys.length > 0
          ? nonEmptyKeys
          : ["task1", "task2", "task3"];

    const wordLimits: Record<"task1" | "task2" | "task3", string> = {
      task1: "60–120 words",
      task2: "120–150 words",
      task3: "120–180 words",
    };

    const combTasks = (submission as any).combination?.tasks ?? {};
    const tasksPromptBlock = evalKeys
      .map((k) => {
        const num = k === "task1" ? 1 : k === "task2" ? 2 : 3;
        const taskPrompt =
          combTasks?.[k]?.prompt ||
          `Tâche ${num} (TCF Canada Expression Écrite)`;
        const ans = String(answers[k] ?? "").trim();
        const wc = countWords(ans);
        return `### ${k.toUpperCase()} (Required: ${wordLimits[k]})
Prompt: ${taskPrompt}
Candidate Answer (${wc} words):
"""
${ans || "(Aucune réponse / 0 mot)"}
"""`;
      })
      .join("\n\n");

    const prompt = `You are a certified France Éducation international (FEI) TCF Canada Expression Écrite examiner and a strict French tutor.
Evaluate ONLY the following task(s): ${evalKeys.join(", ")}.

CRITICAL RULES:
1. STRICT PROOFREADING (EVEN FOR 1 WORD): Inspect every single word written by the candidate, even if they only wrote 1 word (e.g. "salute" -> "salut", "bonjoure" -> "bonjour"). You MUST catch EVERY spelling, accent, conjugation, agreement, syntax, or vocabulary mistake and list it in that task's "mistakes" array. Never return an empty "mistakes" array if there is any error in the text. Write each "explanation" in clear English.
2. TASK ACHIEVEMENT & OFF-TOPIC CHECK: Check whether the candidate's response directly addresses the task prompt and is NOT off-topic (hors-sujet). Penalize the score if the answer is off-topic, incomplete, or far below/above the word-count requirement, and explain this clearly in "feedback", "feedback_en", "overall_feedback", and "overall_feedback_en".
3. SCORING: Score each task and the overall submission (0 to 20, plus estimated_cefr_level and clb_level) based on Task Achievement (relevance/on-topic + word count), Coherence & Cohesion, Lexical Range, and Grammar Accuracy.
4. B2-C1 MODEL ANSWERS: For EVERY task in [${evalKeys.join(", ")}] — even if the candidate wrote 0 words — generate a complete, realistic, well-structured B2-C1 model answer in "c1_c2_model_answer" that directly answers that task's prompt, uses natural medium-range B2-C1 vocabulary and sentence structures (accessible and clear, not overly obscure), and STRICTLY obeys the official word-count range:
   - task1: 60 to 120 words
   - task2: 120 to 150 words
   - task3: 120 to 180 words, written as a single text divided into two clear paragraphs/parts:
     * Part 1 (40 to 60 words): Present and compare the two opinions from the prompt, paraphrasing them rather than copying from the source material.
     * Part 2 (80 to 120 words): State your own opinion on the subject and defend your point of view with clear arguments.
3. Return ONLY valid JSON matching this exact schema:
{
  "overall_score": 0,
  "estimated_cefr_level": "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
  "clb_level": "NCLC 3",
  "overall_feedback": "Overall summary in French.",
  "overall_feedback_en": "Overall summary in English.",
  "evaluated_tasks": ${JSON.stringify(evalKeys)},
  "tasks": {
    "task1": {
      "score": 0,
      "feedback": "Task feedback in French.",
      "feedback_en": "Task feedback in English.",
      "c1_c2_model_answer": "Complete B2-C1 model answer in French obeying word count.",
      "mistakes": [
        {
          "category": "Orthographe" | "Conjugaison" | "Accord & Genre" | "Prépositions & Syntaxe" | "Vocabulaire",
          "original_text": "exact wrong word/phrase",
          "corrected_text": "corrected French word/phrase",
          "explanation": "Clear explanation in English."
        }
      ]
    }
  }
}
Include keys in "tasks" for every task in ${JSON.stringify(evalKeys)}.

${tasksPromptBlock}`;

    const modelsToTry = ["gemini-flash-lite-latest", "gemini-2.5-flash"];
    let geminiRes: Response | null = null;
    let lastErrText = "";

    for (const model of modelsToTry) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
        }
      );
      if (res.ok) {
        geminiRes = res;
        break;
      }
      lastErrText = await res.text();
      console.error(`Model ${model} failed (${res.status}):`, lastErrText);
    }

    if (!geminiRes) {
      return jsonResponse(
        { error: "AI_PROVIDER_ERROR", message: lastErrText },
        502
      );
    }

    const geminiJson = await geminiRes.json();
    const rawText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const aiFeedback = JSON.parse(rawText);

    // Map EE score (0-20) to official CLB/NCLC level (min CLB 4, <4 is <CLB 4)
    const mapScoreToClb = (score: number): string => {
      const s = Math.round(Number(score) || 0);
      if (s >= 16) return "CLB 10";
      if (s >= 14) return "CLB 9";
      if (s >= 12) return "CLB 8";
      if (s >= 10) return "CLB 7";
      if (s >= 7) return "CLB 6";
      if (s === 6) return "CLB 5";
      if (s >= 4) return "CLB 4";
      return "<CLB 4";
    };
    aiFeedback.clb_level = mapScoreToClb(aiFeedback.overall_score);

    // Enforce strict word-count ranges on each task's B2-C1 model answer
    const wordRanges: Record<"task1" | "task2" | "task3", [number, number]> = {
      task1: [60, 120],
      task2: [120, 150],
      task3: [120, 180],
    };

    if (aiFeedback?.tasks && typeof aiFeedback.tasks === "object") {
      for (const k of evalKeys) {
        const taskObj = aiFeedback.tasks[k];
        if (!taskObj) continue;
        if (Array.isArray(taskObj.mistakes)) {
          taskObj.mistakes = taskObj.mistakes.map((m: any) => ({
            ...m,
            original_text: String(m.original_text || m.original || ""),
            corrected_text: String(m.corrected_text || m.correction || ""),
          }));
        }
        if (typeof taskObj.c1_c2_model_answer !== "string") continue;
        const [minW, maxW] = wordRanges[k];
        const curWords = countWords(taskObj.c1_c2_model_answer);
        if (curWords < minW || curWords > maxW) {
          const targetMid = Math.round((minW + maxW) / 2);
          const fixPrompt = `Rewrite the following French B2-C1 TCF Canada model answer so that its total word count is STRICTLY between ${minW} and ${maxW} words (aim for ~${targetMid} words).
Keep the same topic, natural medium-range B2-C1 vocabulary, and clear structure. Return ONLY the rewritten French text, nothing else.

Text to adjust (currently ${curWords} words):
"""
${taskObj.c1_c2_model_answer}
"""`;
          for (const model of modelsToTry) {
            const fixRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiApiKey}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contents: [{ role: "user", parts: [{ text: fixPrompt }] }],
                  generationConfig: { temperature: 0.2 },
                }),
              }
            );
            if (fixRes.ok) {
              const fixJson = await fixRes.json();
              const fixedText = (
                fixJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""
              ).trim();
              const fixedCount = countWords(fixedText);
              if (
                fixedText &&
                ((fixedCount >= minW && fixedCount <= maxW) ||
                  Math.abs(fixedCount - targetMid) < Math.abs(curWords - targetMid))
              ) {
                taskObj.c1_c2_model_answer = fixedText;
              }
              break;
            }
          }
        }
      }
    }

    // 5. Persist Results & Decrement Free Credit
    const { error: updSubErr } = await adminClient
      .from("submissions")
      .update({ is_evaluated: true, ai_feedback: aiFeedback })
      .eq("id", submissionId)
      .eq("user_id", user.id);

    if (updSubErr) {
      return jsonResponse(
        { error: "DB_UPDATE_ERROR", message: updSubErr.message },
        500
      );
    }

    const mistakesList: any[] = [];
    if (aiFeedback?.tasks && typeof aiFeedback.tasks === "object") {
      for (const k of evalKeys) {
        const tNum = k === "task1" ? 1 : k === "task2" ? 2 : 3;
        const tMistakes = Array.isArray(aiFeedback.tasks[k]?.mistakes)
          ? aiFeedback.tasks[k].mistakes
          : [];
        for (const m of tMistakes) {
          mistakesList.push({ ...m, task_number: tNum });
        }
      }
    } else if (Array.isArray(aiFeedback?.mistakes)) {
      mistakesList.push(...aiFeedback.mistakes);
    }

    let mistakesAdded = 0;
    if (mistakesList.length > 0) {
      const rows = mistakesList.map((m: any) => ({
        user_id: user.id,
        submission_id: submissionId,
        task_number: [1, 2, 3].includes(Number(m.task_number))
          ? Number(m.task_number)
          : taskNum || 1,
        category: String(m.category || "Grammaire"),
        original_text: String(m.original_text || m.original || ""),
        corrected_text: String(m.corrected_text || m.correction || ""),
        explanation: String(m.explanation || ""),
        mastered: false,
      }));

      const { error: insErr } = await adminClient
        .from("mistakes")
        .insert(rows);

      if (!insErr) {
        mistakesAdded = rows.length;
      }
    }

    let updatedRemaining = profile.free_evaluations_remaining ?? 0;
    if (!isPro) {
      const nextRemaining = Math.max(0, updatedRemaining - 1);
      const { error: decErr } = await adminClient
        .from("profiles")
        .update({ free_evaluations_remaining: nextRemaining })
        .eq("id", user.id)
        .gt("free_evaluations_remaining", 0);

      if (!decErr) {
        updatedRemaining = nextRemaining;
      }
    }

    return jsonResponse(
      {
        ai_feedback: aiFeedback,
        mistakes_added: mistakesAdded,
        free_evaluations_remaining: updatedRemaining,
      },
      200
    );
  } catch (err: any) {
    return jsonResponse(
      { error: "INTERNAL_ERROR", message: err?.message || "Unknown error" },
      500
    );
  }
});
