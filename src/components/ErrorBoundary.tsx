import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Postmortem Error:', error, errorInfo);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="h-screen flex items-center justify-center bg-gray-900 text-white">
          <div className="text-center p-8 max-w-md">
            <h1 className="text-4xl mb-4">⚰️</h1>
            <h2 className="text-2xl font-bold mb-2">Postmortem Crashed</h2>
            <p className="text-gray-400 mb-4">
              Ironic, isn't it? The chaos tool encountered unexpected chaos.
            </p>
            <div className="bg-red-900/50 border border-red-700 rounded p-3 mb-6 text-left">
              <code className="text-sm text-red-300">
                {this.state.error?.message || 'Unknown error'}
              </code>
            </div>
            <button
              onClick={this.handleReload}
              className="bg-blue-600 hover:bg-blue-700 px-6 py-2 rounded font-semibold transition-colors"
            >
              Restart Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
