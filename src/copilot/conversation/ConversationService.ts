export interface CopilotConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  capabilityId?: string;
  pendingActionId?: string;
  actionStatus?: string;
}

export interface CopilotConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastModule?: string;
  lastCapabilityId?: string;
  messages: CopilotConversationMessage[];
}

const MAX_CONVERSATIONS = 20;
const MAX_MESSAGES_PER_CONVO = 100;

class ConversationServiceImpl {
  private conversations = new Map<string, CopilotConversation>();
  private activeId = 'conv_default';

  constructor() {
    this.ensureDefault();
  }

  private ensureDefault(): CopilotConversation {
    let existing = this.conversations.get(this.activeId);
    if (!existing) {
      const now = new Date().toISOString();
      existing = {
        id: this.activeId,
        title: 'Quantrix Copilot',
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      this.conversations.set(this.activeId, existing);
    }
    return existing;
  }

  getActiveConversation(): CopilotConversation {
    return this.ensureDefault();
  }

  createConversation(title = 'New Chat'): CopilotConversation {
    const now = new Date().toISOString();
    const id = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const conv: CopilotConversation = {
      id,
      title,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    if (this.conversations.size >= MAX_CONVERSATIONS) {
      const oldestKey = this.conversations.keys().next().value;
      if (oldestKey && oldestKey !== 'conv_default') {
        this.conversations.delete(oldestKey);
      }
    }
    this.conversations.set(id, conv);
    this.activeId = id;
    return conv;
  }

  setActiveConversation(conversationId: string): CopilotConversation {
    if (this.conversations.has(conversationId)) {
      this.activeId = conversationId;
    }
    return this.ensureDefault();
  }

  listConversations(): CopilotConversation[] {
    return Array.from(this.conversations.values());
  }

  appendMessage(
    conversationId: string,
    msg: Omit<CopilotConversationMessage, 'id' | 'timestamp'>
  ): CopilotConversationMessage {
    const conv = this.conversations.get(conversationId) || this.ensureDefault();
    const full: CopilotConversationMessage = {
      ...msg,
      id: `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    conv.messages.push(full);
    if (conv.messages.length > MAX_MESSAGES_PER_CONVO) {
      conv.messages.shift();
    }
    conv.updatedAt = full.timestamp;
    if (msg.capabilityId) {
      conv.lastCapabilityId = msg.capabilityId;
      conv.lastModule = msg.capabilityId.split('.')[0];
    }
    this.conversations.set(conv.id, conv);
    return full;
  }

  exportState(): { activeId: string; conversations: CopilotConversation[] } {
    return {
      activeId: this.activeId,
      conversations: Array.from(this.conversations.values()),
    };
  }

  hydrateState(saved?: { activeId?: string; conversations?: CopilotConversation[] }): void {
    this.conversations.clear();
    if (saved?.conversations && Array.isArray(saved.conversations)) {
      for (const c of saved.conversations.slice(-MAX_CONVERSATIONS)) {
        this.conversations.set(c.id, c);
      }
      this.activeId = saved.activeId || 'conv_default';
    }
    this.ensureDefault();
  }

  clear(): void {
    this.conversations.clear();
    this.activeId = 'conv_default';
    this.ensureDefault();
  }
}

export const ConversationService = new ConversationServiceImpl();
