import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './ui/App.js';
import './ui/theme.css';
import './ui/a11y.css';
import './ui/print.css';
import { registerServiceWorker } from './pwa/register.js';
registerServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
