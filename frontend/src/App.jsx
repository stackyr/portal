import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import ErrorBoundary from './components/shared/ErrorBoundary';
import ToastContainer from './components/ui/ToastContainer';
import { AuthProvider } from './contexts/AuthContext';
import { DivisionProvider } from './contexts/DivisionContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { DataProvider } from './contexts/DataContext';
import AppRouter from './app/router';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <DivisionProvider>
            <ThemeProvider>
              <ToastProvider>
                <DataProvider>
                  <AppRouter />
                  <ToastContainer />
                </DataProvider>
              </ToastProvider>
            </ThemeProvider>
          </DivisionProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
