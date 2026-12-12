import { ConversationService } from '../conversation/ConversationService';
import { recognizeCopilotIntent } from '../nlu/IntentRecognizer';
import { executeCapability, CapabilityExecutionResult } from '../capabilities/CapabilityExecutor';
import { ConfirmationManager } from '../safety/ConfirmationManager';

export interface CopilotTurnResponse {
  conversationId: string;
  reply: string;
  capabilityId?: string;
  execution?: CapabilityExecutionResult;
  pendingActionId?: string;
  suggestedPrompts: string[];
}

function formatVerifiedResult(capabilityId: string, data: any): string {
  switch (capabilityId) {
    case 'finance.get_summary':
      return (
        `Finance Summary (${data.currency}):\n` +
        `- Health Score: ${data.healthScore}/100\n` +
        `- Savings Rate: ${Number(data.savingsRatePct).toFixed(1)}%\n` +
        `- Liquid Runway: ${Number(data.liquidRunwayMonths).toFixed(1)} months`
      );
    case 'finance.list_expenses':
      if (!data.items?.length) return 'No recorded expenses found.';
      return (
        `Recent Expenses (${data.totalCount} total):\n` +
        data.items.map((e: any) => `- ${e.title} (${e.category}) on ${e.date}`).join('\n')
      );
    case 'finance.add_expense':
      return `Recorded expense "${data.title}" (${data.amountLocal} ${data.currency}) under ${data.category} on ${data.date}.`;
    case 'finance.add_income':
      return `Recorded income "${data.source}" (${data.amountLocal} ${data.currency}) on ${data.date}.`;
    case 'finance.get_intelligence':
      return (
        `Finance Intelligence:\n` +
        `- Savings Rate: ${Number(data.savingsRatePct).toFixed(1)}%\n` +
        `- Recurring Merchants Detected: ${data.recurringMerchants?.length ?? 0}\n` +
        `- Unusual Expenses Flagged: ${data.unusualExpenses?.length ?? 0}`
      );
    case 'fitness.get_workout_plan':
      return data.hasBlueprint
        ? `Active Workout Plan (${data.workoutDays.length} days). Sessions logged: ${data.intelligence?.totalSessions ?? 0}.`
        : `No active workout blueprint yet. Sessions logged: ${data.intelligence?.totalSessions ?? 0}.`;
    case 'fitness.log_workout':
      return `Logged ${data.workoutMinutes} min workout ("${data.workoutTitle}").`;
    case 'nutrition.get_summary':
      return (
        `Today's Nutrition (${data.date}):\n` +
        `- Calories: ${data.consumedCalories} / ${data.targetCalories} kcal\n` +
        `- Protein: ${data.proteinConsumed}g / ${data.proteinTarget}g\n` +
        `- Water: ${data.waterLiters}L / ${data.waterTargetLiters}L`
      );
    case 'nutrition.log_water':
      return `Logged +${data.addedLiters}L water. Daily total: ${data.dailyTotalLiters}L / ${data.targetLiters}L.`;
    case 'nutrition.log_meal':
      return `Logged meal "${data.mealName}" (${data.calories} kcal, ${data.proteinGrams}g protein).`;
    case 'productivity.list_tasks':
      if (!data.tasks?.length) return 'No matching tasks found.';
      return (
        `Tasks (${data.totalCount} total):\n` +
        data.tasks.map((t: any) => `- [${t.priority}] ${t.title} (${t.status})`).join('\n')
      );
    case 'productivity.create_task':
      return `Created task "${data.title}" (${data.priority}, ${data.category}).`;
    case 'productivity.complete_task':
      return `Marked task "${data.title}" as completed.`;
    case 'learning.get_progress':
      return `Learning Progress: ${data.itemsCount} active item(s), ${data.booksCount} book(s).`;
    case 'lifeadmin.get_obligations':
      return (
        `Life Admin Obligations:\n` +
        `- Pending Checklists: ${data.pendingChecklists}\n` +
        `- Expiring Documents (30d): ${data.expiringDocuments}\n` +
        `- Upcoming/Overdue Bills: ${data.upcomingBills}`
      );
    case 'overview.get_briefing':
      return (
        `Quantra Cross-Module Briefing:\n` +
        `- Finance Health Score: ${data.finance?.healthScore ?? 0}/100\n` +
        `- Today's Calories: ${data.nutrition?.todayCalories ?? 0} / ${data.nutrition?.targetCalories ?? 2200} kcal\n` +
        `- Tasks Completed: ${data.productivity?.completedTasks ?? 0}/${data.productivity?.totalTasks ?? 0}\n` +
        `- Active Recommendations: ${data.activeRecommendations?.length ?? 0}`
      );
    default:
      return 'Action completed and verified.';
  }
}

export async function handleCopilotTurn(
  userMessage: string,
  conversationId?: string
): Promise<CopilotTurnResponse> {
  const conv = conversationId
    ? ConversationService.setActiveConversation(conversationId)
    : ConversationService.getActiveConversation();

  ConversationService.appendMessage(conv.id, {
    role: 'user',
    content: userMessage,
  });

  const proposal = recognizeCopilotIntent(userMessage, conv);

  // 1. Handle confirmation of pending action
  if (proposal.intent === 'CONFIRM_PENDING') {
    const pending = ConfirmationManager.getLatestAwaitingForConversation(conv.id);
    if (!pending) {
      const reply = 'There is no pending action awaiting confirmation in this conversation.';
      ConversationService.appendMessage(conv.id, { role: 'assistant', content: reply });
      return { conversationId: conv.id, reply, suggestedPrompts: ['Show my finance summary', 'Show pending tasks'] };
    }

    const exec = await executeCapability({
      capabilityId: pending.capabilityId,
      rawInput: pending.validatedInput,
      conversationId: conv.id,
      idempotencyKey: pending.idempotencyKey,
      confirmedActionId: pending.actionId,
    });

    const reply = exec.ok
      ? formatVerifiedResult(pending.capabilityId, exec.data)
      : `Could not complete action: ${exec.error || 'Unknown error'}`;

    ConversationService.appendMessage(conv.id, {
      role: 'assistant',
      content: reply,
      capabilityId: pending.capabilityId,
      actionStatus: exec.status,
    });

    return {
      conversationId: conv.id,
      reply,
      capabilityId: pending.capabilityId,
      execution: exec,
      suggestedPrompts: ['Show overview briefing', 'Show pending tasks'],
    };
  }

  // 2. Handle cancellation
  if (proposal.intent === 'CANCEL_PENDING') {
    const pending = ConfirmationManager.getLatestAwaitingForConversation(conv.id);
    if (pending) {
      ConfirmationManager.markStatus(pending.actionId, 'cancelled');
    }
    const reply = pending ? `Cancelled pending action "${pending.title}".` : 'Nothing to cancel.';
    ConversationService.appendMessage(conv.id, { role: 'assistant', content: reply });
    return { conversationId: conv.id, reply, suggestedPrompts: ['Show overview briefing'] };
  }

  // 3. Handle ambiguous / out-of-scope
  if (proposal.needsClarification || !proposal.capabilityId) {
    const reply =
      proposal.clarificationQuestion ||
      'Please clarify what you would like me to check or update in Quantra.';
    ConversationService.appendMessage(conv.id, { role: 'assistant', content: reply });
    return {
      conversationId: conv.id,
      reply,
      suggestedPrompts: ['Show my finance summary', 'How many calories today?', 'Show pending tasks'],
    };
  }

  // 4. Execute or stage confirmation via CapabilityExecutor
  const exec = await executeCapability({
    capabilityId: proposal.capabilityId,
    rawInput: proposal.entities,
    conversationId: conv.id,
  });

  if (exec.status === 'awaiting_confirmation' && exec.pendingProposalId) {
    const reply = `Ready to execute: ${proposal.intent}. Reply "Confirm" to proceed.`;
    ConversationService.appendMessage(conv.id, {
      role: 'assistant',
      content: reply,
      capabilityId: proposal.capabilityId,
      pendingActionId: exec.pendingProposalId,
      actionStatus: 'awaiting_confirmation',
    });
    return {
      conversationId: conv.id,
      reply,
      capabilityId: proposal.capabilityId,
      execution: exec,
      pendingActionId: exec.pendingProposalId,
      suggestedPrompts: ['Confirm', 'Cancel'],
    };
  }

  const reply = exec.ok
    ? formatVerifiedResult(proposal.capabilityId, exec.data)
    : `Unable to complete request: ${exec.error || 'Unknown error'}`;

  ConversationService.appendMessage(conv.id, {
    role: 'assistant',
    content: reply,
    capabilityId: proposal.capabilityId,
    actionStatus: exec.status,
  });

  return {
    conversationId: conv.id,
    reply,
    capabilityId: proposal.capabilityId,
    execution: exec,
    suggestedPrompts: ['Show overview briefing', 'Show my finance summary'],
  };
}
