import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[ErrorBoundary] Subsystem caught error:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div role="alert" data-tone="red" className="cp-panel p-6 text-center max-w-lg mx-auto my-12">
          <div className="flex justify-center mb-3">
            <span className="p-3 bg-cyber-red/10 border border-cyber-red/40 rounded-full text-cyber-red animate-led">
              <AlertTriangle className="w-7 h-7" aria-hidden />
            </span>
          </div>
          <h2 className="font-hud font-bold text-sm text-cyber-red tracking-[0.18em] uppercase mb-1">
            {this.props.fallbackTitle || 'SUBSYSTEM RUNTIME FAULT'}
          </h2>
          <p className="text-xs text-cyber-mu mb-4">
            An isolated component failure occurred. Core proxy shielding remains unaffected.
          </p>
          <pre className="bg-black/60 border border-cyber-line p-3 rounded text-[11px] text-cyber-red/90 text-left overflow-x-auto mb-4 whitespace-pre-wrap break-words">
            {this.state.error?.message || 'Unknown runtime error'}
          </pre>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <button type="button" className="cp-btn" data-tone="ghost" onClick={() => this.setState({ hasError: false, error: null })}>
              Retry render
            </button>
            <button type="button" className="cp-btn" data-tone="red" onClick={() => window.location.reload()}>
              <RefreshCw className="w-3.5 h-3.5" aria-hidden /> Reboot UI
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
