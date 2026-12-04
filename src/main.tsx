import { createRoot } from 'react-dom/client';
import '@fontsource-variable/jetbrains-mono'; // bundled: works offline
import './tokens.css';
import './app.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);
