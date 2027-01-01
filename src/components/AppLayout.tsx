import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useEntitlements } from '../hooks/useEntitlements';
import { UserProfileModal } from './UserProfileModal';
import { DeviceRecommendationModal } from './DeviceRecommendationModal';
import {
  Home,
  BarChart3,
  BookOpen,
  AlertCircle,
  FileEdit,
  Shield,
  User,
  LogOut,
  LogIn,
  MessageSquare,
  ChevronsRight,
  ChevronDown,
  Menu,
  X,
  LucideIcon,
  ClipboardList,
  Sparkles
} from 'lucide-react';

export type AppView = 'home' | 'dashboard' | 'simulator' | 'results' | 'feedback' | 'submissions' | 'pricing' | '404';

interface AppLayoutProps {
  currentView: AppView;
  title?: string;
  subtitle?: string;
  combinationTitle?: string;
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
  onNavigateSubmissions?: (tab?: 'exams' | 'mistakes') => void;
  submissionsTab?: 'exams' | 'mistakes';
  onNavigateMistakes?: () => void;
  mistakesCount?: number;
  isMistakesTabActive?: boolean;
  onNavigateFeedback: () => void;
  onNavigatePricing?: () => void;
  onStartNewExam?: () => void;
  onSignOut: () => void;
  onLoginClick?: () => void;
  submissionsCount?: number;
  onNavigateAdmin?: () => void;
  isAdminTabActive?: boolean;
  inspectedUser?: { id?: string; email: string; displayName?: string } | null;
  onClearInspectedUser?: () => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  currentView,
  title,
  subtitle,
  combinationTitle,
  onNavigateHome,
  onNavigateDashboard,
  onNavigateSubmissions,
  submissionsTab,
  onNavigateMistakes,
  mistakesCount,
  isMistakesTabActive,
  onNavigateFeedback,
  onNavigatePricing,
  onStartNewExam,
  onSignOut,
  onLoginClick,
  submissionsCount = 0,
  onNavigateAdmin,
  isAdminTabActive = false,
  inspectedUser = null,
  onClearInspectedUser,
  children
}) => {
  const { user, userName, isAdmin } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const { isPro, daysRemaining, freeEvaluationsRemaining, planTier, proExpiresAt } = useEntitlements();
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState<boolean>(false);
  const [dismissedExpiryNotice, setDismissedExpiryNotice] = useState<boolean>(false);
  const [checkoutSuccessPlan, setCheckoutSuccessPlan] = useState<string | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('checkout') === 'success') {
          return params.get('plan') || 'pro';
        }
      }
    } catch {}
    return null;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Persist sidebar locked open state
  const [sidebarLockedOpen, setSidebarLockedOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (currentView === 'simulator') return false;
    const saved = localStorage.getItem('tcf_sidebar_open');
    if (saved !== null) return saved === 'true';
    return window.innerWidth >= 1024;
  });
  const sidebarOpen = sidebarLockedOpen;

  useEffect(() => {
    localStorage.setItem('tcf_sidebar_open', String(sidebarLockedOpen));
  }, [sidebarLockedOpen]);

  // Ensure day theme only: clear any previous dark mode settings
  useEffect(() => {
    try {
      localStorage.removeItem('tcf_dark_mode');
      document.documentElement.classList.remove('dark');
    } catch {}
  }, []);

  // Keep Neumorphism UI theme active
  useEffect(() => {
    document.documentElement.classList.add('theme-neumorphism', 'neu-theme');
  }, []);

  const displayName = user
    ? (userName || (user?.email ? user.email.split('@')[0] : 'Étudiant'))
    : t('Invité (Non connecté)');

  // Navigation guard if in simulator
  const handleNav = (action: () => void) => {
    if (currentView === 'simulator') {
      const confirmLeave = window.confirm(
        t("Un examen est en cours. Êtes-vous sûr de vouloir quitter ? Vos réponses non soumises seront perdues.")
      );
      if (!confirmLeave) return;
    }
    action();
  };

  // Determine page title if not provided
  const resolvedTitle = title || (() => {
    switch (currentView) {
      case 'home':
        return t('Sélecteur d\'Examens');
      case 'dashboard':
        return t('Tableau de bord');
      case 'submissions':
        return language === 'en' ? 'My Submissions' : 'Mes Soumissions';
      case 'simulator':
        return t('Simulateur TCF Canada');
      case 'results':
        return t('Résultats de l\'épreuve');
      case 'feedback':
        return t('Feedback & Remerciements');
      default:
        return 'TCF Canada';
    }
  })();

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-900 overflow-hidden">
      {/* Collapsible Sidebar (Desktop) - Animated with Framer Motion */}
      <motion.nav
        className="hidden lg:flex h-screen shrink-0 border-r border-slate-200 bg-white p-2 shadow-xs flex-col justify-between z-30 select-none overflow-hidden"
        animate={{
          width: sidebarOpen ? 256 : 64,
        }}
        transition={{
          duration: 0.2,
          ease: "easeInOut",
        }}
      >
          <div>
            {/* Title / User Brand Section */}
            <div className="mb-4 border-b border-slate-200 pb-3">
              <div
                onClick={() => (user ? setShowProfileModal(true) : (onLoginClick && onLoginClick()))}
                className={`flex cursor-pointer items-center rounded-xl transition-colors hover:bg-slate-100 ${
                  sidebarOpen ? 'p-2 justify-between' : 'py-1 px-0 justify-center'
                }`}
                title={user ? t('Mon Profil') : t('Se connecter')}
              >
                <div className={`flex items-center ${sidebarOpen ? 'gap-3 min-w-0' : 'justify-center w-full'}`}>
                  <div className="grid size-10 shrink-0 place-content-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-sm shadow-xs mx-auto">
                    {user ? (isAdmin ? '👑' : displayName.charAt(0).toUpperCase()) : '👤'}
                  </div>
                  <motion.div
                    animate={{
                      display: sidebarOpen ? "block" : "none",
                      opacity: sidebarOpen ? 1 : 0,
                    }}
                    transition={{ duration: 0.15 }}
                    className="min-w-0 truncate"
                  >
                    <span className="block text-sm font-bold text-slate-800 truncate">
                      {t(displayName)}
                    </span>
                    <span className="block text-xs text-slate-500 truncate">
                      {user ? (isAdmin ? t('👑 Administrateur') : t('Candidat TCF')) : t('Se connecter →')}
                    </span>
                  </motion.div>
                </div>
                {sidebarOpen && (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </div>
            </div>

            {/* Main Navigation Items */}
            <div className="space-y-1 mb-6">
              <SidebarOption
                Icon={BarChart3}
                title={t('Tableau de bord')}
                isSelected={currentView === 'dashboard' && !isAdminTabActive && !isMistakesTabActive}
                onClick={() => handleNav(onNavigateDashboard)}
                open={sidebarOpen}
              />
              <SidebarOption
                Icon={BookOpen}
                title={t('Sélecteur d\'Examens')}
                isSelected={currentView === 'home'}
                onClick={() => handleNav(onNavigateHome)}
                open={sidebarOpen}
              />
              <SidebarOption
                Icon={ClipboardList}
                title={language === 'en' ? 'My Submissions' : 'Mes Soumissions'}
                isSelected={currentView === 'submissions' && submissionsTab !== 'mistakes'}
                onClick={() => handleNav(() => (onNavigateSubmissions ? onNavigateSubmissions('exams') : onNavigateDashboard()))}
                open={sidebarOpen}
                badge={user && submissionsCount > 0 ? String(submissionsCount) : undefined}
              />
              <SidebarOption
                Icon={AlertCircle}
                title={language === 'en' ? 'My Mistakes' : 'Mes Fautes'}
                isSelected={(currentView === 'dashboard' && isMistakesTabActive) || (currentView === 'submissions' && submissionsTab === 'mistakes')}
                onClick={() => handleNav(() => (onNavigateSubmissions ? onNavigateSubmissions('mistakes') : (onNavigateMistakes ? onNavigateMistakes() : onNavigateDashboard())))}
                open={sidebarOpen}
                badge={user && mistakesCount && mistakesCount > 0 ? String(mistakesCount) : undefined}
              />
              {isAdmin && (
                <SidebarOption
                  Icon={Shield}
                  title={t('Administration')}
                  isSelected={isAdminTabActive}
                  onClick={() => handleNav(onNavigateAdmin || onNavigateDashboard)}
                  open={sidebarOpen}
                  badge="👑"
                />
              )}
            </div>

            {/* Account & Tools Section */}
            <div className="border-t border-slate-200 pt-3 space-y-1">
              <motion.div
                animate={{
                  display: sidebarOpen ? "block" : "none",
                  opacity: sidebarOpen ? 1 : 0,
                }}
                transition={{ duration: 0.15 }}
                className="px-3 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider"
              >
                {t('Compte & Aide')}
              </motion.div>
              {user ? (
                <>
                  <SidebarOption
                    Icon={User}
                    title={t('Mon Profil')}
                    isSelected={false}
                    onClick={() => setShowProfileModal(true)}
                    open={sidebarOpen}
                  />
                  {onNavigatePricing && (
                    <SidebarOption
                      Icon={Sparkles}
                      title={language === 'en' ? 'Subscription' : 'Forfaits'}
                      isSelected={currentView === 'pricing'}
                      onClick={() => handleNav(onNavigatePricing)}
                      open={sidebarOpen}
                    />
                  )}
                  <SidebarOption
                    Icon={MessageSquare}
                    title={t('Feedback')}
                    isSelected={currentView === 'feedback'}
                    onClick={() => handleNav(onNavigateFeedback)}
                    open={sidebarOpen}
                  />
                  <SidebarOption
                    Icon={LogOut}
                    title={t('Déconnexion')}
                    isSelected={false}
                    onClick={onSignOut}
                    open={sidebarOpen}
                    isDestructive
                  />
                </>
              ) : (
                <>
                  <SidebarOption
                    Icon={LogIn}
                    title={t('Se connecter')}
                    isSelected={false}
                    onClick={() => (onLoginClick ? onLoginClick() : onNavigateHome())}
                    open={sidebarOpen}
                  />
                  {onNavigatePricing && (
                    <SidebarOption
                      Icon={Sparkles}
                      title={language === 'en' ? 'Subscription' : 'Forfaits'}
                      isSelected={currentView === 'pricing'}
                      onClick={() => handleNav(onNavigatePricing)}
                      open={sidebarOpen}
                    />
                  )}
                  <SidebarOption
                    Icon={MessageSquare}
                    title={t('Feedback')}
                    isSelected={currentView === 'feedback'}
                    onClick={() => handleNav(onNavigateFeedback)}
                    open={sidebarOpen}
                  />
                </>
              )}
            </div>
          </div>

          {/* Toggle Expand / Collapse button */}
          <div className="border-t border-slate-200 pt-2">
            <button
              type="button"
              onClick={() => setSidebarLockedOpen(!sidebarLockedOpen)}
              className="flex w-full items-center p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer group/toggle"
              title={sidebarLockedOpen ? t('Réduire le menu') : t('Agrandir le menu')}
            >
              <div className="grid size-8 place-content-center shrink-0">
                <ChevronsRight
                  className={`h-4 w-4 transition-transform duration-300 ${
                    sidebarOpen ? "rotate-180" : ""
                  }`}
                />
              </div>
              {sidebarOpen && (
                <span className="text-xs font-semibold ml-2 whitespace-pre">
                  {t('Réduire le menu')}
                </span>
              )}
            </button>
          </div>
        </motion.nav>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
          {/* Top Bar */}
          <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between shadow-2xs">
            <div className="min-w-0 pr-2 sm:pr-4 flex items-center gap-2">
              {/* Mobile Hamburger Menu Toggle */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer shrink-0"
                aria-label={t('Menu')}
                title={t('Ouvrir le menu')}
              >
                <Menu className="w-5 h-5 text-slate-700" />
              </button>

              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <div role="heading" aria-level={2} className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5 truncate">
                  <picture>
                    <source srcSet="./logo-icon.webp" type="image/webp" />
                    <img
                      src="./logo-icon.png"
                      alt="TCF Canada Expression Écrite Logo"
                      width="40"
                      height="40"
                      className="w-8 h-8 sm:w-10 sm:h-10 object-contain shrink-0 drop-shadow-2xs select-none"
                    />
                  </picture>
                  <span className="truncate">{resolvedTitle}</span>
                </div>
                {isAdmin && (
                  <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[9px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                    {t('👑 Admin')}
                  </span>
                )}
                {combinationTitle && (
                  <span className="text-[10px] sm:text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-1.5 sm:px-2 py-0.5 rounded truncate max-w-[140px] sm:max-w-none">
                    {t(combinationTitle)}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {t(subtitle)}
                </p>
              )}
            </div>

            {/* Right-side utilities */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Entitlement Status Pill */}
              {user && onNavigatePricing && (
                <button
                  type="button"
                  onClick={() => setShowSubscriptionModal(true)}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    isPro
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : freeEvaluationsRemaining > 0
                      ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  }`}
                  title={language === 'en' ? 'View study passes' : 'Voir les forfaits'}
                >
                  {isPro
                    ? `Pro Pass (${daysRemaining} ${language === 'en' ? 'days left' : 'j restants'})`
                    : `${freeEvaluationsRemaining} / 5 ${language === 'en' ? 'free evaluations left' : 'évals gratuites'}`}
                </button>
              )}

              {/* Language Switcher */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLanguage('fr')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    language === 'fr'
                      ? 'bg-white text-blue-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Passer en français"
                >
                  FR
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    language === 'en'
                      ? 'bg-white text-blue-700 shadow-2xs font-extrabold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Switch to English"
                >
                  EN
                </button>
              </div>

              {/* Quick Profile / CTA */}
              {onStartNewExam && currentView !== 'home' && currentView !== 'simulator' && (
                <button
                  type="button"
                  onClick={() => handleNav(onStartNewExam)}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shadow-2xs cursor-pointer"
                >
                  <span>+</span>
                  <span>{t('Nouvel examen')}</span>
                </button>
              )}

              {/* Direct Login or Logout Button in Header: show Log out ONLY when user is logged in */}
              {user && currentView !== 'simulator' ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-600 font-bold text-xs transition-colors shadow-2xs cursor-pointer shrink-0"
                  title={t('Déconnexion')}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t('Déconnexion')}</span>
                </button>
              ) : !user && onLoginClick && currentView !== 'simulator' ? (
                <button
                  type="button"
                  onClick={onLoginClick}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-bold text-xs transition-colors shadow-2xs cursor-pointer shrink-0"
                  title={t('Se connecter')}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{t('Se connecter')}</span>
                </button>
              ) : null}
            </div>
          </header>

          {/* Admin Inspection Mode Top Banner */}
          {inspectedUser && (
            <div className="bg-gradient-to-r from-amber-500/15 via-blue-500/15 to-indigo-500/15 border-b border-amber-300/60 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs backdrop-blur-md sticky top-[57px] sm:top-[65px] z-15 shadow-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
                <div className="truncate">
                  <span className="font-extrabold text-amber-900 mr-1.5">👑 {t('Mode Inspection Administrateur')} :</span>
                  <span className="font-bold text-slate-900">{inspectedUser.displayName || inspectedUser.email}</span>
                  <span className="text-slate-500 ml-1.5 font-mono text-[11px] truncate">({inspectedUser.email})</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onNavigateAdmin && (
                  <button
                    type="button"
                    onClick={onNavigateAdmin}
                    className="px-3 py-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-200 shadow-2xs transition-colors cursor-pointer"
                  >
                    {t('Changer de Candidat')}
                  </button>
                )}
                {onClearInspectedUser && (
                  <button
                    type="button"
                    onClick={onClearInspectedUser}
                    className="px-3 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                  >
                    ✕ {t('Quitter')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Children View Content */}
          <main className={`flex-1 min-w-0 ${currentView === 'simulator' ? 'h-full overflow-hidden' : 'pb-24 lg:pb-16'}`}>
            {isPro && !isAdmin && daysRemaining !== null && daysRemaining <= 7 && !dismissedExpiryNotice && (
              <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
                <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
                  <span>
                    ⚠️{" "}
                    {language === 'en'
                      ? `Your Pro Pass expires in ${daysRemaining} day(s) (${proExpiresAt ? new Date(proExpiresAt).toLocaleDateString() : ''}). Renew now to keep unlimited AI evaluations and Mistake Bank access.`
                      : `Votre forfait Pro expire dans ${daysRemaining} jour(s) (${proExpiresAt ? new Date(proExpiresAt).toLocaleDateString() : ''}). Renouvelez maintenant pour conserver l'accès illimité.`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (onNavigatePricing) handleNav(onNavigatePricing);
                        else window.location.hash = '#pricing';
                      }}
                      className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-xs shadow-xs cursor-pointer"
                    >
                      {language === 'en' ? 'Renew Pass' : 'Renouveler'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissedExpiryNotice(true)}
                      className="p-1 text-amber-700 hover:text-amber-950 cursor-pointer"
                      aria-label="Dismiss"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {children}
          </main>
        </div>

      {/* Mobile Slide-Over Drawer - Animated with Framer Motion */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />

            {/* Drawer Menu */}
            <motion.div
              initial={{ x: "-100%", opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "-100%", opacity: 0 }}
              transition={{
                duration: 0.3,
                ease: "easeInOut",
              }}
              className="relative w-72 max-w-[82vw] bg-white h-full shadow-2xl flex flex-col justify-between p-4 z-10 select-none border-r border-slate-200"
            >
              <div>
                {/* Drawer User Header */}
                <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-200">
                  <div
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setShowProfileModal(true);
                    }}
                    className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                  >
                    <div className="grid size-10 shrink-0 place-content-center rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-sm shadow-xs">
                      {isAdmin ? '👑' : displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 truncate">
                      <span className="block text-sm font-bold text-slate-800 truncate">
                        {t(displayName)}
                      </span>
                      <span className="block text-[11px] text-slate-500 truncate">
                        {isAdmin ? t('👑 Administrateur') : t('Candidat TCF')}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title={t('Fermer')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Main Nav Items */}
                <div className="space-y-1 mb-6">
                  <SidebarOption
                    Icon={BarChart3}
                    title={t('Tableau de bord')}
                    isSelected={currentView === 'dashboard' && !isAdminTabActive && !isMistakesTabActive}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNav(onNavigateDashboard);
                    }}
                    open={true}
                  />
                  <SidebarOption
                    Icon={BookOpen}
                    title={t('Sélecteur d\'Examens')}
                    isSelected={currentView === 'home'}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNav(onNavigateHome);
                    }}
                    open={true}
                  />
                  <SidebarOption
                    Icon={ClipboardList}
                    title={language === 'en' ? 'My Submissions' : 'Mes Soumissions'}
                    isSelected={currentView === 'submissions' && submissionsTab !== 'mistakes'}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNav(() => (onNavigateSubmissions ? onNavigateSubmissions('exams') : onNavigateDashboard()));
                    }}
                    open={true}
                    badge={user && submissionsCount > 0 ? String(submissionsCount) : undefined}
                  />
                  <SidebarOption
                    Icon={AlertCircle}
                    title={language === 'en' ? 'My Mistakes' : 'Mes Fautes'}
                    isSelected={(currentView === 'dashboard' && isMistakesTabActive) || (currentView === 'submissions' && submissionsTab === 'mistakes')}
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleNav(() => (onNavigateSubmissions ? onNavigateSubmissions('mistakes') : (onNavigateMistakes ? onNavigateMistakes() : onNavigateDashboard())));
                    }}
                    open={true}
                    badge={user && mistakesCount && mistakesCount > 0 ? String(mistakesCount) : undefined}
                  />
                  {isAdmin && (
                    <SidebarOption
                      Icon={Shield}
                      title={t('Administration')}
                      isSelected={isAdminTabActive}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleNav(onNavigateAdmin || onNavigateDashboard);
                      }}
                      open={true}
                      badge="👑"
                    />
                  )}
                </div>

                {/* Account & Tools Section */}
                <div className="border-t border-slate-200 pt-3 space-y-1">
                  <div className="px-3 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    {t('Compte & Aide')}
                  </div>
                  {user ? (
                    <>
                      <SidebarOption
                        Icon={User}
                        title={t('Mon Profil')}
                        isSelected={false}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setShowProfileModal(true);
                        }}
                        open={true}
                      />
                      <SidebarOption
                        Icon={MessageSquare}
                        title={t('Feedback')}
                        isSelected={currentView === 'feedback'}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleNav(onNavigateFeedback);
                        }}
                        open={true}
                      />
                      <SidebarOption
                        Icon={LogOut}
                        title={t('Déconnexion')}
                        isSelected={false}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleNav(onSignOut);
                        }}
                        open={true}
                        isDestructive
                      />
                    </>
                  ) : (
                    <>
                      <SidebarOption
                        Icon={LogIn}
                        title={t('Se connecter')}
                        isSelected={false}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          if (onLoginClick) onLoginClick();
                        }}
                        open={true}
                      />
                      <SidebarOption
                        Icon={MessageSquare}
                        title={t('Feedback')}
                        isSelected={currentView === 'feedback'}
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleNav(onNavigateFeedback);
                        }}
                        open={true}
                      />
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Navigation Bar (Hidden in Simulator to prioritize writing space) */}
      {currentView !== 'simulator' && (
        <nav className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-1.5 flex items-center justify-around shadow-lg pb-[max(0.375rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => handleNav(onNavigateDashboard)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
              currentView === 'dashboard'
                ? 'text-blue-600'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-5 h-5 mb-0.5" />
            <span>{t('Dashboard')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav(onNavigateHome)}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
              currentView === 'home'
                ? 'text-blue-600'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-5 h-5 mb-0.5" />
            <span>{t('Examens')}</span>
          </button>

          {onStartNewExam && (
            <button
              type="button"
              onClick={() => handleNav(onStartNewExam)}
              className="flex flex-col items-center justify-center -mt-4 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white p-2.5 rounded-full shadow-md active:scale-95 transition-transform cursor-pointer"
              title={t('Commencer un examen')}
            >
              <span className="text-xl leading-none font-bold">+</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <User className="w-5 h-5 mb-0.5" />
            <span>{t('Profil')}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-lg text-[10px] font-bold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>{t('Menu')}</span>
          </button>
        </nav>
      )}

      {/* User Profile Modal */}
      <UserProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        onSignOut={onSignOut}
      />

      {/* Subscription Account Details Modal */}
      {showSubscriptionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
          onClick={() => setShowSubscriptionModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-[#e8edf5] p-6 text-slate-800 shadow-[10px_10px_28px_#b8c6db,-10px_-10px_28px_#ffffff] border border-white/80 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-black text-slate-900">
                  {language === 'en' ? 'Subscription & Pass Details' : 'Détails de votre forfait'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSubscriptionModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPro && (
              <div className="flex justify-center">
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
                  alt="Active Pro Pass Badge"
                  className="w-28 h-28 rounded-2xl object-cover shadow-[4px_4px_12px_#c2cee0,-4px_-4px_12px_#ffffff] border border-white/80"
                />
              </div>
            )}

            <div className="rounded-2xl bg-[#e8edf5] p-4 shadow-[inset_2px_2px_6px_#c2cee0,inset_-2px_-2px_6px_#ffffff] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {language === 'en' ? 'Current Plan' : 'Forfait actuel'}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                  isPro ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                }`}>
                  {isAdmin
                    ? 'Admin Unlimited'
                    : isPro
                    ? 'PRO PASS'
                    : 'Free Tier'}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-700">
                {isAdmin
                  ? (language === 'en' ? 'Unlimited Pro access (Admin)' : 'Accès Pro illimité (Admin)')
                  : isPro && proExpiresAt
                  ? `${language === 'en' ? 'Expires on' : 'Expire le'} ${new Date(proExpiresAt).toLocaleDateString()} (${daysRemaining} ${language === 'en' ? 'days left' : 'jours restants'})`
                  : `${freeEvaluationsRemaining} / 5 ${language === 'en' ? 'free AI evaluations remaining' : 'évaluations IA gratuites restantes'}`}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                {language === 'en' ? "What's included:" : 'Inclus dans votre accès :'}
              </p>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {(isPro
                  ? [
                      language === 'en' ? 'Unlimited AI evaluations & NCLC breakdowns' : 'Évaluations IA et scores NCLC illimités',
                      language === 'en' ? 'Live Mistake Bank & mastery tracking' : 'Carnet de fautes et suivi de maîtrise',
                      language === 'en' ? 'Live Analytics Dashboard & full history' : 'Tableau de bord analytique complet',
                      language === 'en' ? 'One-time pass (no auto-renewal)' : 'Forfait sans renouvellement automatique',
                    ]
                  : [
                      language === 'en' ? 'Unlimited 60-min full exam & single-task practice' : 'Simulateur d’examen 60 min illimité',
                      language === 'en' ? '5 free AI evaluations & NCLC scores' : '5 évaluations IA gratuites',
                      language === 'en' ? 'Mistake Bank & Dashboard active for 5 evals' : 'Carnet de fautes actif pour 5 évaluations',
                      language === 'en' ? 'Read-only mode after 5 free evaluations' : 'Mode lecture seule après 5 évaluations',
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubscriptionModal(false)}
                className="px-4 py-2 rounded-xl bg-[#e8edf5] border border-white/80 shadow-[3px_3px_8px_#c2cee0,-3px_-3px_8px_#ffffff] text-xs font-bold text-slate-700 cursor-pointer"
              >
                {language === 'en' ? 'Close' : 'Fermer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubscriptionModal(false);
                  if (onNavigatePricing) {
                    handleNav(onNavigatePricing);
                  } else {
                    window.location.hash = '#pricing';
                  }
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-md cursor-pointer"
              >
                {isPro
                  ? (language === 'en' ? 'View Passes' : 'Voir les forfaits')
                  : (language === 'en' ? 'Upgrade Pass' : 'Passer à Pro')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Device Recommendation Modal (Prompt for laptop/desktop on mobile/tab) */}
      <DeviceRecommendationModal />

      {/* Checkout Success & Congratulations Modal */}
      {checkoutSuccessPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          onClick={() => {
            setCheckoutSuccessPlan(null);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        >
          <div
            className="w-full max-w-md rounded-[24px] bg-[#e8edf5] p-6 text-slate-800 shadow-[10px_10px_28px_#b8c6db,-10px_-10px_28px_#ffffff] border border-white/80 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center space-y-1.5">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-2xl shadow-md">
                🎉
              </div>
              <h3 className="text-lg font-black text-slate-900">
                {language === 'en' ? 'Congratulations! Pass Activated' : 'Félicitations ! Forfait activé'}
              </h3>
              <p className="text-xs text-slate-600">
                {language === 'en'
                  ? 'Thank you for your purchase. Your Pro access is now active!'
                  : 'Merci pour votre achat. Votre accès Pro est maintenant actif !'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#e8edf5] p-4 shadow-[inset_2px_2px_6px_#c2cee0,inset_-2px_-2px_6px_#ffffff] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500 uppercase tracking-wider">
                  {language === 'en' ? 'Added Pass' : 'Forfait ajouté'}
                </span>
                <span className="font-extrabold text-blue-700">
                  {checkoutSuccessPlan === 'pass-1m'
                    ? '1 Month Pass (+30 days)'
                    : checkoutSuccessPlan === 'pass-3m'
                    ? '3 Months Pass (+90 days)'
                    : checkoutSuccessPlan === 'pass-6m'
                    ? '6 Months Pass (+180 days)'
                    : checkoutSuccessPlan === 'pass-1y'
                    ? '1 Year Pass (+365 days)'
                    : 'Pro Pass'}
                </span>
              </div>
              {isPro && proExpiresAt && (
                <div className="flex items-center justify-between pt-1 border-t border-slate-200/70">
                  <span className="font-bold text-slate-500 uppercase tracking-wider">
                    {language === 'en' ? 'Total Access' : 'Accès total'}
                  </span>
                  <span className="font-bold text-emerald-700">
                    {daysRemaining} {language === 'en' ? 'days left' : 'jours restants'} ({new Date(proExpiresAt).toLocaleDateString()})
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setCheckoutSuccessPlan(null);
                window.history.replaceState({}, '', window.location.pathname);
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs sm:text-sm font-bold shadow-md cursor-pointer"
            >
              {language === 'en' ? 'Start Practicing →' : 'Commencer à pratiquer →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface SidebarOptionProps {
  Icon: LucideIcon;
  title: string;
  isSelected?: boolean;
  onClick: () => void;
  open: boolean;
  notifs?: number;
  badge?: string;
  isDestructive?: boolean;
}

const SidebarOption: React.FC<SidebarOptionProps> = ({
  Icon,
  title,
  isSelected = false,
  onClick,
  open,
  notifs,
  badge,
  isDestructive = false
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex h-11 w-full items-center rounded-xl transition-colors cursor-pointer ${
        open ? 'px-2.5 justify-start' : 'justify-center px-0'
      } ${
        isSelected
          ? open
            ? "bg-blue-50 text-blue-700 font-bold shadow-2xs border-l-4 border-blue-600"
            : "bg-blue-100/90 text-blue-700 font-bold shadow-2xs border border-blue-300"
          : isDestructive
          ? "text-red-600 hover:bg-red-50 font-medium"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium"
      }`}
      title={open ? undefined : title}
    >
      <div className={`grid h-full place-content-center shrink-0 ${open ? 'w-8' : 'w-full'}`}>
        <Icon className="h-5 w-5" />
      </div>

      {open && (
        <span className="text-xs truncate whitespace-pre inline-block pr-2">
          {title}
        </span>
      )}

      {notifs !== undefined && open && (
        <span className="ml-auto mr-2 flex h-5 min-w-[20px] px-1 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white font-bold">
          {notifs}
        </span>
      )}

      {badge && open && (
        <span className="ml-auto mr-2 text-xs">
          {badge}
        </span>
      )}
    </button>
  );
};
