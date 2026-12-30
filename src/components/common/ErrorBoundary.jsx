// dhanish — 30-12-2026: Global React ErrorBoundary for graceful runtime error recovery

import React from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Uncaught UI error:', error, info?.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-16 text-center bg-[#FAF7F5] text-[#1E1A1D]">
          <div className="max-w-md bg-white border border-[#EDE4E6] rounded-3xl p-8 shadow-xs space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C43B55]">
              Something went wrong
            </p>
            <h1 className="text-2xl font-bold text-[#1E1A1D]">
              We couldn&apos;t load this section
            </h1>
            <p className="text-xs text-[#6E6368] leading-relaxed">
              An unexpected display error occurred. Your bag and saved items are safe. Please try again or return to the homepage.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-5 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <Link
                to="/"
                onClick={this.handleReset}
                className="px-5 py-2.5 rounded-full border border-[#EDE4E6] bg-white hover:border-[#E85D75] text-[#1E1A1D] text-xs font-semibold transition-colors"
              >
                Go Home
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
