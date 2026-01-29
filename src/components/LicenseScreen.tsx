import { useState } from 'react';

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
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      <div className="w-full max-w-md p-8 bg-white rounded-lg shadow-2xl">
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">⚰️</div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Postmortem</h1>
          <p className="text-gray-600">Enter your license key to continue</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="license" className="block text-sm font-medium text-gray-700 mb-2">
              License Key
            </label>
            <input
              id="license"
              type="text"
              value={licenseKey}
              onChange={handleInputChange}
              onPaste={handlePaste}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              className="w-full px-4 py-3 text-center text-lg font-mono border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              disabled={isValidating}
              autoFocus
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={licenseKey.length < 19 || isValidating}
            className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors duration-200"
          >
            {isValidating ? 'Validating...' : 'Activate License'}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-gray-200 text-center">
          <p className="text-sm text-gray-600">
            Don't have a license?{' '}
            <a 
              href="#" 
              onClick={(e) => {
                e.preventDefault();
                window.electronAPI.openExternal('https://gumroad.com/postmortem');
              }}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              Purchase here
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
