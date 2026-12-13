import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import './lower.css';

// A refresh always starts at the top of the page, not where the reader left off.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
window.scrollTo(0, 0);
window.addEventListener('pageshow', () => window.scrollTo(0, 0));

// No StrictMode: the hero owns a WebGL context and an animation loop.
createRoot(document.getElementById('root')!).render(
  <App />,
);
