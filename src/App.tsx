import { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';
import type { EmailItem, ChaosMode } from './types';
import LicenseScreen from './components/LicenseScreen';

// Extend window for the secure Electron API
declare global {
  interface Window {
    electronAPI: {
      onEmailUpdate: (callback: (item: EmailItem) => void) => void;
      setChaosMode: (mode: ChaosMode) => void;
      removeAllListeners: () => void;
      validateLicense: (key: string) => Promise<boolean>;
      checkLicense: () => Promise<string | null>;
      removeLicense: () => Promise<boolean>;
      openExternal: (url: string) => void;
    };
  }
}

export default function App() {
  const [items, setItems] = useState<EmailItem[]>([]);
  const [selected, setSelected] = useState<EmailItem | null>(null);
  const [chaosMode, setChaosMode] = useState<ChaosMode>('HEALTHY');
  const [isLicensed, setIsLicensed] = useState<boolean | null>(null);

  useEffect(() => {
    // Check for existing license on mount
    const checkExistingLicense = async () => {
      const license = await window.electronAPI.checkLicense();
      setIsLicensed(!!license);
    };
    
    checkExistingLicense();
  }, []);

  useEffect(() => {
    if (isLicensed) {
      // Use secure IPC API
      window.electronAPI.onEmailUpdate((item: EmailItem) => {
        setItems((prev) => [item, ...prev]);
      });

      return () => {
        window.electronAPI.removeAllListeners();
      };
    }
  }, [isLicensed]);

  const handleModeChange = (mode: ChaosMode) => {
    setChaosMode(mode);
    window.electronAPI.setChaosMode(mode);
  };

  const handleLicenseValidated = () => {
    setIsLicensed(true);
  };

  // Show loading state while checking license
  if (isLicensed === null) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-900">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  // Show license screen if not licensed
  if (!isLicensed) {
    return <LicenseScreen onLicenseValidated={handleLicenseValidated} />;
  }

  // Show main app if licensed
  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 font-sans">
      {/* Sidebar */}
      <div className="w-80 border-r bg-white flex flex-col">
        <div className="p-4 border-b bg-gray-100">
          <h1 className="font-bold text-lg mb-2">⚰️ Postmortem</h1>
          
          <label className="text-xs font-bold text-gray-500 uppercase">Chaos Mode</label>
          <select 
            value={chaosMode}
            onChange={(e) => handleModeChange(e.target.value as ChaosMode)}
            className="w-full mt-1 p-2 border rounded text-sm bg-white"
          >
            <option value="HEALTHY">🟢 Normal Operation</option>
            <option value="TIMEOUT">🟡 Timeout (Hang)</option>
            <option value="DROP">🔴 Network Drop</option>
            <option value="REJECT">⛔ Hard Reject (554)</option>
          </select>
        </div>

        <div className="overflow-y-auto flex-1">
          {items.map((item) => (
            <div 
              key={item.id} 
              onClick={() => setSelected(item)}
              className={`p-3 border-b cursor-pointer hover:bg-blue-50 ${selected?.id === item.id ? 'bg-blue-100 border-l-4 border-blue-500' : ''}`}
            >
              <div className="flex justify-between items-center mb-1">
                 <span className={`text-xs font-bold px-1.5 rounded ${item.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                   {item.status}
                 </span>
                 <span className="text-xs text-gray-400">
                   {new Date(item.timestamp).toLocaleTimeString()}
                 </span>
              </div>
              <div className="font-semibold text-sm truncate">{item.subject}</div>
              <div className="text-xs text-gray-500 truncate">{item.from}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Viewer */}
      <div className="flex-1 flex flex-col bg-gray-50 p-6">
        {selected ? (
          <div className="bg-white shadow rounded-lg h-full flex flex-col overflow-hidden">
            <div className="p-6 border-b">
               <h2 className="text-2xl font-bold mb-2">{selected.subject}</h2>
               
               {selected.status === 'FAILED' ? (
                 <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded">
                   <strong>Cause of Death:</strong> {selected.reason}
                 </div>
               ) : (
                 <div className="text-sm text-gray-600">
                   <strong>From:</strong> {selected.from}
                 </div>
               )}
            </div>
            
            {/* Safe HTML Rendering */}
            <div className="flex-1 p-6 overflow-auto">
               <div 
                 dangerouslySetInnerHTML={{ 
                   __html: DOMPurify.sanitize(selected.html) 
                 }} 
               />
            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-gray-400">
            Select an event to investigate
          </div>
        )}
      </div>
    </div>
  );
}
