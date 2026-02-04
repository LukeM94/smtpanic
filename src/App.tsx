import { useState, useEffect, useMemo, forwardRef } from 'react';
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
  IconButton,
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
      fetchInitialEmails: () => Promise<EmailItem[]>;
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

  const filteredItems = useMemo(() => {
    return items.filter((item) =>
      item.subject.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [items, searchTerm]);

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
            <Toolbar sx={{ borderBottom: 1, borderColor: 'divider' }}>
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
            <Divider />
            <List sx={{ flexGrow: 1, overflowY: 'auto' }}>
              {filteredItems.map((item) => (
                <ListItem key={item.id} disablePadding>
                  <ListItemButton selected={selected?.id === item.id} onClick={() => handleSelectEmail(item)}>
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
                    <Typography variant="caption" sx={{ ml: 1, color: 'text.disabled' }}>
                      {new Date(item.timestamp).toLocaleTimeString()}
                    </Typography>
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
                placeholder="Search by subject..."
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
              <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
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
              
              <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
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
                  <Box component="pre" sx={{ margin: 0, fontFamily: 'monospace', fontSize: '0.875rem' }}>
                    {JSON.stringify(selected, null, 2)}
                  </Box>
                </Box>
              )}
            </Paper>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'text.secondary', textAlign: 'center' }}>
              <Inbox sx={{ fontSize: 60, mb: 2 }} />
              <Typography variant="h6">Your inbox is empty</Typography>
              <Typography variant="body2">Emails sent to the chaos engine will appear here.</Typography>
            </Box>
          )}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
