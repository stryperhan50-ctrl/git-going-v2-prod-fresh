
import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }

    private handleReload = () => {
        window.location.reload();
    };

    public render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 notranslate" translate="no">
                    <div className="bg-red-900/20 border border-red-500/50 rounded-xl p-8 max-w-lg w-full text-center shadow-2xl backdrop-blur-md">
                        <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-6" />

                        <h1 className="text-2xl font-bold text-white mb-2">
                            <span>System Error Detected</span>
                        </h1>

                        <p className="text-red-200 mb-6 font-mono text-sm bg-black/40 p-4 rounded text-left overflow-auto max-h-48">
                            <span>{this.state.error?.message || "An unknown error has occurred."}</span>
                        </p>

                        <p className="text-gray-400 mb-8 text-sm">
                            <span>This might be a temporary rendering error. Please try refreshing the page.</span>
                        </p>

                        <button
                            onClick={this.handleReload}
                            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-6 rounded-lg flex items-center justify-center gap-2 transition-colors"
                        >
                            <RefreshCw className="w-5 h-5" />
                            <span>Reload Page</span>
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
