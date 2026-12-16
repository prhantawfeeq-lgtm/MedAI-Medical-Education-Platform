import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CentralConfigProvider } from './context/CentralConfigContext.tsx';
import { LanguageProvider } from './context/LanguageContext.tsx';
import { EntitlementProvider } from './context/EntitlementContext.tsx';
import { FirebaseMemoryProvider } from './context/FirebaseMemoryContext.tsx';
import { OfflineStudyProvider } from './context/OfflineStudyContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <CentralConfigProvider>
      <LanguageProvider>
        <EntitlementProvider>
          <FirebaseMemoryProvider>
            <OfflineStudyProvider>
              <App />
            </OfflineStudyProvider>
          </FirebaseMemoryProvider>
        </EntitlementProvider>
      </LanguageProvider>
    </CentralConfigProvider>
  </ErrorBoundary>
);
