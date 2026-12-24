import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ToastProvider } from './components/Toast';
import { isMacApp } from './platform/storage';
import './styles.css';

document.body.classList.toggle('mac-app', isMacApp);

createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <App />
  </ToastProvider>,
);
