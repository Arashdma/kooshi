import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ToastProvider } from './components/Toast';
import { isMacApp } from './platform/storage';
import './styles.css';

const darkMode = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => document.documentElement.classList.toggle('dark', darkMode.matches);
applyTheme();
darkMode.addEventListener('change', applyTheme);
document.body.classList.toggle('mac-app', isMacApp);

createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <App />
  </ToastProvider>,
);
