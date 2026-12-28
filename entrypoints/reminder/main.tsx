import '../styles.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Reminder } from './Reminder';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><Reminder /></React.StrictMode>,
);
