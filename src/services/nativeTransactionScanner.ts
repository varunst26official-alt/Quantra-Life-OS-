import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { parseFinancialSms, ParsedTransactionResult } from './smsParserService';

export interface RawDetectedAlert {
  id: string;
  source: 'NOTIFICATION' | 'SMS';
  sender: string;
  rawText: string;
  timestamp: number;
}

export interface TransactionScannerPlugin {
  isNotificationAccessGranted(): Promise<{ granted: boolean }>;
  openNotificationAccessSettings(): Promise<{ opened: boolean }>;
  checkSmsPermission(): Promise<{ granted: boolean }>;
  requestSmsPermission(): Promise<{ granted: boolean }>;
  getPendingTransactions(): Promise<{ transactions: RawDetectedAlert[]; count: number }>;
  clearPendingTransactions(): Promise<{ cleared: boolean }>;
  addListener(
    eventName: 'onTransactionDetected',
    listenerFunc: (data: { rawText: string; sender: string; source: string; timestamp: number }) => void
  ): Promise<PluginListenerHandle>;
}

const TransactionScanner = registerPlugin<TransactionScannerPlugin>('TransactionScanner');

export const nativeTransactionScanner = {
  isSupported(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  },

  async isNotificationAccessGranted(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await TransactionScanner.isNotificationAccessGranted();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  },

  async openNotificationSettings(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await TransactionScanner.openNotificationAccessSettings();
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  },

  async checkSmsPermission(): Promise<boolean> {
    return false;
  },

  async requestSmsPermission(): Promise<boolean> {
    return false;
  },

  async fetchPendingTransactions(): Promise<{
    raw: RawDetectedAlert[];
    parsed: ParsedTransactionResult[];
  }> {
    if (!this.isSupported()) return { raw: [], parsed: [] };
    try {
      const res = await TransactionScanner.getPendingTransactions();
      const raw = Array.isArray(res?.transactions) ? res.transactions : [];
      const parsed: ParsedTransactionResult[] = [];
      for (const item of raw) {
        const p = parseFinancialSms(item.rawText || '');
        if (p) parsed.push(p);
      }
      return { raw, parsed };
    } catch {
      return { raw: [], parsed: [] };
    }
  },

  async clearPendingTransactions(): Promise<void> {
    if (!this.isSupported()) return;
    try {
      await TransactionScanner.clearPendingTransactions();
    } catch {
      // ignore
    }
  },

  async listenForLiveTransactions(
    callback: (item: RawDetectedAlert, parsed: ParsedTransactionResult | null) => void
  ): Promise<PluginListenerHandle | null> {
    if (!this.isSupported()) return null;
    try {
      return await TransactionScanner.addListener('onTransactionDetected', (data) => {
        const item: RawDetectedAlert = {
          id: `live_${data.timestamp || Date.now()}`,
          source: data.source === 'SMS' ? 'SMS' : 'NOTIFICATION',
          sender: data.sender || 'Android Notification',
          rawText: data.rawText || '',
          timestamp: data.timestamp || Date.now(),
        };
        callback(item, parseFinancialSms(item.rawText));
      });
    } catch {
      return null;
    }
  },
};
