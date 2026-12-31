import React, { useState, useEffect, useRef } from 'react';
import { Home } from './pages/Home';
import { Simulator } from './pages/Simulator';
import { Results } from './pages/Results';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Feedback } from './pages/Feedback';
import { MySubmissions } from './pages/MySubmissions';
import { AppLayout } from './components/AppLayout';
import { ExamCombination, ExamResult, TaskKey } from './types/exam';
import { saveSubmission, getStoredSubmissions, syncStoredSubmissions, mergeSubmissions } from './utils/storage';
import { getStoredMistakes, syncLocalMistakesToSupabase } from './utils/mistakesStorage';
import { MistakesRevisionModal } from './components/MistakesRevisionModal';
import { getSupabase, saveSubmissionToSupabase, fetchSubmissionsFromSupabase, syncLocalSubmissionsToCloud } from './lib/supabase';
import { getLocalISOString } from './utils/dateUtils';
import { AuthProvider, useAuth } from './context/AuthContext';
import { sendSubmissionNotification } from './services/notificationService';
import { pushLocalEvaluationsToSupabase } from './services/userProfilesService';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { NotFound, Illustration } from './components/ui/not-found';
import { PricingSection } from './components/PricingSection';

const MainRouter: React.FC = () => {
  const { user, userName, loading, isEmailVerified, signOut, isAdmin, isConfigured } = useAuth();
  const { language, t } = useLanguage();

  const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const LAUNCH_UTC_MS = Date.UTC(2026, 0, 1, 5, 0, 0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isPricingLive = isLocalhost || nowMs >= LAUNCH_UTC_MS;

  useEffect(() => {
    if (isLocalhost || nowMs >= LAUNCH_UTC_MS) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isLocalhost, nowMs, LAUNCH_UTC_MS]);

  const formatCountdown = (ms: number) => {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${hrs}:${mins}:${secs}`;
  };
  const [view, setView] = useState<'home' | 'simulator' | 'results' | 'dashboard' | 'feedback' | 'submissions' | 'pricing' | '404'>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const hash = window.location.hash.replace(/^#\/?/, '');
        if (params.get('view') === '404' || window.location.pathname.includes('/404') || hash === '404') {
          return '404';
        }
        if (params.get('view') === 'pricing' || hash === 'pricing') {
          return 'pricing';
        }
        if (hash === 'dashboard' || hash === 'feedback' || hash === 'submissions' || hash === 'home') {
          return hash;
        }
      }
    } catch {}
    return 'home';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (view === 'home' || view === 'dashboard' || view === 'feedback' || view === 'submissions' || view === 'pricing') {
      const targetHash = `#/${view}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, [view, isPricingLive]);
  const [dashboardTab, setDashboardTab] = useState<'submissions' | 'mistakes' | 'admin'>('submissions');
  const [submissionsTab, setSubmissionsTab] = useState<'exams' | 'mistakes'>('exams');
  const [inspectedUser, setInspectedUser] = useState<{ id?: string; email: string; displayName?: string } | null>(null);

  // Auto-redirect returning users with evaluated submissions to Dashboard on first load
  const hasAutoRedirected = useRef(false);
  const [activeCombo, setActiveCombo] = useState<ExamCombination | null>(null);
  const [activeYear, setActiveYear] = useState<string>('2026');
  const [activeMonth, setActiveMonth] = useState<string>('Septembre');
  const [startedAt, setStartedAt] = useState<string>('');
  const [examResult, setExamResult] = useState<ExamResult | null>(null);
  const [isPracticeMode, setIsPracticeMode] = useState<boolean>(false);
  const [practiceTask, setPracticeTask] = useState<TaskKey>('task1');
  const [practiceTasks, setPracticeTasks] = useState<TaskKey[]>(['task1']);
  const [practiceDuration, setPracticeDuration] = useState<number>(60);
  const [submissionsCount, setSubmissionsCount] = useState<number>(0);
  const [mistakesCount, setMistakesCount] = useState<number>(0);

  useEffect(() => {
    const handleMistakesUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ count?: number }>;
      if (typeof custom.detail?.count === 'number') {
        setMistakesCount(custom.detail.count);
      } else {
        setMistakesCount(getStoredMistakes().length);
      }
    };
    window.addEventListener('tcf-mistakes-updated', handleMistakesUpdated);
    return () => window.removeEventListener('tcf-mistakes-updated', handleMistakesUpdated);
  }, []);
  const [retakePendingCombo, setRetakePendingCombo] = useState<{ combo: ExamCombination; year: string; month: string } | null>(null);
  const [showRetakeMistakesModal, setShowRetakeMistakesModal] = useState<boolean>(false);

  // Login/Signup modal state & pending exam selection to auto-launch immediately upon login
  const [showLoginModal, setShowLoginModal] = useState<boolean>(false);
  const [loginModalBanner, setLoginModalBanner] = useState<{ title: string; subtitle: string } | null>(null);
  const [pendingExamToStart, setPendingExamToStart] = useState<{
    combo: ExamCombination;
    year: string;
    month: string;
    practiceMode: boolean;
    task: TaskKey | TaskKey[];
    duration: number;
  } | null>(null);

  const [showSlowNotice, setShowSlowNotice] = useState(false);

  useEffect(() => {
    try {
      if (!user) {
        setSubmissionsCount(0);
        setMistakesCount(0);
        return;
      }
      setSubmissionsCount(getStoredSubmissions().length);
      setMistakesCount(getStoredMistakes().length);
    } catch {}
  }, [view, user]);

  // Auto-redirect: if user is authenticated and has past AI-evaluated submissions,
  // send them to the Dashboard (with analytics) instead of the Exam Selector on first load.
  useEffect(() => {
    if (hasAutoRedirected.current) return;
    if (loading || !user) return;

    try {
      const stored = getStoredSubmissions();
      const hasEvaluated = stored.some(
        (s) => s.aiEvaluation && typeof s.aiEvaluation.overall_score === 'number'
      );
      const currentHash = typeof window !== 'undefined' ? window.location.hash.replace(/^#\/?/, '') : '';
      const hasExplicitRoute = ['dashboard', 'feedback', 'submissions', 'pricing', '404'].includes(currentHash);
      if (view !== 'home' || hasExplicitRoute) return;
      if (hasEvaluated) {
        hasAutoRedirected.current = true;
        setDashboardTab('submissions');
        setView('dashboard');
        return;
      }

      // If local storage is empty, also check Supabase for returning users on a new device or cleared cache
      if (isConfigured) {
        fetchSubmissionsFromSupabase(user.id, user.email).then(({ submissions: dbSubs }) => {
          if (dbSubs && dbSubs.length > 0) {
            const merged = mergeSubmissions(dbSubs, stored);
            syncStoredSubmissions(merged);
            setSubmissionsCount(merged.length);
            const hasEvalDb = merged.some(
              (s) => s.aiEvaluation && typeof s.aiEvaluation.overall_score === 'number'
            );
            if (hasEvalDb && !hasAutoRedirected.current && !hasExplicitRoute && view === 'home') {
              hasAutoRedirected.current = true;
              setDashboardTab('submissions');
              setView('dashboard');
            }
          }
        }).catch(() => {});
      }
    } catch {
      // fail silently — just stay on exam selector
    }
  }, [loading, user, isConfigured]);

  useEffect(() => {
    let t: any;
    if (loading) {
      t = setTimeout(() => setShowSlowNotice(true), 3500);
    } else {
      setShowSlowNotice(false);
    }
    return () => clearTimeout(t);
  }, [loading]);

  // Push locally evaluated submissions and any un-synced local submissions to Supabase in the background (only once per session for authenticated user)
  const hasSyncedLocalRef = useRef(false);
  useEffect(() => {
    if (!loading && isConfigured && user && !hasSyncedLocalRef.current) {
      hasSyncedLocalRef.current = true;
      syncLocalSubmissionsToCloud(user.id, user.email).catch((err) => {
        console.warn('Background sync of submissions to Supabase:', err);
      });
      syncLocalMistakesToSupabase(user.id, getSupabase(), user.email).catch((err) => {
        console.warn('Background sync of mistakes to Supabase:', err);
      });
      pushLocalEvaluationsToSupabase().catch((err) => {
        console.warn('Background sync of evaluations to Supabase:', err);
      });
    }
  }, [loading, isConfigured, user]);

  // Automatically scroll to the top of the page whenever the view/route changes
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [view]);

  // Keep Neumorphism UI theme active on root
  useEffect(() => {
    document.documentElement.classList.add('theme-neumorphism', 'neu-theme');
    document.documentElement.classList.remove('dark', 'theme-ocean', 'theme-classic');
    try {
      localStorage.removeItem('tcf_color_theme');
    } catch {}
  }, []);

  // 1. Loading screen while determining auth session
  if (loading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 text-center"
        style={{ backgroundColor: '#e8edf5', color: '#1e293b' }}
      >
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-slate-600 font-medium text-sm mb-2">
          {language === 'en' ? 'Loading your session...' : 'Chargement de votre session...'}
        </p>
        {showSlowNotice && (
          <div className="mt-4 p-3 bg-white border border-slate-200 rounded-lg max-w-xs text-xs text-slate-500 shadow-xs">
            <p className="mb-2">La vérification réseau prend du temps en raison de votre connexion.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 bg-blue-600 text-white font-medium rounded text-xs hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Recharger
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleAuthSuccess = () => {
    setShowLoginModal(false);
    hasAutoRedirected.current = false;

    // If an exam was queued when user clicked "Start", launch it immediately
    if (pendingExamToStart) {
      const p = pendingExamToStart;
      setPendingExamToStart(null);
      setActiveCombo(p.combo);
      setActiveYear(p.year);
      setActiveMonth(p.month);
      setIsPracticeMode(p.practiceMode);
      if (Array.isArray(p.task)) {
        setPracticeTasks(p.task);
        setPracticeTask(p.task[0] || 'task1');
      } else {
        setPracticeTasks([p.task]);
        setPracticeTask(p.task);
      }
      setPracticeDuration(p.duration);
      setStartedAt(getLocalISOString());
      setView('simulator');
    }
  };

  // Start exam handler: Value first, Gate on action!
  // If user is not authenticated or email is not verified, open the Login/Signup popup modal.
  const handleStartExam = (
    combo: ExamCombination,
    year: string,
    month: string,
    practiceMode: boolean = false,
    task: TaskKey | TaskKey[] = 'task1',
    duration: number = 60
  ) => {
    if (!user || !isEmailVerified) {
      setPendingExamToStart({
        combo,
        year,
        month,
        practiceMode,
        task,
        duration
      });
      setLoginModalBanner({
        title: language === 'en' ? 'Sign in required to start exam' : "Connexion requise pour commencer l'épreuve",
        subtitle: language === 'en'
          ? 'Log in or create a free account to take the exam and save your AI evaluations.'
          : "Connectez-vous ou créez un compte gratuit pour passer l'épreuve et sauvegarder vos rédactions."
      });
      setShowLoginModal(true);
      return;
    }

    setActiveCombo(combo);
    setActiveYear(year);
    setActiveMonth(month);
    setIsPracticeMode(practiceMode);
    if (Array.isArray(task)) {
      setPracticeTasks(task);
      setPracticeTask(task[0] || 'task1');
    } else {
      setPracticeTasks([task]);
      setPracticeTask(task);
    }
    setPracticeDuration(duration);
    setStartedAt(getLocalISOString());
    setView('simulator');
  };

  const handleFinishExam = async (result: ExamResult) => {
    let finalResult = result;

    if (user) {
      try {
        const { data, error } = await saveSubmissionToSupabase(
          user.id,
          result,
          startedAt || getLocalISOString(new Date(Date.now() - (result.timeUsedSeconds || 0) * 1000)),
          user.email || undefined
        );
        if (data?.id) {
          finalResult = {
            ...result,
            id: data.id
          };
        }
      } catch (err) {
        console.error('Error saving submission to Supabase:', err);
      }
    }

    setStartedAt('');
    const savedLocal = saveSubmission(finalResult);
    setExamResult(savedLocal);
    try {
      setSubmissionsCount(getStoredSubmissions().length);
    } catch {}

    // Trigger Admin Notification for monitored users
    try {
      const candidateEmail = user?.email || localStorage.getItem('tcf_demo_user') || 'utilisateur@tcf.local';
      await Promise.race([
        sendSubmissionNotification(candidateEmail, finalResult),
        new Promise((resolve) => setTimeout(resolve, 5000))
      ]);
    } catch (notifErr) {
      console.warn('Notification execution caught error:', notifErr);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setView('results');
  };

  const handleViewPastSubmission = (result: ExamResult) => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setExamResult(result);
    setView('results');
  };

  const handleNavigateSubmissions = (tab: 'exams' | 'mistakes' = 'exams') => {
    if (!user || !isEmailVerified) {
      setLoginModalBanner({
        title: language === 'en' ? 'Sign in to access Submissions' : "Connexion requise pour vos soumissions",
        subtitle: language === 'en'
          ? 'Sign in to review your past exam papers and saved mistakes.'
          : "Connectez-vous pour consulter vos épreuves passées et vos erreurs enregistrées."
      });
      setShowLoginModal(true);
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setSubmissionsTab(tab);
    setDashboardTab(tab === 'mistakes' ? 'mistakes' : 'submissions');
    setView('submissions');
  };

  const handleNavigateToMistakes = () => {
    handleNavigateSubmissions('mistakes');
  };

  const handleRetakeCombination = (combo: ExamCombination, year: string, month: string) => {
    const storedMistakes = getStoredMistakes();
    if (storedMistakes && storedMistakes.length > 0) {
      setRetakePendingCombo({ combo, year, month });
      setShowRetakeMistakesModal(true);
    } else {
      handleStartExam(combo, year, month, false, 'task1', 60);
    }
  };

  const handleGoHome = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setView('home');
    setActiveCombo(null);
    setExamResult(null);
    setStartedAt('');
    setIsPracticeMode(false);
  };

  const handleSignOut = async () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setInspectedUser(null);
    try {
      localStorage.removeItem('tcf_admin_logged_in');
      localStorage.removeItem('tcf_admin_user_email');
      localStorage.removeItem('tcf_local_user_email');
      localStorage.removeItem('tcf_demo_user');
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('sb-') || key.includes('supabase.auth.token'))) {
          localStorage.removeItem(key);
        }
      }
    } catch {}
    await signOut();
  };

  // Determine layout subtitle and combinationTitle
  const getLayoutSubtitle = () => {
    if (view === 'home') {
      return undefined;
    }
    if (view === 'dashboard') {
      if (inspectedUser) {
        return `${t('Aperçu du profil candidat :')} ${inspectedUser.displayName || inspectedUser.email}`;
      }
      if (isAdmin && dashboardTab === 'admin') {
        return t("Espace Administrateur : Répertoire des candidats, suivi des devoirs et alertes.");
      }
      return isAdmin ? t("Espace Administrateur avec gestion des alertes.") : t("Bienvenue sur votre tableau de bord personnel.");
    }
    if (view === 'submissions') {
      return submissionsTab === 'mistakes'
        ? (language === 'en' ? "Your categorized mistake bank with targeted revision tips." : "Votre banque d'erreurs répertoriées avec conseils de révision.")
        : (language === 'en' ? "Complete history of all your past exams and writing submissions." : "Historique complet de vos examens et suivi de vos rédactions.");
    }
    if (view === 'simulator') {
      return isPracticeMode ? t("Entraînement chronométré") : t("Examen en cours (60 minutes)");
    }
    if (view === 'results') {
      return examResult?.isPracticeMode ? t("Compte-rendu d'entraînement") : t("Compte-rendu de votre session d'examen");
    }
    if (view === 'feedback') {
      return t("Vos retours, suggestions et messages de remerciements");
    }
    return undefined;
  };

  const getLayoutComboTitle = () => {
    if (view === 'simulator' && activeCombo) {
      return `${t('Combinaison')} ${activeCombo.combinationNumber} — ${t(activeMonth)} ${activeYear}`;
    }
    if (view === 'results' && examResult) {
      const comboNum = examResult.combination?.combinationNumber || examResult.combination?.combination;
      return `${t('Combinaison')} ${comboNum} — ${t(examResult.month)} ${examResult.year}`;
    }
    return undefined;
  };

  const handleNavigateDashboard = () => {
    if (!user || !isEmailVerified) {
      setLoginModalBanner({
        title: language === 'en' ? 'Sign in to access Dashboard' : "Connexion requise pour le Tableau de bord",
        subtitle: language === 'en'
          ? 'Sign in to view your candidate analytics, CEFR target goals, and score progress.'
          : "Connectez-vous pour voir vos statistiques, vos objectifs CECRL et votre progression."
      });
      setShowLoginModal(true);
      return;
    }
    if (isAdmin) {
      setDashboardTab('admin');
    } else {
      setDashboardTab('submissions');
    }
    setView('dashboard');
  };

  return (
    <AppLayout
      currentView={view as any}
      subtitle={getLayoutSubtitle()}
      combinationTitle={getLayoutComboTitle()}
      onNavigateHome={handleGoHome}
      onNavigateDashboard={handleNavigateDashboard}
      onNavigateSubmissions={handleNavigateSubmissions}
      submissionsTab={submissionsTab}
      onNavigateMistakes={handleNavigateToMistakes}
      mistakesCount={user ? mistakesCount : 0}
      isMistakesTabActive={view === 'dashboard' && dashboardTab === 'mistakes'}
      onNavigateFeedback={() => setView('feedback')}
      onNavigatePricing={() => setView('pricing')}
      onStartNewExam={handleGoHome}
      onSignOut={handleSignOut}
      onLoginClick={() => {
        setLoginModalBanner(null);
        setShowLoginModal(true);
      }}
      submissionsCount={user ? submissionsCount : 0}
      onNavigateAdmin={() => {
        if (!user || !isAdmin) {
          setShowLoginModal(true);
          return;
        }
        setInspectedUser(null);
        setDashboardTab('admin');
        setView('dashboard');
      }}
      isAdminTabActive={view === 'dashboard' && dashboardTab === 'admin' && !inspectedUser}
      inspectedUser={inspectedUser}
      onClearInspectedUser={() => {
        setInspectedUser(null);
        setDashboardTab('admin');
        setView('dashboard');
      }}
    >
      {view === 'home' && (
        <Home
          hideHeader
          onStartExam={handleStartExam}
          onViewSubmission={handleViewPastSubmission}
          onLoginClick={() => {
            setLoginModalBanner(null);
            setShowLoginModal(true);
          }}
          onDashboardClick={handleNavigateDashboard}
          onNavigateToMistakes={handleNavigateToMistakes}
          onFeedbackClick={() => setView('feedback')}
          onLogoutClick={handleSignOut}
          userEmail={user?.email}
        />
      )}

      {view === 'dashboard' && (
        <Dashboard
          initialTab={dashboardTab}
          onTabChange={(tab) => setDashboardTab(tab)}
          onStartNewExam={handleGoHome}
          onViewSubmission={handleViewPastSubmission}
          onRetakeCombination={handleRetakeCombination}
          onHomeClick={handleGoHome}
          onFeedbackClick={() => setView('feedback')}
          onNavigateToSubmissions={handleNavigateSubmissions}
          onImpersonate={(cand) => {
            setInspectedUser(cand);
            setDashboardTab('submissions');
            setView('dashboard');
          }}
          inspectedUser={inspectedUser}
        />
      )}

      {view === 'submissions' && (
        <MySubmissions
          initialTab={submissionsTab}
          onStartNewExam={handleGoHome}
          onViewSubmission={handleViewPastSubmission}
          onRetakeCombination={handleRetakeCombination}
          onHomeClick={handleGoHome}
          inspectedUser={inspectedUser}
        />
      )}

      {view === 'pricing' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleGoHome}
              className="px-4 py-2 rounded-xl bg-[#e8edf5] border border-white/80 shadow-[3px_3px_8px_#c2cee0,-3px_-3px_8px_#ffffff] text-slate-700 hover:text-indigo-700 text-xs font-bold cursor-pointer transition-all"
            >
              ← {t("Retour à l'accueil")}
            </button>
          </div>
          {!isPricingLive ? (
            <div className="max-w-xl mx-auto rounded-3xl bg-[#e8edf5] border border-white/80 shadow-[8px_8px_20px_#c2cee0,-8px_-8px_20px_#ffffff] p-8 sm:p-10 text-center space-y-4">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700">
                {language === 'en' ? 'COMING SOON' : 'BIENTÔT DISPONIBLE'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800">
                {language === 'en' ? 'Pro Subscriptions Launch Tonight!' : 'Lancement des abonnements Pro ce soir !'}
              </h2>
              <p className="text-sm text-slate-600">
                {language === 'en'
                  ? 'Unlock unlimited AI evaluations and full TCF Canada writing passes starting at 12:00 AM EST (Jan 1).'
                  : 'Débloquez les évaluations IA illimitées dès minuit (1er janvier, 00h00 EST).'}
              </p>
              <div className="py-4">
                <div className="inline-block px-6 py-3 rounded-2xl bg-[#e8edf5] shadow-[inset_4px_4px_10px_#c2cee0,inset_-4px_-4px_10px_#ffffff] font-mono text-3xl sm:text-4xl font-extrabold text-indigo-700 tracking-widest">
                  {formatCountdown(LAUNCH_UTC_MS - nowMs)}
                </div>
              </div>
            </div>
          ) : (
          <PricingSection
            onRequireAuth={() => {
              setLoginModalBanner({
                title: language === 'en' ? 'Sign in to continue' : 'Connectez-vous pour continuer',
                subtitle: language === 'en'
                  ? 'Sign in or create a free account to activate your study pass.'
                  : 'Connectez-vous ou créez un compte gratuit pour activer votre forfait.'
              });
              setShowLoginModal(true);
            }}
          />
          )}
        </div>
      )}

      {/* Retake Combination Mistakes Check Modal */}
      {showRetakeMistakesModal && retakePendingCombo && (
        <MistakesRevisionModal
          isOpen={showRetakeMistakesModal}
          mistakes={getStoredMistakes()}
          trainingModeLabel={t('Examen complet (60 minutes)')}
          combinationLabel={`${t('Combinaison')} ${retakePendingCombo.combo.combinationNumber || (retakePendingCombo.combo as any)?.combination || 1} (${t(retakePendingCombo.month)} ${retakePendingCombo.year})`}
          onConfirmStart={() => {
            setShowRetakeMistakesModal(false);
            handleStartExam(retakePendingCombo.combo, retakePendingCombo.year, retakePendingCombo.month, false, 'task1', 60);
            setRetakePendingCombo(null);
          }}
          onGoToMistakes={() => {
            setShowRetakeMistakesModal(false);
            setRetakePendingCombo(null);
            handleNavigateToMistakes();
          }}
          onCancel={() => {
            setShowRetakeMistakesModal(false);
            setRetakePendingCombo(null);
          }}
        />
      )}

      {view === 'simulator' && activeCombo && (
        <Simulator
          hideHeader
          combination={activeCombo}
          year={activeYear}
          month={activeMonth}
          isPracticeMode={isPracticeMode}
          practiceTask={practiceTasks.join(',')}
          practiceTasks={practiceTasks}
          durationMinutes={practiceDuration}
          onFinishExam={handleFinishExam}
          onCancelExam={handleGoHome}
        />
      )}

      {view === 'results' && examResult && (
        <Results
          hideHeader
          result={examResult}
          onHomeClick={handleGoHome}
          onDashboardClick={() => {
            if (isAdmin) {
              setDashboardTab('admin');
            } else {
              setDashboardTab('submissions');
            }
            setView('dashboard');
          }}
          onNavigateToMistakes={handleNavigateToMistakes}
          onFeedbackClick={() => setView('feedback')}
        />
      )}

      {view === 'feedback' && (
        <Feedback
          hideHeader
          onHomeClick={handleGoHome}
          userEmail={user?.email}
        />
      )}

      {view === '404' && (
        <div className="relative flex flex-col w-full justify-center min-h-[70vh] p-4 sm:p-8">
          <div className="relative max-w-4xl mx-auto w-full">
            <Illustration className="absolute inset-0 w-full h-[50vh] opacity-[0.05] text-slate-800 pointer-events-none" />
            <NotFound
              title={language === 'en' ? "Page not found" : "Page introuvable"}
              description={language === 'en' ? "Lost, this page is. In another system, it may be." : "Cette page semble introuvable ou a été déplacée dans le système."}
              onTakeHome={handleGoHome}
              onGoBack={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  window.history.back();
                } else {
                  handleGoHome();
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Guest Login/Signup Required Popup Modal */}
      {showLoginModal && (
        <Login
          isModal
          onClose={() => {
            setShowLoginModal(false);
            setPendingExamToStart(null);
          }}
          titleBanner={loginModalBanner?.title}
          subtitleBanner={loginModalBanner?.subtitle}
          onSuccess={handleAuthSuccess}
          onFeedbackClick={() => {
            setShowLoginModal(false);
            setView('feedback');
          }}
        />
      )}
    </AppLayout>
  );
};

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MainRouter />
      </AuthProvider>
    </LanguageProvider>
  );
};
