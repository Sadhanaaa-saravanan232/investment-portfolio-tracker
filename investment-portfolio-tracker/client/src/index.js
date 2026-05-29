// client/src/index.js
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
// Removed React.StrictMode to prevent double rendering of charts
root.render(<App />);