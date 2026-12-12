import React from 'react';
import { useLifeOSStore } from '@/stores/lifeosStore';
import { useFinanceStore } from '@/stores/financeStore';
import { FinanceSubTab } from '@/types/lifeos';
import { SectionHero } from '@/components/layout/SectionHero';
import { StatCards } from '@/components/dashboard/StatCards';
import { PortfolioChart } from '@/components/dashboard/PortfolioChart';
import { AllocationDonut } from '@/components/dashboard/AllocationDonut';
import { HoldingsTable } from '@/components/dashboard/HoldingsTable';
import { TransactionTable } from '@/components/transactions/TransactionTable';
import { GoalMilestoneManager } from '@/components/goals/GoalMilestoneManager';
import { SmartIngestionHubModal } from '@/components/finance/SmartIngestionHubModal';
import { BankStatementManager } from '@/components/finance/BankStatementManager';
import { CommitmentsVaultManager } from '@/components/finance/CommitmentsVaultManager';
import { CalendarLedgerManager } from '@/components/finance/CalendarLedgerManager';
import { BillReminder } from '@/components/finance/BillReminder';
import { MonthlyIncomeAllocationCard } from '@/components/finance/MonthlyIncomeAllocationCard';
import {
  computeMonthlyFinanceMetrics,
  computeExplainableHealthScore,
} from '@/services/financeCalculations';
import { formatCurrency } from '@/utils/formatters';
import {
  PieChart,
  ShieldCheck,
  Target,
  LayoutDashboard,
  Plus,
  Zap,
  Bell,
  ArrowLeftRight,
  Info,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShimmerButton } from '@/components/ui/ShimmerButton';

interface FinanceWorkspaceProps {
  onOpenAddTradeModal: () => void;
}

type PrimaryFinanceDestination =
  | 'overview'
  | 'transactions'
  | 'investments'
  | 'planning'
  | 'protection';

function mapSubTabToDestination(tab: FinanceSubTab): PrimaryFinanceDestination {
  if (tab === 'calendar' || tab === 'ledger' || tab === 'bank-statements') return 'transactions';
  if (tab === 'holdings') return 'investments';
  if (tab === 'goals') return 'planning';
  if (tab === 'commitments' || tab === 'debts' || tab === 'insurance' || tab === 'health') {
    return 'protection';
  }
  return 'overview';
}

export const FinanceWorkspace: React.FC<FinanceWorkspaceProps> = ({
  onOpenAddTradeModal,
}) => {
  const { financeSubTab, setFinanceSubTab } = useLifeOSStore();
  const { assets, debts, incomes, expenses, transactions, policies, currency, bills } =
    useFinanceStore();
  const [isIngestionOpen, setIsIngestionOpen] = React.useState(false);
  const [isBillReminderOpen, setIsBillReminderOpen] = React.useState(false);
  const [txSubView, setTxSubView] = React.useState<'calendar' | 'ledger' | 'import'>('calendar');

  React.useEffect(() => {
    if (financeSubTab === 'bank-statements') setTxSubView('import');
    else if (financeSubTab === 'ledger') setTxSubView('ledger');
    else if (financeSubTab === 'calendar') setTxSubView('calendar');
  }, [financeSubTab]);

  const activeDest = mapSubTabToDestination(financeSubTab);

  const metrics = React.useMemo(
    () => computeMonthlyFinanceMetrics({ assets, debts, incomes, expenses, transactions }),
    [assets, debts, incomes, expenses, transactions]
  );

  const healthScore = React.useMemo(
    () => computeExplainableHealthScore({ metrics, assets, policies }),
    [metrics, assets, policies]
  );

  const destinations: {
    id: PrimaryFinanceDestination;
    targetSubTab: FinanceSubTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', targetSubTab: 'summary', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
    { id: 'transactions', targetSubTab: 'calendar', label: 'Transactions & Cash Flow', shortLabel: 'Cash Flow', icon: ArrowLeftRight },
    { id: 'investments', targetSubTab: 'holdings', label: 'Investments & Wealth', shortLabel: 'Wealth', icon: PieChart },
    { id: 'planning', targetSubTab: 'goals', label: 'Financial Planning', shortLabel: 'Planning', icon: Target },
    { id: 'protection', targetSubTab: 'commitments', label: 'Financial Protection', shortLabel: 'Protection', icon: ShieldCheck },
  ];

  const upcomingBills = React.useMemo(
    () => bills.filter((b) => b.status === 'UPCOMING' || b.status === 'OVERDUE').slice(0, 3),
    [bills]
  );

  return (
    <div className="space-y-4 sm:space-y-6 pb-6 sm:pb-8 [padding-bottom:calc(var(--tab-bar-height,56px)+env(safe-area-inset-bottom))]">
      {/* 1. Emerald Hero Banner */}
      <SectionHero
        section="finance"
        onPrimaryAction={onOpenAddTradeModal}
        primaryActionLabel="+ Record Trade / Entry"
        onSecondaryAction={() => setIsIngestionOpen(true)}
        secondaryActionLabel="Import Statements"
      />

      {/* 2. 5-Destination Finance Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Mobile Navigation Grid */}
        <div className="grid grid-cols-5 gap-1 p-1.5 bg-white border border-[#e4e9f1] rounded-2xl shadow-xs sm:hidden w-full">
          {destinations.map((dest) => {
            const Icon = dest.icon;
            const isActive = activeDest === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => setFinanceSubTab(dest.targetSubTab)}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl text-center transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#16836b] text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-[#f5f7fb] font-semibold'
                }`}
              >
                <Icon className={`w-4 h-4 mb-1 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="text-[10px] leading-tight tracking-tight">{dest.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop Navigation Pills */}
        <div className="hidden sm:flex items-center gap-1.5 overflow-x-auto p-1.5 bg-white border border-[#e4e9f1] rounded-2xl shadow-xs scrollbar-none w-full sm:w-auto min-w-0 max-w-full scroll-smooth">
          {destinations.map((dest) => {
            const Icon = dest.icon;
            const isActive = activeDest === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => setFinanceSubTab(dest.targetSubTab)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#16836b] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-[#f5f7fb]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{dest.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 sm:flex gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setIsIngestionOpen(true)}
            className="w-full sm:w-auto px-3 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <Zap className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="hidden sm:inline">Import Statement</span>
            <span className="sm:hidden">Import</span>
          </button>

          <button
            type="button"
            onClick={() => setIsBillReminderOpen(true)}
            className="w-full sm:w-auto px-3 sm:px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>Bills</span>
          </button>

          <ShimmerButton
            onClick={onOpenAddTradeModal}
            background="linear-gradient(135deg, #16836b 0%, #0f6753 100%)"
            shimmerColor="#ffffff"
            borderRadius="0.75rem"
            className="w-full sm:w-auto px-3 sm:px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{activeDest === 'investments' ? 'Add Holding' : 'Add Entry'}</span>
          </ShimmerButton>
        </div>
      </div>

      {/* 3. Active Destination View */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeDest}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {/* 01. FINANCIAL OVERVIEW */}
          {activeDest === 'overview' && (
            <>
              <StatCards />

              {/* Focused Personal Money Snapshot + Explainable Health Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-7 bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#16836b]">
                        Monthly Cash Snapshot ({metrics.monthKey})
                      </span>
                      <h3 className="text-lg font-extrabold text-[#243047]">
                        Net Worth: {formatCurrency(metrics.netWorth, currency)}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFinanceSubTab('calendar')}
                      className="text-xs font-bold text-[#16836b] hover:underline cursor-pointer"
                    >
                      View Cash Flow →
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-slate-500 font-semibold">Monthly Income</div>
                      <div className="text-sm font-extrabold text-emerald-700 mt-0.5">
                        {formatCurrency(metrics.monthlyIncome, currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-slate-500 font-semibold">Monthly Expenses</div>
                      <div className="text-sm font-extrabold text-rose-700 mt-0.5">
                        {formatCurrency(metrics.monthlyExpenses, currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-slate-500 font-semibold">Savings Rate</div>
                      <div className="text-sm font-extrabold text-[#243047] mt-0.5">
                        {metrics.savingsRatePercent}%
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                      <div className="text-slate-500 font-semibold">Outstanding Debt</div>
                      <div className="text-sm font-extrabold text-amber-700 mt-0.5">
                        {formatCurrency(metrics.totalDebtBalance, currency)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Upcoming Financial Activity</span>
                      <button
                        type="button"
                        onClick={() => setIsBillReminderOpen(true)}
                        className="text-[#16836b] hover:underline cursor-pointer"
                      >
                        Manage Bills
                      </button>
                    </div>
                    {upcomingBills.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No unpaid bills queued. Add recurring bills or import a statement to track upcoming obligations.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {upcomingBills.map((b) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-amber-50/60 border border-amber-100"
                          >
                            <span className="font-bold text-slate-800">{b.name}</span>
                            <span className="font-mono font-bold text-amber-800">
                              {formatCurrency(b.amount, currency)} · {b.nextDueDate}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white border border-[#e4e9f1] rounded-3xl p-5 sm:p-6 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600">
                        Explainable Health Score
                      </span>
                      <h3 className="text-2xl font-black text-[#243047]">
                        {healthScore.totalScore} <span className="text-sm font-bold text-slate-400">/ 100</span>
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFinanceSubTab('commitments')}
                      className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Protection →
                    </button>
                  </div>

                  <div className="space-y-2">
                    {healthScore.pillars.map((p) => (
                      <div key={p.id} className="space-y-1 text-[11px]">
                        <div className="flex items-center justify-between font-bold text-slate-700">
                          <span>{p.label}</span>
                          <span>
                            {p.score}/{p.maxScore}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-[#16836b] rounded-full"
                            style={{ width: `${Math.round((p.score / p.maxScore) * 100)}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-500">{p.explanation}</p>
                      </div>
                    ))}
                  </div>

                  {healthScore.keyRecommendations[0] && (
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-900">
                      <span className="font-extrabold">Recommended Next Action: </span>
                      {healthScore.keyRecommendations[0]}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* 02. TRANSACTIONS & CASH FLOW */}
          {activeDest === 'transactions' && (
            <div id="financial-calendar-view" className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#e4e9f1] rounded-2xl p-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'calendar', label: 'Calendar & Cash Flow' },
                      { id: 'ledger', label: 'All Transactions' },
                      { id: 'import', label: 'Statement Imports' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setTxSubView(sub.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                        txSubView === sub.id
                          ? 'bg-[#16836b] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setIsIngestionOpen(true)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer hover:bg-indigo-100"
                >
                  + Import Bank / UPI / CAS
                </button>
              </div>

              {txSubView === 'import' ? (
                <BankStatementManager onOpenIngestion={() => setIsIngestionOpen(true)} />
              ) : txSubView === 'ledger' ? (
                <TransactionTable />
              ) : (
                <CalendarLedgerManager initialView="calendar" />
              )}
            </div>
          )}

          {/* 03. INVESTMENTS & WEALTH */}
          {activeDest === 'investments' && (
            <>
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-sky-50/70 border border-sky-200 text-xs text-sky-900">
                <Info className="w-4 h-4 shrink-0 text-sky-600" />
                <span>
                  Holdings combine market-linked assets (stocks/mutual funds) and manually valued assets (FD/gold/real estate). Projected returns are estimates, not guarantees.
                </span>
              </div>
              <StatCards />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <PortfolioChart />
                </div>
                <div>
                  <AllocationDonut />
                </div>
              </div>
              <HoldingsTable onAddHolding={onOpenAddTradeModal} />
            </>
          )}

          {/* 04. FINANCIAL PLANNING */}
          {activeDest === 'planning' && (
            <div className="space-y-6">
              <MonthlyIncomeAllocationCard />
              <GoalMilestoneManager />
            </div>
          )}

          {/* 05. FINANCIAL PROTECTION */}
          {activeDest === 'protection' && (
            <CommitmentsVaultManager
              initialSubTab={
                financeSubTab === 'insurance'
                  ? 'insurance'
                  : financeSubTab === 'health'
                  ? 'health'
                  : 'debts'
              }
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Bill Reminder Modal */}
      <BillReminder
        isOpen={isBillReminderOpen}
        onClose={() => setIsBillReminderOpen(false)}
      />

      {/* Quantra Smart Ingestion Hub Modal */}
      <SmartIngestionHubModal
        isOpen={isIngestionOpen}
        onClose={() => setIsIngestionOpen(false)}
      />
    </div>
  );
};
