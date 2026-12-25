/**
 * Kooshi for iPhone: a web page that is put on the home screen. Only there it starts, because Safari
 * forgets what an ordinary page has saved after a week without a visit.
 */
import '../platform/older-browsers';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { Install } from './Install';
import { openStorage } from './storage';

const isOnHomeScreen =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const isApple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

if (isOnHomeScreen || isApple)
  // Keeps the page on the phone, so it opens without the internet.
  void navigator.serviceWorker?.register('sw.js').catch(() => {});

if (isOnHomeScreen) {
  await openStorage();
  await import('../main');
} else createRoot(document.getElementById('root')!).render(<Install isApple={isApple} />);
