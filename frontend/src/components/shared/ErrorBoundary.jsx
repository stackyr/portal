import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { isChunkLoadError, reloadOnceForStaleAssets } from '../../utils/lazyWithRetry';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, reloading: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('STACKYR Runtime Error:', error, info);
    if (isChunkLoadError(error) && reloadOnceForStaleAssets()) {
      this.setState({ reloading: true });
    }
  }

  render() {
    if (this.state.reloading) {
      return null;
    }
    if (this.state.hasError) {
      const chunkErr = isChunkLoadError(this.state.error);
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--app-background)] text-[var(--text-primary)]">
          <div className="liquid-glass max-w-md w-full p-8 text-center space-y-4 overflow-hidden">
            <div className="w-14 h-14 mx-auto rounded-full flex items-center justify-center bg-red-500/15 border border-red-400/30 text-red-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold">
              {chunkErr ? 'New Portal Update Ready' : 'STACKYR OS Encountered an Error'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] break-words">
              {chunkErr
                ? 'A newer version of STACKYR OS was deployed or your network briefly dropped. Reload to load the latest view.'
                : this.state.error?.message || 'An unexpected rendering issue occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="water-pill px-5 py-2.5 text-sm font-medium mx-auto"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
