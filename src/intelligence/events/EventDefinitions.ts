import type { ExpenseCategory } from '@/types/finance';

export type IntelligenceDomain =
  | 'finance'
  | 'fitness'
  | 'nutrition'
  | 'productivity'
  | 'learning'
  | 'lifeadmin';

export type QuantraEvent =
  | {
      type: 'WORKOUT_COMPLETED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        workoutId: string;
        splitName: string;
        durationMinutes: number;
        completionRate: number;
        perceivedEffort?: 'too_easy' | 'just_right' | 'too_hard' | 'pain';
      };
    }
  | {
      type: 'MEAL_LOGGED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        mealId: string;
        name: string;
        calories: number;
        proteinGrams: number;
        isEstimated?: boolean;
      };
    }
  | {
      type: 'FOOD_CORRECTION';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        predictedLabel: string;
        correctedLabel: string;
        portionGrams?: number;
      };
    }
  | {
      type: 'WATER_LOGGED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        liters: number;
        dailyTotalLiters: number;
      };
    }
  | {
      type: 'TRANSACTION_IMPORTED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        transactionId: string;
        merchant: string;
        amount: number;
        category: ExpenseCategory;
      };
    }
  | {
      type: 'MERCHANT_CATEGORY_CORRECTED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        merchant: string;
        predictedCategory: ExpenseCategory;
        correctedCategory: ExpenseCategory;
      };
    }
  | {
      type: 'TASK_COMPLETED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        taskId: string;
        title: string;
        category: string;
        priority: string;
      };
    }
  | {
      type: 'LEARNING_UPDATED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        itemId: string;
        title: string;
        progressPct: number;
        quizScorePct?: number;
      };
    }
  | {
      type: 'RECOMMENDATION_FEEDBACK';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        recommendationId: string;
        domain: IntelligenceDomain;
        feedback: 'accepted' | 'rejected' | 'modified';
        note?: string;
      };
    }
  | {
      type: 'COPILOT_ACTION_EXECUTED';
      eventId: string;
      schemaVersion: 1;
      occurredAt: string;
      idempotencyKey?: string;
      payload: {
        actionId: string;
        capabilityId: string;
        module: string;
        status: 'succeeded' | 'failed';
      };
    };
