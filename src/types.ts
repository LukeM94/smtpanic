// Type definitions for Postmortem app

export interface EmailItem {
  id: string | number;
  subject: string;
  from: string;
  html: string;
  status: 'DELIVERED' | 'FAILED';
  reason?: string;
  timestamp: Date | string;
}

export type ChaosMode = 'HEALTHY' | 'TIMEOUT' | 'DROP' | 'REJECT';

export {};