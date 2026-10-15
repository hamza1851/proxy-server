import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { DashboardProvider } from './context/DashboardContext.js';
import { ToastProvider } from './components/common/Toast.js';
import { AppContent } from './App.js';
import './styles/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find the root element');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ToastProvider>
      <DashboardProvider>
        <AppContent />
      </DashboardProvider>
    </ToastProvider>
  </React.StrictMode>
);
