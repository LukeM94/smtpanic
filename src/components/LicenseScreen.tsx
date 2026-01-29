import { useState } from 'react';
import {
  Container,
  Box,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Link,
  Paper,
} from '@mui/material';

interface LicenseScreenProps {
  onLicenseValidated: () => void;
}

export default function LicenseScreen({ onLicenseValidated }: LicenseScreenProps) {
  const [licenseKey, setLicenseKey] = useState('');
  const [error, setError] = useState('');
  const [isValidating, setIsValidating] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    
    // Auto-format with dashes
    value = value.replace(/-/g, '');
    if (value.length > 0) {
      const parts = [];
      for (let i = 0; i < value.length; i += 4) {
        parts.push(value.substring(i, i + 4));
      }
      value = parts.join('-');
    }
    
    // Limit to 19 chars (XXXX-XXXX-XXXX-XXXX)
    if (value.length <= 19) {
      setLicenseKey(value);
      setError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsValidating(true);

    try {
      const isValid = await window.electronAPI.validateLicense(licenseKey);
      
      if (isValid) {
        onLicenseValidated();
      } else {
        setError('Invalid license key. Please check and try again.');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
      console.error('License validation error:', err);
    } finally {
      setIsValidating(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    const cleaned = pastedText.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    handleInputChange({ target: { value: cleaned } } as React.ChangeEvent<HTMLInputElement>);
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #232526 0%, #414345 100%)',
      }}
    >
      <Container maxWidth="xs">
        <Paper elevation={12} sx={{ p: 4, borderRadius: 2 }}>
          <Box sx={{ textAlign: 'center', mb: 3 }}>
            <Typography variant="h2" component="div" sx={{ mb: 2 }}>
              ⚰️
            </Typography>
            <Typography variant="h4" component="h1" gutterBottom>
              Postmortem
            </Typography>
            <Typography color="text.secondary">
              Enter your license key to continue
            </Typography>
          </Box>

          <form onSubmit={handleSubmit}>
            <TextField
              id="license"
              label="License Key"
              value={licenseKey}
              onChange={handleInputChange}
              onPaste={handlePaste}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              fullWidth
              disabled={isValidating}
              autoFocus
              margin="normal"
              inputProps={{
                style: { textAlign: 'center', fontFamily: 'monospace', fontSize: '1.2rem' }
              }}
            />

            {error && (
              <Alert severity="error" sx={{ mt: 2, mb: 1 }}>
                {error}
              </Alert>
            )}

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={licenseKey.length < 19 || isValidating}
              sx={{ mt: 2, py: 1.5 }}
            >
              {isValidating ? <CircularProgress size={24} color="inherit" /> : 'Activate License'}
            </Button>
          </form>

          <Box sx={{ mt: 3, pt: 3, borderTop: 1, borderColor: 'divider', textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Don't have a license?{' '}
              <Link
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  window.electronAPI.openExternal('https://gumroad.com/postmortem');
                }}
              >
                Purchase here
              </Link>
            </Typography>
          </Box>
        </Paper>
      </Container>
    </Box>
  );
}
