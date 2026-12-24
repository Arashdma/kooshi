import './platform/older-browsers';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ToastProvider } from './components/Toast';
import { isApp } from './platform/storage';
import './styles.css';

document.body.classList.toggle('app', isApp);

createRoot(document.getElementById('root')!).render(
  <ToastProvider>
    <App />
  </ToastProvider>,
);
