// Type definitions for SMTPanic app

export interface EmailItem {
  id: string | number;
  subject: string;
  from: string;
  html: string;
  status: 'DELIVERED' | 'FAILED';
  reason?: string;
  timestamp: Date | string;
  headers?: Record<string, string | string[] | undefined>;
  conversationLog?: string;
}

export type ChaosMode = 'HEALTHY' | 'TIMEOUT' | 'DROP' | 'REJECT' | 'LATENCY';

export interface AppDiagnostics {
  server?: {
    host: string;
    port: number | null;
    error?: {
      code: string;
      message: string;
      host: string;
      port: number;
      timestamp: string;
    } | null;
  };
  mode?: ChaosMode;
  port?: number;
  timeoutMs?: number;
  failureRatePct?: number;
  effectiveFailureRatePct?: number;
  latencyMs?: number;
  jitterMs?: number;
  activeConnections?: number;
  totalConnections?: number;
  totalFailures?: number;
  chaosAppliedConnections?: number;
  emailCount?: number;
  maxEmails?: number;
  dbPath?: string;
}

export {};
