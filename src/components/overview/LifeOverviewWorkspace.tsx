import React, { useState } from 'react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useFinanceStore } from '@/stores/financeStore';
import { formatCurrency } from '@/utils/formatters';
import { buildOverviewDashboardData, SectionStatus } from '@/services/overviewAggregator';
import { motion, AnimatePresence } from 'framer-motion';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import {
  CheckCircle2,
  Circle,
  Sparkles,
  Plus,
  X,
  Droplets,
  Dumbbell,
  Flame,
  ArrowRight,
  Check,
  TrendingUp,
  BookOpen,
  ShieldCheck,
  Utensils,
  Activity,
  ChevronDown,
} from 'lucide-react';
import { LifeOSCategory, PriorityLevel } from '@/types/lifeos';
import { CashFlowVisualizationCard } from '@/components/finance/CashFlowVisualizationCard';
import { MonthlyIncomeAllocationCard } from '@/components/finance/MonthlyIncomeAllocationCard';
import { useAuthStore } from '@/stores/authStore';
import { STAGGER_CONTAINER, FADE_SLIDE_UP } from '@/utils/motionPresets';

export const LifeOverviewWorkspace: React.FC = () => {
  const {
    tasks,
    toggleTaskComplete,
    addTask,
    wellness,
    activeBlueprint,
    setIsAiModalOpen,
    setCurrentSection,
    timePeriod,
    setTimePeriod,
    logWater,
    logWorkoutMinutes,
    logCalories,
    workoutSessions,
    mealLogs,
    learningItems,
    learningBooks,
    documents,
    adminChecklists,
    focusSessions,
  } = useLifeOSStore();

  const {
    goals,
    currency,
    getPortfolioSummary,
    assets,
    debts,
    incomes,
    expenses,
    transactions,
  } = useFinanceStore();
  const summary = getPortfolioSummary();

  // Task filtering & creation state
  const [taskFilter, setTaskFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [showDetailedAnalytics, setShowDetailedAnalytics] = useState(false);
  const [dismissedInsightIds, setDismissedInsightIds] = useState<string[]>([]);
  const [isQuickTaskModalOpen, setIsQuickTaskModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const overviewData = React.useMemo(
    () =>
      buildOverviewDashboardData({
        timeframe: timePeriod,
        currency,
        assets,
        debts,
        incomes,
        expenses,
        transactions,
        goals,
        tasks,
        wellness,
        workoutSessions,
        recommendedSessionsPerWeek: activeBlueprint.recommendedSessionsPerWeek || 4,
        mealLogs,
        learningItems,
        learningBooks,
        documents,
        adminChecklists,
        focusSessions,
        dismissedInsightIds,
      }),
    [
      timePeriod,
      currency,
      assets,
      debts,
      incomes,
      expenses,
      transactions,
      goals,
      tasks,
      wellness,
      workoutSessions,
      activeBlueprint.recommendedSessionsPerWeek,
      mealLogs,
      learningItems,
      learningBooks,
      documents,
      adminChecklists,
      focusSessions,
      dismissedInsightIds,
    ]
  );

  const greetingText = React.useMemo(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const todayFormatted = React.useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    []
  );

  // Modal dismiss & back button synchronization hook
  useModalDismiss(isQuickTaskModalOpen, () => setIsQuickTaskModalOpen(false), 'quick-add-task');

  // Quick Task Form Inputs
  const [taskTitle, setTaskTitle] = useState('');
  const [taskTime, setTaskTime] = useState('09:00 AM');
  const [taskCategory, setTaskCategory] = useState<LifeOSCategory>('PRODUCTIVITY');
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('MEDIUM');
  const [taskNotes, setTaskNotes] = useState('');

  // Toast trigger helper
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Filtered task items
  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'PENDING' && t.status === 'COMPLETED') return false;
    if (taskFilter === 'COMPLETED' && t.status !== 'COMPLETED') return false;
    if (selectedCategory !== 'ALL' && t.category !== selectedCategory) return false;
    return true;
  });

  // Adult BMI calculation: Weight (kg) / [Height (m)]^2
  const hasBodyMetrics = wellness.heightCm > 0 && wellness.weightKg > 0;
  const heightM = hasBodyMetrics ? wellness.heightCm / 100 : 0;
  const bmi = hasBodyMetrics ? Math.round((wellness.weightKg / (heightM * heightM)) * 10) / 10 : 0;
  const bmiCategory = !hasBodyMetrics
    ? { label: 'Not Set', color: 'text-slate-600 bg-slate-50 border-slate-200' }
    : bmi < 18.5
    ? { label: 'Underweight', color: 'text-amber-700 bg-amber-50 border-amber-200' }
    : bmi < 25
    ? { label: 'Normal Weight', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' }
    : bmi < 30
    ? { label: 'Overweight', color: 'text-orange-700 bg-orange-50 border-orange-200' }
    : { label: 'Obesity Range', color: 'text-rose-700 bg-rose-50 border-rose-200' };

  // Quick Add Task Handler
  const handleQuickCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    addTask({
      title: taskTitle.trim(),
      time: taskTime.trim() || undefined,
      category: taskCategory,
      priority: taskPriority,
      status: 'TODO',
      badgeLabel: 'To do',
      notes: taskNotes.trim() || undefined,
      iconSymbol:
        taskCategory === 'FINANCE'
          ? '₹'
          : taskCategory === 'WELLNESS'
          ? '♡'
          : taskCategory === 'LEARNING'
          ? '▧'
          : taskCategory === 'LIFEADMIN'
          ? '◇'
          : '☑',
    });

    setTaskTitle('');
    setTaskNotes('');
    setIsQuickTaskModalOpen(false);
    showToast(`Task "${taskTitle.trim()}" added to your day!`);
  };

  const openQuickTask = () => {
    if (!useAuthStore.getState().requireAuth('create a task')) return;
    setIsQuickTaskModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 right-5 z-50 bg-[#17365d] text-white px-4 py-2.5 rounded-xl shadow-lg border border-slate-700 flex items-center gap-2 text-xs font-bold"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Compact Personal Greeting & Weekly/Monthly/Yearly Summary */}
      <section className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#a47b3c]">
              {todayFormatted}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#243047] mt-0.5">
              {greetingText}
            </h1>
            <p className="text-xs text-[#6f7c91]">
              Your personal progress overview across Finance, Fitness, Nutrition, Productivity, Learning &amp; Life Admin
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#e9edf4] p-1 rounded-xl text-xs font-bold text-[#6f7c91]">
              {(['week', 'month', 'year'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setTimePeriod(period)}
                  className={`px-3 py-1.5 rounded-lg capitalize transition-all cursor-pointer ${
                    timePeriod === period
                      ? 'bg-white text-[#243047] shadow-xs'
                      : 'hover:text-[#243047]'
                  }`}
                >
                  {period}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (!useAuthStore.getState().requireAuth('customize AI Blueprint')) return;
                setIsAiModalOpen(true);
              }}
              className="px-3 py-2 rounded-xl bg-[#f5eee3] text-[#8a642c] hover:bg-[#ede2cf] text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Blueprint</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="text-[11px] font-bold text-[#6f7c91]">Goals achieved</div>
            <div className="text-xl font-black text-[#243047] mt-0.5 tabular-nums">
              {overviewData.totalGoals > 0
                ? `${overviewData.completedGoals} / ${overviewData.totalGoals}`
                : 'No goals'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="text-[11px] font-bold text-[#6f7c91]">Tasks completed</div>
            <div className="text-xl font-black text-[#243047] mt-0.5 tabular-nums">
              {overviewData.totalTasks > 0
                ? `${overviewData.completedTasks} / ${overviewData.totalTasks}`
                : 'No tasks'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="text-[11px] font-bold text-[#6f7c91]">Pending actions</div>
            <div className="text-xl font-black text-amber-700 mt-0.5 tabular-nums">
              {overviewData.pendingTasks}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="text-[11px] font-bold text-[#6f7c91]">Net worth</div>
            <div className="text-xl font-black text-[#16836b] mt-0.5 tabular-nums font-mono">
              {formatCurrency(summary.totalNetWorth, currency)}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Main Focus: Unified Progress Across Your Life (6 Section Cards) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#243047]">
            Progress across your life
          </h2>
          <p className="text-[11px] text-[#6f7c91]">
            Calculated from real saved records ({timePeriod} view) — click any card to open its module
          </p>
        </div>

        <motion.div
          variants={STAGGER_CONTAINER}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {overviewData.sections.map((sec) => {
            const statusBadge: Record<SectionStatus, { label: string; cls: string }> = {
              completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
              on_track: { label: 'On Track', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
              attention: { label: 'Needs Attention', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
              no_data: { label: 'No Data Yet', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
            };
            const badge = statusBadge[sec.status];
            const Icon =
              sec.sectionName === 'Finance'
                ? TrendingUp
                : sec.sectionName === 'Fitness & Wellness'
                ? Dumbbell
                : sec.sectionName === 'Nutrition'
                ? Utensils
                : sec.sectionName === 'Productivity'
                ? CheckCircle2
                : sec.sectionName === 'Learning & Career'
                ? BookOpen
                : ShieldCheck;

            return (
              <motion.button
                key={sec.sectionName}
                variants={FADE_SLIDE_UP}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                type="button"
                onClick={() => setCurrentSection(sec.sectionId)}
                className="text-left bg-white border border-[#e4e9f1] hover:border-[#17365d]/35 rounded-2xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-shadow cursor-pointer space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#f5f7fb] text-[#17365d] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#243047]">{sec.sectionName}</div>
                      <div className="text-[10px] text-[#6f7c91]">{sec.primaryLabel}</div>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-2xl font-black text-[#243047] tabular-nums">
                    {sec.progressPercentage !== null ? `${sec.progressPercentage}%` : '—'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 text-right truncate">
                    {sec.secondaryInfo}
                  </div>
                </div>

                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      sec.status === 'completed'
                        ? 'bg-emerald-600'
                        : sec.status === 'attention'
                        ? 'bg-amber-500'
                        : sec.status === 'on_track'
                        ? 'bg-[#17365d]'
                        : 'bg-slate-200'
                    }`}
                    style={{ width: `${sec.progressPercentage ?? 0}%` }}
                  />
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </section>

      {/* 4. Interactive Quick-Action Drawer Bar */}
      <div
        id="tour-quick-actions"
        className="p-4 rounded-2xl bg-white border border-[#e4e9f1] shadow-xs flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-[#243047] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#a47b3c]" />
            <span>Quick Actions:</span>
          </span>
          <span className="text-[11px] text-[#6f7c91] hidden sm:inline">1-click logging to database</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Water quick log */}
          <button
            onClick={() => {
              logWater(0.25);
              showToast('+250ml Water Logged');
            }}
            className="px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border border-sky-200"
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>+250ml</span>
          </button>
          <button
            onClick={() => {
              logWater(0.5);
              showToast('+500ml Water Logged');
            }}
            className="px-2.5 py-1 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border border-sky-200"
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>+500ml</span>
          </button>

          {/* Workout quick log */}
          <button
            onClick={() => {
              logWorkoutMinutes(15);
              showToast('+15m Workout Logged');
            }}
            className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border border-amber-200"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            <span>+15m</span>
          </button>
          <button
            onClick={() => {
              logWorkoutMinutes(30);
              showToast('+30m Workout Logged');
            }}
            className="px-2.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border border-amber-200"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            <span>+30m</span>
          </button>

          {/* Calorie quick log */}
          <button
            onClick={() => {
              logCalories(300);
              showToast('+300 kcal Logged');
            }}
            className="px-2.5 py-1 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border border-orange-200"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>+300 kcal</span>
          </button>

          {/* Add task button */}
          <button
            onClick={openQuickTask}
            className="px-3 py-1 rounded-xl bg-[#17365d] hover:bg-[#204575] text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* 5. Content Grid (1.35fr to 1fr) */}
      <div id="todays-plan" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Panel: Today's Priorities (col-span-7) */}
        <section className="lg:col-span-7 bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#e4e9f1] gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm sm:text-base text-[#243047]">
                  Today&apos;s Focus
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-[#f5eee3] text-[#a47b3c] text-[10px] font-extrabold">
                  {showAllTasks ? `${filteredTasks.length} items` : `Top ${Math.min(5, filteredTasks.length)}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllTasks((v) => !v)}
                  className="text-[11px] font-bold text-[#17365d] hover:underline cursor-pointer"
                >
                  {showAllTasks ? 'Show Top 5' : `View All (${filteredTasks.length})`}
                </button>

                {/* Status Filter Tabs */}
                <div className="flex items-center gap-1 bg-[#f4f6fa] p-1 rounded-xl text-[11px] font-bold text-[#6f7c91]">
                {(['ALL', 'PENDING', 'COMPLETED'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setTaskFilter(mode)}
                    className={`px-2.5 py-1 rounded-lg capitalize transition-all cursor-pointer ${
                      taskFilter === mode
                        ? 'bg-white text-[#243047] shadow-xs'
                        : 'hover:text-[#243047]'
                    }`}
                  >
                    {mode === 'ALL' ? 'All' : mode === 'PENDING' ? 'Pending' : 'Done'}
                  </button>
                ))}
                </div>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 py-3 text-[10px] font-bold">
              {['ALL', 'FINANCE', 'WELLNESS', 'PRODUCTIVITY', 'LEARNING', 'LIFEADMIN'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-0.5 rounded-full whitespace-nowrap transition-all cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#17365d] text-white'
                      : 'bg-[#f4f6fa] text-[#6f7c91] hover:text-[#243047]'
                  }`}
                >
                  {cat === 'ALL' ? 'All Categories' : cat.toLowerCase()}
                </button>
              ))}
            </div>

            {/* Task Items List */}
            <div className="divide-y divide-[#e4e9f1]">
              {filteredTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6f7c91]">
                  No tasks match the selected filters.
                </div>
              ) : (
                (showAllTasks ? filteredTasks : filteredTasks.slice(0, 5)).map((task) => {
                  const isCompleted = task.status === 'COMPLETED';
                  return (
                    <div
                      key={task.id}
                      className="py-3.5 flex items-center gap-3.5 group transition-colors"
                    >
                      <button
                        onClick={() => {
                          toggleTaskComplete(task.id);
                          showToast(isCompleted ? 'Marked as to-do' : 'Task completed! 🎉');
                        }}
                        className="shrink-0 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer"
                        title={isCompleted ? 'Mark as incomplete' : 'Mark as complete'}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <Circle className="w-5 h-5 hover:text-[#a47b3c]" />
                        )}
                      </button>

                      <div className="w-9 h-9 rounded-xl bg-[#f5f7fb] text-[#17365d] font-bold text-sm flex items-center justify-center shrink-0">
                        {task.iconSymbol || '◎'}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs sm:text-sm font-bold truncate ${
                              isCompleted ? 'line-through text-slate-400' : 'text-[#243047]'
                            }`}
                          >
                            {task.title}
                          </span>
                          {task.time && (
                            <span className="text-[10px] font-semibold text-[#6f7c91]">
                              {task.time}
                            </span>
                          )}
                        </div>
                        {task.notes && (
                          <div className="text-[11px] text-[#6f7c91] truncate mt-0.5 font-medium">
                            {task.notes}
                          </div>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-50 text-emerald-700'
                            : task.badgeLabel === 'Planned'
                            ? 'bg-[#f5eee3] text-[#a47b3c]'
                            : task.badgeLabel === 'In progress'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {task.badgeLabel}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#e4e9f1] flex items-center justify-between text-xs text-[#6f7c91]">
            <span>Click circle to toggle completion state</span>
            <button
              onClick={openQuickTask}
              className="text-[#a47b3c] font-bold hover:underline cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add new task</span>
            </button>
          </div>
        </section>

        {/* Right Panel: Recent Activity & Data-Driven Insights (col-span-5) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Section 4: Recent Activity (Latest 5 Real Events) */}
          <section className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#16836b]" />
                <span>Recent activity</span>
              </h3>
              <span className="text-[11px] font-semibold text-[#6f7c91]">Latest 5</span>
            </div>

            {overviewData.recentActivities.length === 0 ? (
              <p className="text-xs text-[#6f7c91] py-2">
                No recent activity recorded yet. Log a workout, meal, transaction, or task to see it here.
              </p>
            ) : (
              <div className="divide-y divide-[#e4e9f1]">
                {overviewData.recentActivities.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setCurrentSection(act.sectionId)}
                    className="w-full text-left py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 rounded-xl px-1.5 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#243047] truncate">{act.title}</div>
                      <div className="text-[10px] text-[#6f7c91]">
                        {act.module} · {act.date}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-[#17365d] shrink-0">
                      {act.detail}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Section 5: Insights & Recommendations (Max 2, Dismissible) */}
          <section className="bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
              <h3 className="font-extrabold text-sm sm:text-base text-[#243047] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#a47b3c]" />
                <span>Insights &amp; recommendations</span>
              </h3>
              <span className="text-[10px] font-bold text-[#6f7c91]">Data-backed</span>
            </div>

            {overviewData.insights.length === 0 ? (
              <p className="text-xs text-[#6f7c91] py-1">
                Everything looks balanced based on your current records.
              </p>
            ) : (
              <div className="space-y-2.5">
                {overviewData.insights.map((ins) => (
                  <div
                    key={ins.id}
                    className="p-3 rounded-2xl bg-[#fbf9f5] border border-[#e8e0d1] space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-extrabold text-[#243047]">{ins.title}</div>
                      <button
                        type="button"
                        aria-label={`Dismiss ${ins.title}`}
                        onClick={() => setDismissedInsightIds((prev) => [...prev, ins.id])}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#6f7c91]">{ins.reason}</p>
                    <button
                      type="button"
                      onClick={() => setCurrentSection(ins.sectionId)}
                      className="text-[11px] font-extrabold text-[#a47b3c] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <span>{ins.actionLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Monthly Income & Allocation Engine */}
      <MonthlyIncomeAllocationCard />

      {/* Consolidated Detailed Analytics & Biometrics (Collapsible so Overview stays scannable) */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowDetailedAnalytics((v) => !v)}
          className="w-full px-4 py-3 rounded-2xl bg-white border border-[#e4e9f1] hover:bg-slate-50 flex items-center justify-between text-xs font-extrabold text-[#243047] cursor-pointer shadow-xs"
        >
          <span>Detailed Cash Flow Analytics &amp; Biometrics Snapshot</span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 transition-transform ${
              showDetailedAnalytics ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showDetailedAnalytics && (
          <div className="space-y-5">
            <CashFlowVisualizationCard
              title="Income & Spending Intelligence"
              subtitle="Dynamic cash flow analytics with switchable Timeline Graphs and Category Pie Charts"
              defaultFlow="OUTFLOW"
              defaultFormat="GRAPH"
            />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#243047]">
                  Fitness &amp; Nutrition snapshot
                </h3>
                <button
                  onClick={() => setCurrentSection('wellness')}
                  className="text-xs font-bold text-[#d45b73] hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>Open wellness workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <article className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-[#6f7c91]">
                    <span>Adult BMI</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${bmiCategory.color}`}>
                      {bmiCategory.label}
                    </span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#243047] mt-2">
                    {hasBodyMetrics ? bmi : '--'}
                  </div>
                  <div className="text-[11px] text-[#6f7c91] mt-0.5 font-medium">
                    {hasBodyMetrics ? `${wellness.heightCm} cm · ${wellness.weightKg} kg` : 'Set your height & weight'}
                  </div>
                </article>

                <article className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-[#6f7c91]">
                    <span>Workout minutes</span>
                    <span className="text-[10px] font-bold text-[#d45b73]">This week</span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#243047] mt-2">
                    {wellness.workoutMinutesLogged} min
                  </div>
                  <div className="text-[11px] text-[#6f7c91] mt-0.5 font-medium">
                    Target: 150 min / week
                  </div>
                </article>

                <article className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-[#6f7c91]">
                    <span>Nutrition logged</span>
                    <span className="text-[10px] font-bold text-amber-600">Today</span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#243047] mt-2">
                    {wellness.caloriesLogged} kcal
                  </div>
                  <div className="text-[11px] text-[#6f7c91] mt-0.5 font-medium">
                    {wellness.caloriesTarget > 0 ? `Target: ${wellness.caloriesTarget} kcal` : 'Target: Not set'}
                  </div>
                </article>

                <article className="bg-white border border-[#e4e9f1] rounded-2xl p-4 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-[#6f7c91]">
                    <span>Water intake</span>
                    <span className="text-[10px] font-bold text-sky-600">Hydration</span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#243047] mt-2">
                    {wellness.waterLitersLogged} L
                  </div>
                  <div className="text-[11px] text-[#6f7c91] mt-0.5 font-medium">
                    {wellness.waterTargetLiters > 0 ? `Goal: ${wellness.waterTargetLiters} L / day` : 'Goal: Not set'}
                  </div>
                </article>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Add Task Modal */}
      <AnimatePresence>
        {isQuickTaskModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/45 backdrop-blur-xs cursor-pointer overflow-y-auto overscroll-contain"
            onClick={() => setIsQuickTaskModalOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 35, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 35, scale: 0.98 }}
              transition={{ type: 'spring', damping: 28, stiffness: 340 }}
              className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 pb-safe-bottom shadow-2xl border border-[#e4e9f1] space-y-4 max-h-[min(90vh,calc(100dvh-1rem))] sm:max-h-[85vh] overflow-y-auto cursor-default"
            >
              <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2 mb-2" />
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e9f1]">
                <h3 className="font-extrabold text-base text-[#243047] flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#a47b3c]" />
                  <span>Add New Task to Today</span>
                </h3>
                <button
                  onClick={() => setIsQuickTaskModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleQuickCreateTask} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Task Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Complete priority milestone"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#17365d]/20 focus:border-[#17365d]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Time Schedule
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., 10:00 AM"
                      value={taskTime}
                      onChange={(e) => setTaskTime(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#17365d]/20 focus:border-[#17365d]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Priority
                    </label>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white focus:outline-hidden focus:ring-2 focus:ring-[#17365d]/20 focus:border-[#17365d]"
                    >
                      <option value="HIGH">High Priority</option>
                      <option value="MEDIUM">Medium Priority</option>
                      <option value="LOW">Low Priority</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    LifeOS Category
                  </label>
                  <select
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value as LifeOSCategory)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white focus:outline-hidden focus:ring-2 focus:ring-[#17365d]/20 focus:border-[#17365d]"
                  >
                    <option value="PRODUCTIVITY">Productivity & Habits</option>
                    <option value="FINANCE">Finance & Investments</option>
                    <option value="WELLNESS">Fitness & Wellness</option>
                    <option value="LEARNING">Learning & Growth</option>
                    <option value="LIFEADMIN">Life Administration</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notes & Action Details
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Short description or checklist note..."
                    value={taskNotes}
                    onChange={(e) => setTaskNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#17365d]/20 focus:border-[#17365d]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e4e9f1]">
                  <button
                    type="button"
                    onClick={() => setIsQuickTaskModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#17365d] hover:bg-[#204575] text-white text-xs font-bold transition-all shadow-md shadow-[#17365d]/20 cursor-pointer"
                  >
                    Add Task
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
