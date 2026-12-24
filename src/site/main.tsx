/** The app inside the landing page: the real pages with made-up data, kept in memory only. */
import '../main';
import './site.css';

/** The landing page plays the sounds. */
addEventListener('click', (event) => {
  if ((event.target as Element).closest('button')) parent.postMessage('kooshi:tap', '*');
});
