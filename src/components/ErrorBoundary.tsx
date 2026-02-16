import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('SMTPanic Error:', error, errorInfo);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'background.default',
            p: 2,
          }}
        >
          <Paper elevation={6} sx={{ width: '100%', maxWidth: 560, p: 4 }}>
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
              SMTPanic hit an unexpected error
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              The app can usually recover with a restart.
            </Typography>
            <Box
              component="pre"
              sx={{
                m: 0,
                mb: 3,
                p: 1.5,
                borderRadius: 1,
                border: 1,
                borderColor: 'error.main',
                bgcolor: 'rgba(239,68,68,0.12)',
                color: 'error.main',
                fontSize: '0.8rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {this.state.error?.message || 'Unknown error'}
            </Box>
            <Button variant="contained" onClick={this.handleReload}>
              Restart Application
            </Button>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}
