import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Storefront render error:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F5F1] px-6 text-center">
          <div className="max-w-md bg-white border border-[#E3E1DA] p-8">
            <h1 className="font-serif text-3xl text-[#1F2421] mb-3">
              Something went wrong
            </h1>
            <p className="text-sm text-[#5F6662] mb-6 leading-relaxed">
              We encountered an unexpected display issue. Please reload the page or return
              to the storefront home.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.href = '/';
              }}
              className="px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
