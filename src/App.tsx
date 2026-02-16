import { useState, useEffect, useMemo, useRef, useCallback, forwardRef } from 'react';
import DOMPurify from 'dompurify';
import type { EmailItem, ChaosMode, AppDiagnostics } from './types';
import { ResizableBox } from 'react-resizable';

import {
  createTheme,
  ThemeProvider,
  CssBaseline,
  Box,
  Toolbar,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Paper,
  Divider,
  Alert,
  Button,
  IconButton,
  Snackbar,
  Tooltip,
  TextField,
  InputAdornment,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Slider,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import type { SelectChangeEvent } from '@mui/material';
import {
  CheckCircle,
  Error,
  ReportProblem,
  DoNotDisturb,
  HourglassEmpty,
  Inbox,
  LightModeOutlined,
  DarkModeOutlined,
  Search,
  Dns,
  Speed,
} from '@mui/icons-material';

type ServerRuntimeError = {
  code: string;
  message: string;
  host: string;
  port: number;
  timestamp: string;
};

type ServerInfo = {
  host: string;
  port: number | null;
  error?: ServerRuntimeError | null;
};

// Extend window for the secure Electron API
declare global {
  interface Window {
    electronAPI: {
      onEmailUpdate: (callback: (item: EmailItem) => void) => () => void;
      onServerReady: (callback: (info: ServerInfo) => void) => () => void;
      onServerError: (callback: (error: ServerRuntimeError) => void) => () => void;
      fetchInitialEmails: () => Promise<EmailItem[]>;
      clearEmails: () => Promise<{ cleared: boolean }>;
      getServerInfo: () => Promise<ServerInfo>;
      getDiagnostics: () => Promise<AppDiagnostics>;
      stopChaos: () => Promise<{ stoppedCount: number; activeConnections: number }>;
      setChaosMode: (mode: ChaosMode) => Promise<AppDiagnostics | null>;
      setChaosSettings: (settings: { failureRatePct?: number; latencyMs?: number; jitterMs?: number }) => Promise<AppDiagnostics | null>;
      removeAllListeners: () => void;
      openExternal: (url: string) => void;
    };
  }
}

const getDesignTokens = (mode: 'light' | 'dark') => ({
  palette: {
    mode,
    ...(mode === 'light'
      ? {
          primary: {
            main: '#0f766e',
          },
          secondary: {
            main: '#f59e0b',
          },
          info: {
            main: '#0284c7',
          },
          background: {
            default: '#eff6ff',
            paper: '#ffffff',
          },
        }
      : {
          primary: {
            main: '#14b8a6',
          },
          secondary: {
            main: '#f59e0b',
          },
          info: {
            main: '#38bdf8',
          },
          background: {
            default: '#070b14',
            paper: '#0f172a',
          },
        }),
  },
  typography: {
    fontFamily: '"Manrope", "Avenir Next", "Segoe UI", "Inter", sans-serif',
    h1: { fontSize: '2.5rem', fontWeight: 700, letterSpacing: '-0.02em' },
    h2: { fontSize: '2rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h6: { fontWeight: 700, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 700, letterSpacing: '-0.01em' },
    button: { fontWeight: 600, letterSpacing: '0' },
  },
  shape: {
    borderRadius: 14,
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 14,
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          borderRadius: 999,
          fontWeight: 600,
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          margin: '4px 8px',
        },
      },
    },
  },
});


const initialDrawerWidth = 320;
const defaultChaosTuning = {
  failureRatePct: 100,
  latencyMs: 600,
  jitterMs: 200,
};
const monoFontFamily = '"JetBrains Mono", "SFMono-Regular", "Consolas", "Menlo", monospace';

const chaosModeConfig = {
  HEALTHY: { label: 'Normal Operation', icon: <CheckCircle color="success" />, color: 'success' },
  TIMEOUT: { label: 'Timeout (Hang)', icon: <HourglassEmpty color="warning" />, color: 'warning' },
  DROP: { label: 'Network Drop', icon: <Error color="error" />, color: 'error' },
  REJECT: { label: 'Hard Reject (554)', icon: <DoNotDisturb color="secondary" />, color: 'secondary' },
  LATENCY: { label: 'Latency + Jitter', icon: <Speed color="info" />, color: 'info' },
};

const chaosModes = Object.keys(chaosModeConfig) as ChaosMode[];

const formatRelativeTime = (timestamp: Date | string, nowMs: number) => {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const diffSeconds = Math.round((nowMs - date.getTime()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const suffix = diffSeconds >= 0 ? 'ago' : 'from now';

  if (absSeconds < 5) {
    return 'just now';
  }
  if (absSeconds < 60) {
    return `${absSeconds}s ${suffix}`;
  }

  const absMinutes = Math.round(absSeconds / 60);
  if (absMinutes < 60) {
    return `${absMinutes}m ${suffix}`;
  }

  const absHours = Math.round(absMinutes / 60);
  if (absHours < 24) {
    return `${absHours}h ${suffix}`;
  }

  const absDays = Math.round(absHours / 24);
  return `${absDays}d ${suffix}`;
};

const CustomResizeHandle = forwardRef<HTMLDivElement>((props, ref) => (
  <Box
    ref={ref}
    {...props}
    sx={{
      width: '10px',
      height: '100%',
      cursor: 'ew-resize',
      position: 'absolute',
      right: '-5px',
      top: 0,
      zIndex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      '&::after': {
        content: '""',
        display: 'block',
        width: '1px',
        height: '30px',
        backgroundColor: 'divider',
        transition: 'all 0.2s ease-in-out',
      },
      '&:hover::after': {
        width: '3px',
        backgroundColor: 'primary.main',
      },
    }}
  />
));


export default function App() {
  const [items, setItems] = useState<EmailItem[]>([]);
  const [selected, setSelected] = useState<EmailItem | null>(null);
  const [chaosMode, setChaosMode] = useState<ChaosMode>('HEALTHY');
  const [mode, setMode] = useState<'light' | 'dark'>('dark');
  const [drawerWidth, setDrawerWidth] = useState(initialDrawerWidth);
  const [windowHeight, setWindowHeight] = useState<number>(typeof window !== 'undefined' ? window.innerHeight : 800);
  const [searchTerm, setSearchTerm] = useState('');
  const [emailTab, setEmailTab] = useState<'body' | 'headers' | 'log'>('body');
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [serverError, setServerError] = useState<ServerRuntimeError | null>(null);
  const [diagnostics, setDiagnostics] = useState<AppDiagnostics | null>(null);
  const previousPortRef = useRef<number | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'info' | 'warning' | 'success' }>({
    open: false,
    message: '',
    severity: 'info',
  });
  const [quickSnippet, setQuickSnippet] = useState<'nodemailer' | 'django' | 'rails'>('nodemailer');
  const [failureRatePct, setFailureRatePct] = useState(defaultChaosTuning.failureRatePct);
  const [latencyMs, setLatencyMs] = useState(defaultChaosTuning.latencyMs);
  const [jitterMs, setJitterMs] = useState(defaultChaosTuning.jitterMs);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [clearInboxDialogOpen, setClearInboxDialogOpen] = useState(false);
  const [chaosTuningOpen, setChaosTuningOpen] = useState(false);

  const syncTuningFromDiagnostics = useCallback((next: AppDiagnostics) => {
    if (typeof next.failureRatePct === 'number') {
      setFailureRatePct(next.failureRatePct);
    }
    if (typeof next.latencyMs === 'number') {
      setLatencyMs(next.latencyMs);
    }
    if (typeof next.jitterMs === 'number') {
      setJitterMs(next.jitterMs);
    }
  }, []);

  const handleSelectEmail = (item: EmailItem) => {
    setSelected(item);
    if (item.status === 'FAILED') {
      setEmailTab('log');
    } else {
      setEmailTab('body');
    }
  };

  const colorMode = useMemo(
    () => ({
      toggleColorMode: () => {
        setMode((prevMode) => (prevMode === 'light' ? 'dark' : 'light'));
      },
    }),
    [],
  );

  const theme = useMemo(() => createTheme(getDesignTokens(mode)), [mode]);

  const refreshDiagnostics = useCallback(async () => {
    try {
      const next = await window.electronAPI.getDiagnostics();
      setDiagnostics(next);
      syncTuningFromDiagnostics(next);
    } catch {
      // Best effort only: diagnostics failures should never block the UI.
    }
  }, [syncTuningFromDiagnostics]);

  const applyChaosSettings = useCallback(async (settings: { failureRatePct?: number; latencyMs?: number; jitterMs?: number }) => {
    try {
      const nextDiagnostics = await window.electronAPI.setChaosSettings(settings);
      if (nextDiagnostics) {
        setDiagnostics(nextDiagnostics);
        syncTuningFromDiagnostics(nextDiagnostics);
      }
    } catch {
      setToast({ open: true, message: 'Failed to save chaos settings', severity: 'warning' });
    }
  }, [syncTuningFromDiagnostics]);

  useEffect(() => {
    const handleResize = () => setWindowHeight(window.innerHeight);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubscribeEmailUpdate = window.electronAPI.onEmailUpdate((item: EmailItem) => {
      setItems((prev) => [item, ...prev]);
      void refreshDiagnostics();
    });

    const unsubscribeServerReady = window.electronAPI.onServerReady((info) => {
      const previousPort = previousPortRef.current;
      if (previousPort !== null && info.port !== null && previousPort !== info.port) {
        setToast({
          open: true,
          message: `SMTP port changed to ${info.port}`,
          severity: 'warning',
        });
      }
      if (info.port !== null) {
        previousPortRef.current = info.port;
      }
      setServerInfo(info);
      setServerError(info.error ?? null);
      void refreshDiagnostics();
    });

    const unsubscribeServerError = window.electronAPI.onServerError((error) => {
      setServerError(error);
      setToast({
        open: true,
        message: `SMTP listener error: ${error.code}`,
        severity: 'warning',
      });
      setServerInfo((prev) => ({
        host: prev?.host || error.host || '127.0.0.1',
        port: null,
        error,
      }));
    });

    window.electronAPI.getServerInfo().then((info) => {
      if (info.port !== null) {
        previousPortRef.current = info.port;
      }
      setServerInfo(info);
      setServerError(info.error ?? null);
      void refreshDiagnostics();
    }).catch(() => {
      const message = 'Failed to load SMTP listener status';
      const fallbackError = {
        code: 'IPC_ERROR',
        message,
        host: '127.0.0.1',
        port: 0,
        timestamp: new Date().toISOString(),
      };
      setServerInfo({ host: '127.0.0.1', port: null, error: fallbackError });
      setServerError(fallbackError);
      setToast({ open: true, message, severity: 'warning' });
    });

    window.electronAPI.fetchInitialEmails().then((initialItems) => {
      setItems(initialItems);
    }).catch(() => {
      setToast({ open: true, message: 'Failed to load inbox history', severity: 'warning' });
    });

    return () => {
      unsubscribeEmailUpdate();
      unsubscribeServerReady();
      unsubscribeServerError();
    };
  }, [refreshDiagnostics]);

  const applyChaosMode = useCallback(async (nextMode: ChaosMode) => {
    try {
      const nextDiagnostics = await window.electronAPI.setChaosMode(nextMode);
      if (nextDiagnostics) {
        setDiagnostics(nextDiagnostics);
        syncTuningFromDiagnostics(nextDiagnostics);
        if (nextDiagnostics.mode) {
          setChaosMode(nextDiagnostics.mode);
          return;
        }
      }
      setChaosMode(nextMode);
    } catch {
      setToast({ open: true, message: 'Failed to switch chaos mode', severity: 'warning' });
    }
  }, [syncTuningFromDiagnostics]);

  const handleModeChange = (event: SelectChangeEvent<ChaosMode>) => {
    const nextMode = event.target.value as ChaosMode;
    void applyChaosMode(nextMode);
  };
  
  const onResize = (_event: unknown, { size }: { size: { width: number; height: number } }) => {
    setDrawerWidth(size.width);
  };

  const handleFailureRateChange = (_event: Event, value: number | number[]) => {
    setFailureRatePct(Array.isArray(value) ? value[0] : value);
  };

  const handleFailureRateCommit = (_event: unknown, value: number | number[]) => {
    const next = Array.isArray(value) ? value[0] : value;
    void applyChaosSettings({ failureRatePct: next });
  };

  const handleLatencyChange = (_event: Event, value: number | number[]) => {
    setLatencyMs(Array.isArray(value) ? value[0] : value);
  };

  const handleLatencyCommit = (_event: unknown, value: number | number[]) => {
    const next = Array.isArray(value) ? value[0] : value;
    void applyChaosSettings({ latencyMs: next });
  };

  const handleJitterChange = (_event: Event, value: number | number[]) => {
    setJitterMs(Array.isArray(value) ? value[0] : value);
  };

  const handleJitterCommit = (_event: unknown, value: number | number[]) => {
    const next = Array.isArray(value) ? value[0] : value;
    void applyChaosSettings({ jitterMs: next });
  };

  const handleCopy = useCallback(async () => {
    const host = serverInfo?.host || '127.0.0.1';
    const port = serverInfo?.port;
    if (!port) {
      setToast({ open: true, message: 'SMTP listener is not available yet', severity: 'warning' });
      return;
    }
    try {
      await navigator.clipboard.writeText(`${host}:${port}`);
      setToast({ open: true, message: 'SMTP host copied', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to copy SMTP host', severity: 'warning' });
    }
  }, [serverInfo?.host, serverInfo?.port]);

  const handleCopySample = useCallback(async () => {
    const host = serverInfo?.host || '127.0.0.1';
    const port = serverInfo?.port;
    if (!port) {
      setToast({ open: true, message: 'SMTP listener is not available yet', severity: 'warning' });
      return;
    }
    const sample = [
      `SMTP_HOST=${host}`,
      `SMTP_PORT=${port}`,
      'SMTP_TLS=false',
      'SMTP_AUTH=none',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(sample);
      setToast({ open: true, message: 'Sample SMTP settings copied', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to copy sample settings', severity: 'warning' });
    }
  }, [serverInfo?.host, serverInfo?.port]);

  const handleCopySnippet = useCallback(async (snippet: string, message: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setToast({ open: true, message, severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to copy snippet', severity: 'warning' });
    }
  }, []);

  const handleStopChaos = useCallback(async () => {
    try {
      const result = await window.electronAPI.stopChaos();
      await refreshDiagnostics();
      setToast({
        open: true,
        message: result.stoppedCount > 0
          ? `Stopped ${result.stoppedCount} active experiment(s)`
          : 'No active chaos experiments to stop',
        severity: result.stoppedCount > 0 ? 'success' : 'info',
      });
    } catch {
      setToast({ open: true, message: 'Failed to stop active experiments', severity: 'warning' });
    }
  }, [refreshDiagnostics]);

  const handleClearInbox = useCallback(() => {
    setClearInboxDialogOpen(true);
  }, []);

  const handleConfirmClearInbox = useCallback(async () => {
    try {
      await window.electronAPI.clearEmails();
      setItems([]);
      setSelected(null);
      setClearInboxDialogOpen(false);
      await refreshDiagnostics();
      setToast({ open: true, message: 'Inbox cleared', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to clear inbox', severity: 'warning' });
    }
  }, [refreshDiagnostics]);

  const handleCancelClearInbox = useCallback(() => {
    setClearInboxDialogOpen(false);
  }, []);

  const handleCopyDiagnostics = useCallback(async () => {
    try {
      const payload = diagnostics || (await window.electronAPI.getDiagnostics());
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setToast({ open: true, message: 'Diagnostics copied', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to copy diagnostics', severity: 'warning' });
    }
  }, [diagnostics]);

  const handleCycleChaosMode = useCallback(() => {
    const currentIndex = chaosModes.indexOf(chaosMode);
    const nextMode = chaosModes[(currentIndex + 1) % chaosModes.length];
    void applyChaosMode(nextMode);
  }, [chaosMode, applyChaosMode]);

  const smtpDisplay = serverInfo?.port
    ? `${serverInfo.host}:${serverInfo.port}`
    : serverError
      ? 'Unavailable'
      : 'Starting...';
  const chaosAppliedConnections = diagnostics?.chaosAppliedConnections ?? 0;
  const totalConnections = diagnostics?.totalConnections ?? 0;
  const chaosEffectiveness = totalConnections > 0
    ? Math.round((chaosAppliedConnections / totalConnections) * 100)
    : 0;
  const chaosEffectivenessSummary = totalConnections > 0
    ? `Chaos applied on ${chaosEffectiveness}% of connections (${chaosAppliedConnections}/${totalConnections})`
    : 'No connections yet';
  const isCompactSidebar = windowHeight < 860;
  const effectiveFailureRatePct =
    typeof diagnostics?.effectiveFailureRatePct === 'number'
      ? diagnostics.effectiveFailureRatePct
      : chaosMode === 'HEALTHY'
        ? 0
        : failureRatePct;

  const term = searchTerm.trim().toLowerCase();
  const filteredItems = term
    ? items.filter((item) => {
        const headerValues = item.headers ? Object.values(item.headers).flat().join(' ') : '';
        const haystack = [
          item.subject,
          item.from,
          item.reason ?? '',
          headerValues,
        ].join(' ').toLowerCase();
        return haystack.includes(term);
      })
    : items;

  const host = serverInfo?.host || '127.0.0.1';
  const port = serverInfo?.port ?? null;
  const hasActiveSmtpListener = port !== null;
  const snippetConfig = {
    nodemailer: {
      label: 'Node (Nodemailer)',
      code: hasActiveSmtpListener
        ? [
            'const transport = nodemailer.createTransport({',
            `  host: '${host}',`,
            `  port: ${port},`,
            '  secure: false,',
            '  ignoreTLS: true,',
            '});',
          ].join('\n')
        : [
            'const transport = nodemailer.createTransport({',
            `  host: '${host}',`,
            '  port: Number(process.env.SMTP_PORT), // set from SMTPanic SMTP Config',
            '  secure: false,',
            '  ignoreTLS: true,',
            '});',
          ].join('\n'),
    },
    django: {
      label: 'Django',
      code: hasActiveSmtpListener
        ? [
            "EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'",
            `EMAIL_HOST = '${host}'`,
            `EMAIL_PORT = ${port}`,
            'EMAIL_USE_TLS = False',
          ].join('\n')
        : [
            "EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'",
            `EMAIL_HOST = '${host}'`,
            "EMAIL_PORT = int(os.environ['SMTP_PORT'])  # set from SMTPanic SMTP Config",
            'EMAIL_USE_TLS = False',
          ].join('\n'),
    },
    rails: {
      label: 'Rails',
      code: hasActiveSmtpListener
        ? [
            'config.action_mailer.smtp_settings = {',
            `  address: '${host}',`,
            `  port: ${port},`,
            '  enable_starttls_auto: false',
            '}',
          ].join('\n')
        : [
            'config.action_mailer.smtp_settings = {',
            `  address: '${host}',`,
            "  port: ENV.fetch('SMTP_PORT').to_i, # set from SMTPanic SMTP Config",
            '  enable_starttls_auto: false',
            '}',
          ].join('\n'),
    },
  };

  const handleNextEmail = useCallback(
    (direction: 1 | -1) => {
      if (filteredItems.length === 0) return;
      const currentIndex = filteredItems.findIndex((item) => item.id === selected?.id);
      const nextIndex = currentIndex === -1 ? 0 : (currentIndex + direction + filteredItems.length) % filteredItems.length;
      handleSelectEmail(filteredItems[nextIndex]);
    },
    [filteredItems, selected?.id],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target.isContentEditable) {
        return;
      }

      if (event.key === 'j') {
        event.preventDefault();
        handleNextEmail(1);
      } else if (event.key === 'k') {
        event.preventDefault();
        handleNextEmail(-1);
      } else if (event.key === 'c') {
        event.preventDefault();
        handleCopy();
      } else if (event.key === 'm') {
        event.preventDefault();
        handleCycleChaosMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCopy, handleCycleChaosMode, handleNextEmail]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          display: 'flex',
          height: '100dvh',
          overflow: 'hidden',
          background:
            theme.palette.mode === 'dark'
              ? 'radial-gradient(circle at 15% 10%, rgba(20,184,166,0.16), transparent 28%), radial-gradient(circle at 80% 12%, rgba(245,158,11,0.18), transparent 34%), #070b14'
              : 'radial-gradient(circle at 15% 10%, rgba(15,118,110,0.14), transparent 28%), radial-gradient(circle at 80% 12%, rgba(245,158,11,0.14), transparent 34%), #eff6ff',
        }}
      >
        <ResizableBox
          width={drawerWidth}
          height={windowHeight}
          axis="x"
          minConstraints={[300, windowHeight]}
          maxConstraints={[800, windowHeight]}
          onResize={onResize}
          resizeHandles={['e']}
          handle={<CustomResizeHandle />}
        >
          <Box
            sx={{
              width: drawerWidth,
              height: '100%',
              minHeight: 0,
              bgcolor: theme.palette.mode === 'dark' ? 'rgba(15,23,42,0.9)' : 'rgba(255,255,255,0.85)',
              backdropFilter: 'blur(14px)',
              borderRight: 1,
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Toolbar sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 'auto', py: isCompactSidebar ? 0.75 : 1.25 }}>
              <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
                SMTPanic
              </Typography>
              <IconButton onClick={colorMode.toggleColorMode}>
                {theme.palette.mode === 'dark' ? <LightModeOutlined /> : <DarkModeOutlined />}
              </IconButton>
            </Toolbar>
            <Divider />
            <Box
              sx={{
                flexGrow: 1,
                minHeight: 0,
                overflowY: 'auto',
                pb: 2,
                scrollbarGutter: 'stable',
                scrollbarWidth: 'thin',
                scrollbarColor:
                  theme.palette.mode === 'dark'
                    ? 'rgba(148,163,184,0.5) transparent'
                    : 'rgba(100,116,139,0.5) transparent',
                '&::-webkit-scrollbar': {
                  width: 10,
                },
                '&::-webkit-scrollbar-track': {
                  background: 'transparent',
                },
                '&::-webkit-scrollbar-thumb': {
                  borderRadius: 999,
                  border: '2px solid transparent',
                  backgroundClip: 'padding-box',
                  backgroundColor:
                    theme.palette.mode === 'dark'
                      ? 'rgba(148,163,184,0.3)'
                      : 'rgba(100,116,139,0.3)',
                },
                '&:hover::-webkit-scrollbar-thumb': {
                  backgroundColor:
                    theme.palette.mode === 'dark'
                      ? 'rgba(148,163,184,0.58)'
                      : 'rgba(100,116,139,0.58)',
                },
                '&::-webkit-scrollbar-corner': {
                  background: 'transparent',
                },
              }}
            >
              {!isCompactSidebar && (
                <Box sx={{ px: 2, pt: 2 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  border: 1,
                  borderColor: 'divider',
                  background:
                    theme.palette.mode === 'dark'
                      ? 'linear-gradient(120deg, rgba(20,184,166,0.2), rgba(56,189,248,0.15))'
                      : 'linear-gradient(120deg, rgba(15,118,110,0.14), rgba(2,132,199,0.12))',
                }}
              >
                <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 1.1 }}>
                  Chaos Control
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {chaosModeConfig[chaosMode].icon}
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {chaosModeConfig[chaosMode].label}
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {chaosEffectivenessSummary}
                </Typography>
              </Paper>
                </Box>
              )}
              <Box sx={{ p: isCompactSidebar ? 1.25 : 2 }}>
              <FormControl fullWidth>
                <InputLabel id="chaos-mode-label">Chaos Mode</InputLabel>
                <Select<ChaosMode>
                  labelId="chaos-mode-label"
                  id="chaos-mode-select"
                  value={chaosMode}
                  label="Chaos Mode"
                  onChange={handleModeChange}
                  renderValue={(value: ChaosMode) => (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {chaosModeConfig[value].icon}
                      {chaosModeConfig[value].label}
                    </Box>
                  )}
                >
                  {Object.entries(chaosModeConfig).map(([modeKey, { label, icon }]) => (
                    <MenuItem key={modeKey} value={modeKey}>
                      <ListItemIcon>{icon}</ListItemIcon>
                      <ListItemText primary={label} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {isCompactSidebar && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  {chaosEffectivenessSummary}
                </Typography>
              )}
              </Box>
              <Box sx={{ px: isCompactSidebar ? 1.25 : 2, pb: isCompactSidebar ? 1.25 : 2 }}>
              <Stack spacing={1.2}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: isCompactSidebar ? 1.25 : 2,
                    borderColor: 'divider',
                    background:
                      theme.palette.mode === 'dark'
                        ? 'linear-gradient(180deg, rgba(15,23,42,0.95), rgba(15,23,42,0.78))'
                        : 'linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,250,252,0.9))',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: chaosTuningOpen ? 1 : 0 }}>
                    <Typography variant="subtitle2">
                      Chaos Tuning
                    </Typography>
                    <Button size="small" variant="text" onClick={() => setChaosTuningOpen((prev) => !prev)}>
                      {chaosTuningOpen ? 'Hide' : 'Show'}
                    </Button>
                  </Box>
                  {chaosTuningOpen && (
                  <Stack spacing={1.2}>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Chaos Chance: {effectiveFailureRatePct}%{chaosMode === 'HEALTHY' ? ' (disabled in Normal Operation)' : ''}
                      </Typography>
                      <Slider
                        value={failureRatePct}
                        onChange={handleFailureRateChange}
                        onChangeCommitted={handleFailureRateCommit}
                        min={0}
                        max={100}
                        step={5}
                        valueLabelDisplay="auto"
                        disabled={chaosMode === 'HEALTHY'}
                        sx={{ mx: 1.5, width: 'calc(100% - 24px)' }}
                      />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Base Latency: {latencyMs}ms{chaosMode !== 'LATENCY' ? ' (available in Latency + Jitter mode)' : ''}
                      </Typography>
                      <Slider
                        value={latencyMs}
                        onChange={handleLatencyChange}
                        onChangeCommitted={handleLatencyCommit}
                        min={0}
                        max={3000}
                        step={50}
                        valueLabelDisplay="auto"
                        disabled={chaosMode !== 'LATENCY'}
                        sx={{ mx: 1.5, width: 'calc(100% - 24px)' }}
                      />
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Jitter: ±{jitterMs}ms
                      </Typography>
                      <Slider
                        value={jitterMs}
                        onChange={handleJitterChange}
                        onChangeCommitted={handleJitterCommit}
                        min={0}
                        max={1500}
                        step={25}
                        valueLabelDisplay="auto"
                        disabled={chaosMode !== 'LATENCY'}
                        sx={{ mx: 1.5, width: 'calc(100% - 24px)' }}
                      />
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'flex-start' }}>
                      <Button size="small" variant="outlined" color="warning" onClick={handleStopChaos}>
                        Stop active chaos
                      </Button>
                    </Box>
                  </Stack>
                  )}
                </Paper>

                <Paper
                  variant="outlined"
                  sx={{
                    p: isCompactSidebar ? 1.25 : 2,
                    borderColor: 'divider',
                    background:
                      theme.palette.mode === 'dark'
                        ? 'linear-gradient(180deg, rgba(15,23,42,0.95), rgba(15,23,42,0.78))'
                        : 'linear-gradient(180deg, rgba(255,255,255,0.96), rgba(248,250,252,0.9))',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    SMTP Config
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {smtpDisplay}
                  </Typography>
                  {serverError && (
                    <Alert severity="error" sx={{ mb: 1.5 }}>
                      <Box component="span" sx={{ fontWeight: 700 }}>SMTP listener failed ({serverError.code}):</Box>{' '}
                      {serverError.message}
                    </Alert>
                  )}
                  {typeof diagnostics?.emailCount === 'number' && typeof diagnostics?.maxEmails === 'number' && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      Stored emails: {diagnostics.emailCount}/{diagnostics.maxEmails}
                    </Typography>
                  )}
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button size="small" variant="outlined" onClick={handleCopy}>
                      Copy host:port
                    </Button>
                    <Button size="small" variant="outlined" onClick={handleCopySample}>
                      Copy sample settings
                    </Button>
                    <Button size="small" variant="outlined" onClick={handleCopyDiagnostics}>
                      Copy diagnostics
                    </Button>
                  </Box>
                </Paper>

                <Paper
                  variant="outlined"
                  sx={{
                    p: isCompactSidebar ? 1.25 : 2,
                    borderColor: 'error.main',
                    background: theme.palette.mode === 'dark' ? 'rgba(127,29,29,0.18)' : 'rgba(254,242,242,0.92)',
                  }}
                >
                  <Typography variant="subtitle2" color="error.main" sx={{ mb: 0.5 }}>
                    Danger Zone
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                    Clearing the inbox permanently removes local captured items.
                  </Typography>
                  <Button size="small" variant="outlined" color="error" onClick={handleClearInbox} fullWidth>
                    Clear inbox
                  </Button>
                </Paper>
              </Stack>
              </Box>
              <Divider />
              <List sx={{ pb: 1 }}>
              {filteredItems.length === 0 && term ? (
                <ListItem sx={{ px: 2, py: 1.5 }}>
                  <ListItemText
                    primary={`No results for "${searchTerm.trim()}"`}
                    secondary="Try subject, sender, failure reason, or headers."
                    primaryTypographyProps={{ fontWeight: 600 }}
                  />
                </ListItem>
              ) : (
                filteredItems.map((item) => (
                  <ListItem key={item.id} disablePadding>
                    <ListItemButton
                      selected={selected?.id === item.id}
                      onClick={() => handleSelectEmail(item)}
                      sx={{
                        borderLeft: 4,
                        borderColor: item.status === 'FAILED' ? 'error.main' : 'success.main',
                      }}
                    >
                      <ListItemText
                        primary={item.subject}
                        secondary={`${item.from} · ${item.status}`}
                        primaryTypographyProps={{ noWrap: true, fontWeight: 'medium' }}
                        secondaryTypographyProps={{ noWrap: true }}
                      />
                      <Tooltip title={new Date(item.timestamp).toLocaleString()}>
                        <Typography variant="caption" sx={{ ml: 1, color: 'text.disabled' }}>
                          {formatRelativeTime(item.timestamp, nowMs)}
                        </Typography>
                      </Tooltip>
                    </ListItemButton>
                  </ListItem>
                ))
              )}
              </List>
            </Box>
          </Box>
        </ResizableBox>
        
        <Box
          component="main"
          sx={{
            flexGrow: 1,
            p: 3,
            height: '100%',
            boxSizing: 'border-box',
            overflow: 'hidden',
            width: `calc(100% - ${drawerWidth}px)`,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
          }}
        >
          {items.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <TextField
                fullWidth
                variant="outlined"
                placeholder="Search by subject, from, or headers..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  ),
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    backdropFilter: 'blur(8px)',
                    backgroundColor: theme.palette.mode === 'dark' ? 'rgba(15,23,42,0.7)' : 'rgba(255,255,255,0.85)',
                  },
                }}
              />
            </Box>
          )}
          <Box sx={{ flexGrow: 1, minHeight: 0 }}>
            {selected ? (
              <Paper
                elevation={4}
                sx={{
                  height: '100%',
                  minHeight: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  backgroundColor: theme.palette.mode === 'dark' ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.93)',
                  backdropFilter: 'blur(10px)',
                }}
              >
              <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper' }}>
                <Typography variant="h5" component="h2" gutterBottom>
                  {selected.subject}
                </Typography>
                {selected.status === 'FAILED' ? (
                  <Alert severity="error" icon={<ReportProblem fontSize="inherit" />}>
                    <Box component="span" sx={{ fontWeight: 'bold' }}>Failure reason:</Box> {selected.reason}
                  </Alert>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    <Box component="span" sx={{ fontWeight: 'bold' }}>From:</Box> {selected.from}
                  </Typography>
                )}
              </Box>
              
              <Box sx={{ borderBottom: 1, borderColor: 'divider', position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper' }}>
                <Tabs value={emailTab} onChange={(_e, newValue) => setEmailTab(newValue)} aria-label="email content tabs">
                  <Tab label="Body" value="body" disabled={selected.status !== 'DELIVERED'} />
                  <Tab label="Headers" value="headers" disabled={selected.status !== 'DELIVERED'} />
                  <Tab label="Log" value="log" icon={<Dns />} iconPosition="start" />
                </Tabs>
              </Box>

              {emailTab === 'body' && (
                selected.status === 'DELIVERED' ? (
                  <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1, '& a': { color: 'primary.main' } }} 
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(selected.html) }} 
                  />
                ) : (
                  <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1 }}>
                    <Alert severity="info">
                      Message body is unavailable because delivery failed before acceptance.
                    </Alert>
                  </Box>
                )
              )}
              {emailTab === 'headers' && (
                selected.status === 'DELIVERED' ? (
                  <TableContainer component={Box} sx={{ overflowY: 'auto', flexGrow: 1 }}>
                    {(!selected.headers || Object.keys(selected.headers).length === 0) && (
                      <Box sx={{ p: 2 }}>
                        <Typography color="text.secondary">
                          No headers were captured for this message.
                        </Typography>
                      </Box>
                    )}
                    
                    {selected.headers && Object.keys(selected.headers).length > 0 && (
                      <Table stickyHeader size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Header</TableCell>
                            <TableCell>Value</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {Object.entries(selected.headers).map(([key, value]) => (
                            <TableRow key={key} sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                              <TableCell component="th" scope="row" sx={{ fontWeight: 'medium', verticalAlign: 'top' }}>
                                {key}
                              </TableCell>
                              <TableCell sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{Array.isArray(value) ? value.join('\n') : value}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </TableContainer>
                ) : (
                  <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1 }}>
                    <Alert severity="info">
                      Message headers are unavailable because delivery failed before acceptance.
                    </Alert>
                  </Box>
                )
              )}
               {emailTab === 'log' && (
                <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1, bgcolor: 'background.paper' }}>
                  {selected.conversationLog ? (
                    <Box component="pre" sx={{ margin: 0, fontFamily: monoFontFamily, fontSize: '0.875rem' }}>
                      {selected.conversationLog.split('\n').map((line, index) => {
                        const trimmed = line.trimEnd();
                        const isServer = trimmed.startsWith('S:');
                        const isClient = trimmed.startsWith('C:');
                        const isData = trimmed.startsWith('D:');
                        const color = isServer
                          ? 'success.main'
                          : isClient
                            ? 'info.main'
                            : isData
                              ? 'warning.main'
                              : 'text.primary';
                        return (
                          <Box key={`${trimmed}-${index}`} component="div" sx={{ color }}>
                            {trimmed}
                          </Box>
                        );
                      })}
                    </Box>
                  ) : (
                    <Box component="pre" sx={{ margin: 0, fontFamily: monoFontFamily, fontSize: '0.875rem' }}>
                      {JSON.stringify(selected, null, 2)}
                    </Box>
                  )}
                </Box>
              )}
              </Paper>
            ) : items.length === 0 ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'text.secondary', textAlign: 'center' }}>
              <Inbox sx={{ fontSize: 60, mb: 2 }} />
              <Typography variant="h6">Your inbox is empty</Typography>
              <Typography variant="body2">Emails sent to the chaos engine will appear here.</Typography>
              <Paper elevation={2} sx={{ mt: 3, p: 2, maxWidth: 520, width: '100%', textAlign: 'left' }}>
                <Typography variant="subtitle1" sx={{ mb: 1 }}>
                  Quick start
                </Typography>
                {!hasActiveSmtpListener && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    SMTP listener unavailable. Resolve the SMTP Config error, then copy host:port.
                  </Alert>
                )}
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                  {Object.entries(snippetConfig).map(([key, snippet]) => (
                    <Button
                      key={key}
                      size="small"
                      variant={quickSnippet === key ? 'contained' : 'outlined'}
                      onClick={() => setQuickSnippet(key as 'nodemailer' | 'django' | 'rails')}
                    >
                      {snippet.label}
                    </Button>
                  ))}
                </Box>
                <Box
                  component="pre"
                  sx={{
                    margin: 0,
                    backgroundColor: 'background.default',
                    borderRadius: 1,
                    p: 2,
                    fontFamily: monoFontFamily,
                    fontSize: '0.875rem',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {snippetConfig[quickSnippet].code}
                </Box>
                <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() =>
                      handleCopySnippet(
                        snippetConfig[quickSnippet].code,
                        `${snippetConfig[quickSnippet].label} snippet copied`
                      )
                    }
                  >
                    Copy snippet
                  </Button>
                  <Button size="small" variant="outlined" onClick={handleCopy}>
                    Copy host:port
                  </Button>
                </Box>
              </Paper>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'text.secondary', textAlign: 'center' }}>
              <Typography variant="h6">Select an email</Typography>
              <Typography variant="body2">Choose an item from the list to view details.</Typography>
              <Paper elevation={2} sx={{ mt: 3, p: 2, maxWidth: 520, width: '100%', textAlign: 'left' }}>
                <Typography variant="subtitle1" sx={{ mb: 1 }}>
                  Quick start
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                  {Object.entries(snippetConfig).map(([key, snippet]) => (
                    <Button
                      key={key}
                      size="small"
                      variant={quickSnippet === key ? 'contained' : 'outlined'}
                      onClick={() => setQuickSnippet(key as 'nodemailer' | 'django' | 'rails')}
                    >
                      {snippet.label}
                    </Button>
                  ))}
                </Box>
                <Box
                  component="pre"
                  sx={{
                    margin: 0,
                    backgroundColor: 'background.default',
                    borderRadius: 1,
                    p: 2,
                    fontFamily: monoFontFamily,
                    fontSize: '0.875rem',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {snippetConfig[quickSnippet].code}
                </Box>
              </Paper>
              </Box>
            )}
          </Box>
        </Box>
      </Box>
      <Dialog open={clearInboxDialogOpen} onClose={handleCancelClearInbox}>
        <DialogTitle>Clear inbox?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            This will permanently remove all captured messages from the local inbox.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelClearInbox}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => void handleConfirmClearInbox()}>
            Clear inbox
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={toast.open}
        autoHideDuration={4500}
        onClose={() => setToast((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setToast((prev) => ({ ...prev, open: false }))}
          severity={toast.severity}
          variant="filled"
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}
