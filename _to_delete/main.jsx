import { createRoot } from 'react-dom/client';

import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource/noto-serif/greek-400.css';
import '@fontsource/noto-serif/greek-400-italic.css';
import '@fontsource-variable/geist/wght.css';
import './styles.css';

import App from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
