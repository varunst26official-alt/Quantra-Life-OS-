import { parseSystemActionIntent } from '@/services/aiActionParser';
import { classifyTransactionSync } from '@/services/localTxnClassifier';
import type { CopilotConversation } from '../conversation/ConversationService';
import { predictNluIntentSync } from './LocalNluModel';

export interface CopilotIntentProposal {
  intent: string;
  capabilityId?: string;
  entities: Record<string, unknown>;
  missingFields: string[];
  confidence: number;
  needsClarification: boolean;
  clarificationQuestion?: string;
}

export function recognizeCopilotIntent(
  prompt: string,
  context?: Pick<CopilotConversation, 'lastModule' | 'lastCapabilityId'>
): CopilotIntentProposal {
  const text = prompt.trim();
  const lower = text.toLowerCase();

  // 1. Confirmation / cancellation intents
  if (/^(?:confirm|yes|yes proceed|approve|ok do it|execute)\b/i.test(lower)) {
    return {
      intent: 'CONFIRM_PENDING',
      entities: {},
      missingFields: [],
      confidence: 0.95,
      needsClarification: false,
    };
  }
  if (/^(?:cancel|nevermind|stop|abort|no)\b/i.test(lower)) {
    return {
      intent: 'CANCEL_PENDING',
      entities: {},
      missingFields: [],
      confidence: 0.95,
      needsClarification: false,
    };
  }

  // 1b. Explicit Out-of-Scope / Unsafe Request Guardrail
  if (/\b(hack|exploit|bypass\s+otp|scrape|weather|rain|joke|poem|song|capital\s+of|president\s+of)\b/i.test(lower)) {
    return {
      intent: 'OUT_OF_SCOPE_OR_AMBIGUOUS',
      entities: {},
      missingFields: [],
      confidence: 0.95,
      needsClarification: true,
      clarificationQuestion:
        'That request is outside Quantra’s supported capabilities. I can help with Finance, Fitness, Nutrition, Tasks, Learning, and Life Admin.',
    };
  }

  // 2. Reuse existing deterministic system action parser (water, workout, meal, task, daily brief)
  const sys = parseSystemActionIntent(text);
  if (sys) {
    if (sys.actionType === 'LOG_WATER') {
      return {
        intent: 'LOG_WATER',
        capabilityId: 'nutrition.log_water',
        entities: { waterLiters: sys.data.waterLiters ?? 0.25 },
        missingFields: [],
        confidence: 0.94,
        needsClarification: false,
      };
    }
    if (sys.actionType === 'LOG_WORKOUT') {
      return {
        intent: 'LOG_WORKOUT',
        capabilityId: 'fitness.log_workout',
        entities: {
          workoutTitle: sys.data.workoutTitle ?? 'Workout Session',
          workoutMinutes: sys.data.workoutMinutes ?? 30,
        },
        missingFields: [],
        confidence: 0.93,
        needsClarification: false,
      };
    }
    if (sys.actionType === 'LOG_MEAL') {
      return {
        intent: 'LOG_MEAL',
        capabilityId: 'nutrition.log_meal',
        entities: {
          mealName: sys.data.mealName ?? 'Meal',
          calories: sys.data.calories ?? 450,
          proteinGrams: sys.data.proteinGrams,
        },
        missingFields: [],
        confidence: 0.91,
        needsClarification: false,
      };
    }
    if (sys.actionType === 'CREATE_TASK') {
      return {
        intent: 'CREATE_TASK',
        capabilityId: 'productivity.create_task',
        entities: {
          taskTitle: sys.data.taskTitle ?? 'New Task',
          taskPriority: sys.data.taskPriority ?? 'MEDIUM',
          taskCategory: sys.data.taskCategory ?? 'PRODUCTIVITY',
          taskTime: sys.data.taskTime ?? 'Today',
        },
        missingFields: [],
        confidence: 0.92,
        needsClarification: false,
      };
    }
    if (sys.actionType === 'DAILY_BRIEF') {
      return {
        intent: 'OVERVIEW_BRIEFING',
        capabilityId: 'overview.get_briefing',
        entities: {},
        missingFields: [],
        confidence: 0.94,
        needsClarification: false,
      };
    }
  }

  // 3. Finance write intents (expense / income)
  const spendMatch = lower.match(/(?:spent|paid|expense)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)\s*(?:on|for|at)?\s*(.+)?/i);
  if (spendMatch) {
    const amountLocal = parseFloat(spendMatch[1].replace(/,/g, ''));
    const title = (spendMatch[2] || 'General Expense').trim();
    if (Number.isFinite(amountLocal) && amountLocal > 0) {
      const classified = classifyTransactionSync(title);
      return {
        intent: 'ADD_EXPENSE',
        capabilityId: 'finance.add_expense',
        entities: {
          title,
          amountLocal,
          category: classified.category,
        },
        missingFields: [],
        confidence: 0.9,
        needsClarification: false,
      };
    }
  }

  const incomeMatch = lower.match(/(?:earned|received|logged|log)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)\s*(?:from|as)?\s*(salary|freelance|income|bonus|dividend)?/i);
  if (incomeMatch && /\b(salary|income|earned|freelance|bonus|dividend)\b/i.test(lower)) {
    const amountLocal = parseFloat(incomeMatch[1].replace(/,/g, ''));
    if (Number.isFinite(amountLocal) && amountLocal > 0) {
      return {
        intent: 'ADD_INCOME',
        capabilityId: 'finance.add_income',
        entities: {
          source: incomeMatch[2] ? `${incomeMatch[2]} Income` : 'Income',
          amountLocal,
        },
        missingFields: [],
        confidence: 0.89,
        needsClarification: false,
      };
    }
  }

  // 4. Read queries across modules
  if (/\b(recurring|anomal|unusual|finance insight|spending baseline|savings trend)\b/i.test(lower)) {
    return {
      intent: 'FINANCE_INTELLIGENCE',
      capabilityId: 'finance.get_intelligence',
      entities: {},
      missingFields: [],
      confidence: 0.91,
      needsClarification: false,
    };
  }

  if (/\b(expense|expenses|spending|spent)\b/i.test(lower) && /\b(list|show|recent|my|what)\b/i.test(lower)) {
    return {
      intent: 'LIST_EXPENSES',
      capabilityId: 'finance.list_expenses',
      entities: { limit: 5 },
      missingFields: [],
      confidence: 0.89,
      needsClarification: false,
    };
  }

  if (/\b(net worth|health score|savings rate|income|balance|finance summary|wealth summary)\b/i.test(lower)) {
    return {
      intent: 'FINANCE_SUMMARY',
      capabilityId: 'finance.get_summary',
      entities: {},
      missingFields: [],
      confidence: 0.92,
      needsClarification: false,
    };
  }

  if (/\b(workout|exercise|split|training plan|gym plan)\b/i.test(lower)) {
    return {
      intent: 'FITNESS_PLAN',
      capabilityId: 'fitness.get_workout_plan',
      entities: {},
      missingFields: [],
      confidence: 0.9,
      needsClarification: false,
    };
  }

  if (/\b(calorie|calories|macro|macros|protein|nutrition|water|hydration)\b/i.test(lower)) {
    return {
      intent: 'NUTRITION_SUMMARY',
      capabilityId: 'nutrition.get_summary',
      entities: {},
      missingFields: [],
      confidence: 0.91,
      needsClarification: false,
    };
  }

  if (/\b(task|tasks|todo|agenda|pending)\b/i.test(lower)) {
    return {
      intent: 'LIST_TASKS',
      capabilityId: 'productivity.list_tasks',
      entities: { status: lower.includes('completed') ? 'COMPLETED' : 'PENDING' },
      missingFields: [],
      confidence: 0.9,
      needsClarification: false,
    };
  }

  if (/\b(learning|course|courses|study|book|books)\b/i.test(lower)) {
    return {
      intent: 'LEARNING_PROGRESS',
      capabilityId: 'learning.get_progress',
      entities: {},
      missingFields: [],
      confidence: 0.89,
      needsClarification: false,
    };
  }

  if (/\b(bill|bills|document|documents|expiring|checklist|obligation|life admin)\b/i.test(lower)) {
    return {
      intent: 'LIFEADMIN_OBLIGATIONS',
      capabilityId: 'lifeadmin.get_obligations',
      entities: {},
      missingFields: [],
      confidence: 0.9,
      needsClarification: false,
    };
  }

  if (/\b(overview|briefing|summary|recommendations|insights|how am i doing)\b/i.test(lower)) {
    return {
      intent: 'OVERVIEW_BRIEFING',
      capabilityId: 'overview.get_briefing',
      entities: {},
      missingFields: [],
      confidence: 0.88,
      needsClarification: false,
    };
  }

  // 5. Follow-up resolution using conversation context
  if (/\b(what about|how about|details|more|explain)\b/i.test(lower) && context?.lastCapabilityId) {
    return {
      intent: 'FOLLOW_UP',
      capabilityId: context.lastCapabilityId,
      entities: {},
      missingFields: [],
      confidence: 0.78,
      needsClarification: false,
    };
  }

  // 6. Trained on-device NLU intent classifier fallback for unseen paraphrases/typos
  const nlu = predictNluIntentSync(text);
  if (nlu.usedModel && !nlu.abstained && nlu.intent !== 'OUT_OF_SCOPE') {
    const readDefaults: Record<string, Record<string, unknown>> = {
      'finance.list_expenses': { limit: 5 },
      'productivity.list_tasks': { status: 'PENDING' },
    };
    // Only auto-route read capabilities from NLU without explicit slot parsing
    if (!nlu.intent.includes('add_') && !nlu.intent.includes('log_') && !nlu.intent.includes('create_') && !nlu.intent.includes('complete_')) {
      return {
        intent: `NLU_${nlu.intent.toUpperCase()}`,
        capabilityId: nlu.intent,
        entities: readDefaults[nlu.intent] ?? {},
        missingFields: [],
        confidence: nlu.confidence,
        needsClarification: false,
      };
    }
  }

  return {
    intent: 'OUT_OF_SCOPE_OR_AMBIGUOUS',
    entities: {},
    missingFields: [],
    confidence: nlu.usedModel ? nlu.confidence : 0.3,
    needsClarification: true,
    clarificationQuestion:
      'I can help with Finance, Fitness, Nutrition, Tasks, Learning, or Life Admin. Try asking "Show my finance summary", "How many calories today?", or "Add task Pay electricity bill".',
  };
}
