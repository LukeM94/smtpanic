import { useState, useEffect, useMemo, useRef, useCallback, forwardRef } from 'react';
import DOMPurify from 'dompurify';
import type { EmailItem, ChaosMode } from './types';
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
  Chip,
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
} from '@mui/icons-material';

// Extend window for the secure Electron API
declare global {
  interface Window {
    electronAPI: {
      onEmailUpdate: (callback: (item: EmailItem) => void) => void;
      onServerReady: (callback: (info: { host: string; port: number | null }) => void) => void;
      fetchInitialEmails: () => Promise<EmailItem[]>;
      getServerInfo: () => Promise<{ host: string; port: number | null }>;
      setChaosMode: (mode: ChaosMode) => void;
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
          // palette values for light mode
          primary: {
            main: '#3f51b5',
          },
          secondary: {
            main: '#f50057',
          },
          background: {
            default: '#f4f6f8',
            paper: '#ffffff',
          },
        }
      : {
          // palette values for dark mode
          primary: {
            main: '#90caf9',
          },
          secondary: {
            main: '#f48fb1',
          },
          background: {
            default: '#121212',
            paper: '#1d1d1d',
          },
        }),
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: { fontSize: '2.5rem', fontWeight: 700 },
    h2: { fontSize: '2rem', fontWeight: 600 },
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 8,
        },
      },
    },
  },
});


const initialDrawerWidth = 320;

const chaosModeConfig = {
  HEALTHY: { label: 'Normal Operation', icon: <CheckCircle color="success" />, color: 'success' },
  TIMEOUT: { label: 'Timeout (Hang)', icon: <HourglassEmpty color="warning" />, color: 'warning' },
  DROP: { label: 'Network Drop', icon: <Error color="error" />, color: 'error' },
  REJECT: { label: 'Hard Reject (554)', icon: <DoNotDisturb color="secondary" />, color: 'secondary' },
};

const chaosModes = Object.keys(chaosModeConfig) as ChaosMode[];

const formatRelativeTime = (timestamp: Date | string) => {
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const diffMs = date.getTime() - Date.now();
  const diffSeconds = Math.round(diffMs / 1000);
  const absSeconds = Math.abs(diffSeconds);

  if (absSeconds < 60) {
    return diffSeconds === 0 ? 'just now' : `${diffSeconds}s`;
  }

  const diffMinutes = Math.round(diffSeconds / 60);
  const absMinutes = Math.abs(diffMinutes);
  if (absMinutes < 60) {
    return `${diffMinutes}m`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  const absHours = Math.abs(diffHours);
  if (absHours < 24) {
    return `${diffHours}h`;
  }

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d`;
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
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const [drawerWidth, setDrawerWidth] = useState(initialDrawerWidth);
  const [windowHeight, setWindowHeight] = useState<number>(typeof window !== 'undefined' ? window.innerHeight : 800);
  const [searchTerm, setSearchTerm] = useState('');
  const [emailTab, setEmailTab] = useState<'body' | 'headers' | 'log'>('body');
  const [serverInfo, setServerInfo] = useState<{ host: string; port: number | null } | null>(null);
  const previousPortRef = useRef<number | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'info' | 'warning' | 'success' }>({
    open: false,
    message: '',
    severity: 'info',
  });
  const [quickSnippet, setQuickSnippet] = useState<'nodemailer' | 'django' | 'rails'>('nodemailer');

  const handleSelectEmail = (item: EmailItem) => {
    setSelected(item);
    // Default to 'log' for failed items, 'body' for delivered, but only if the log exists
    if (item.status === 'FAILED' && item.conversationLog) {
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

  useEffect(() => {
    const handleResize = () => setWindowHeight(window.innerHeight);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    window.electronAPI.onEmailUpdate((item: EmailItem) => {
      // console.log('Received email update in renderer:', item); // Keep this for now
      setItems((prev) => [item, ...prev]);
    });

    window.electronAPI.onServerReady((info) => {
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
    });

    window.electronAPI.getServerInfo().then((info) => {
      if (info.port !== null) {
        previousPortRef.current = info.port;
      }
      setServerInfo(info);
    });

    window.electronAPI.fetchInitialEmails().then((initialItems) => {
      setItems(initialItems);
    });

    return () => {
      window.electronAPI.removeAllListeners();
    };
  }, []);

  const handleModeChange = (event: SelectChangeEvent<ChaosMode>) => {
    const mode = event.target.value as ChaosMode;
    setChaosMode(mode);
    window.electronAPI.setChaosMode(mode);
  };
  
  const onResize = (_event: unknown, { size }: { size: { width: number; height: number } }) => {
    setDrawerWidth(size.width);
  };

  const handleCopy = useCallback(async () => {
    const host = serverInfo?.host || '127.0.0.1';
    const port = serverInfo?.port || 1025;
    try {
      await navigator.clipboard.writeText(`${host}:${port}`);
      setToast({ open: true, message: 'SMTP host copied', severity: 'success' });
    } catch {
      setToast({ open: true, message: 'Failed to copy SMTP host', severity: 'warning' });
    }
  }, [serverInfo?.host, serverInfo?.port]);

  const handleCopySample = useCallback(async () => {
    const host = serverInfo?.host || '127.0.0.1';
    const port = serverInfo?.port || 1025;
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

  const handleCycleChaosMode = useCallback(() => {
    const currentIndex = chaosModes.indexOf(chaosMode);
    const nextMode = chaosModes[(currentIndex + 1) % chaosModes.length];
    setChaosMode(nextMode);
    window.electronAPI.setChaosMode(nextMode);
  }, [chaosMode]);

  const smtpDisplay = serverInfo?.port
    ? `${serverInfo.host}:${serverInfo.port}`
    : 'Starting...';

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
  const port = serverInfo?.port || 1025;
  const snippetConfig = {
    nodemailer: {
      label: 'Node (Nodemailer)',
      code: [
        'const transport = nodemailer.createTransport({',
        `  host: '${host}',`,
        `  port: ${port},`,
        '  secure: false,',
        '  ignoreTLS: true,',
        '});',
      ].join('\n'),
    },
    django: {
      label: 'Django',
      code: [
        "EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'",
        `EMAIL_HOST = '${host}'`,
        `EMAIL_PORT = ${port}`,
        'EMAIL_USE_TLS = False',
      ].join('\n'),
    },
    rails: {
      label: 'Rails',
      code: [
        'config.action_mailer.smtp_settings = {',
        `  address: '${host}',`,
        `  port: ${port},`,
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
      <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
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
              height: '100vh',
              bgcolor: 'background.paper',
              borderRight: 1,
              borderColor: 'divider',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Toolbar sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 'auto', py: 1 }}>
              <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
                ⚰️ Postmortem
              </Typography>
              <IconButton onClick={colorMode.toggleColorMode}>
                {theme.palette.mode === 'dark' ? <LightModeOutlined /> : <DarkModeOutlined />}
              </IconButton>
            </Toolbar>
            <Divider />
            <Box sx={{ p: 2 }}>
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
            </Box>
            <Box sx={{ px: 2, pb: 2 }}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  SMTP Config
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                  {smtpDisplay}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button size="small" variant="outlined" onClick={handleCopy}>
                    Copy host:port
                  </Button>
                  <Button size="small" variant="outlined" onClick={handleCopySample}>
                    Copy sample settings
                  </Button>
                </Box>
              </Paper>
            </Box>
            <Divider />
            <List sx={{ flexGrow: 1, overflowY: 'auto' }}>
              {filteredItems.map((item) => (
                <ListItem key={item.id} disablePadding>
                  <ListItemButton
                    selected={selected?.id === item.id}
                    onClick={() => handleSelectEmail(item)}
                    sx={{
                      borderLeft: 4,
                      borderColor: item.status === 'FAILED' ? 'error.main' : 'success.main',
                    }}
                  >
                    <ListItemIcon sx={{ mr: 2 }}>
                      <Chip
                        label={item.status}
                        color={item.status === 'FAILED' ? 'error' : 'success'}
                        size="small"
                        sx={{ minWidth: '70px' }}
                      />
                    </ListItemIcon>
                    <ListItemText
                      primary={item.subject}
                      secondary={item.from}
                      primaryTypographyProps={{ noWrap: true, fontWeight: 'medium' }}
                      secondaryTypographyProps={{ noWrap: true }}
                    />
                    <Tooltip title={new Date(item.timestamp).toLocaleString()}>
                      <Typography variant="caption" sx={{ ml: 1, color: 'text.disabled' }}>
                        {formatRelativeTime(item.timestamp)}
                      </Typography>
                    </Tooltip>
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        </ResizableBox>
        
        <Box
          component="main"
          sx={{ flexGrow: 1, bgcolor: 'background.default', p: 3, height: '100vh', overflowY: 'hidden', width: `calc(100% - ${drawerWidth}px)` }}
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
              />
            </Box>
          )}
          {selected ? (
            <Paper elevation={4} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper' }}>
                <Typography variant="h5" component="h2" gutterBottom>
                  {selected.subject}
                </Typography>
                {selected.status === 'FAILED' ? (
                  <Alert severity="error" icon={<ReportProblem fontSize="inherit" />}>
                    <Box component="span" sx={{ fontWeight: 'bold' }}>Cause of Death:</Box> {selected.reason}
                  </Alert>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    <Box component="span" sx={{ fontWeight: 'bold' }}>From:</Box> {selected.from}
                  </Typography>
                )}
              </Box>
              
              <Box sx={{ borderBottom: 1, borderColor: 'divider', position: 'sticky', top: 0, zIndex: 1, bgcolor: 'background.paper' }}>
                <Tabs value={emailTab} onChange={(_e, newValue) => setEmailTab(newValue)} aria-label="email content tabs">
                  {selected.status === 'DELIVERED' && <Tab label="Body" value="body" />}
                  {selected.status === 'DELIVERED' && <Tab label="Headers" value="headers" />}
                  <Tab label="Log" value="log" icon={<Dns />} iconPosition="start" />
                </Tabs>
              </Box>

              {emailTab === 'body' && selected.status === 'DELIVERED' && (
                <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1, '& a': { color: 'primary.main' } }} 
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(selected.html) }} 
                />
              )}
              {emailTab === 'headers' && selected.status === 'DELIVERED' && (
                <TableContainer component={Box} sx={{ overflowY: 'auto', flexGrow: 1 }}>
                  {/* Debug info */}
                  {(!selected.headers || Object.keys(selected.headers).length === 0) && (
                    <Box sx={{ p: 2 }}>
                      <Typography color="text.secondary">
                        No headers found. Debug info:
                      </Typography>
                      <Typography variant="body2" component="pre" sx={{ mt: 1, fontFamily: 'monospace', fontSize: '0.8rem' }}>
                        {JSON.stringify({ 
                          hasHeaders: !!selected.headers, 
                          headersType: typeof selected.headers,
                          headerKeys: selected.headers ? Object.keys(selected.headers) : null,
                          headersContent: selected.headers 
                        }, null, 2)}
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
              )}
               {emailTab === 'log' && (
                <Box sx={{ p: 2, overflowY: 'auto', flexGrow: 1, bgcolor: 'background.paper' }}>
                  {selected.conversationLog ? (
                    <Box component="pre" sx={{ margin: 0, fontFamily: 'monospace', fontSize: '0.875rem' }}>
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
                    <Box component="pre" sx={{ margin: 0, fontFamily: 'monospace', fontSize: '0.875rem' }}>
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
                    fontFamily: 'monospace',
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
            </Box>
          )}
        </Box>
      </Box>
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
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
