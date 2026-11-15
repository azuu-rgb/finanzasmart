import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import { AuthProvider } from './features/auth/AuthContext';
import { cargarConfig } from './lib/config/config';
import './shared/ui/estilos.css';

cargarConfig().then(() => {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter>
    </React.StrictMode>,
  );
});
