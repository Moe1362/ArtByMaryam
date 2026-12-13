import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
import './lower.css';

// No StrictMode: the hero owns a WebGL context and an animation loop.
createRoot(document.getElementById('root')!).render(
  <App />,
);
