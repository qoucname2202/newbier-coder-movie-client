/**
 * @file ErrorBoundary.tsx
 * @description Reusable React Error Boundary providing resilient error recovery,
 * structured contextual logging, and accessible fallback UI.
 */

import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import Link from 'next/link';
import { FaExclamationTriangle, FaHome, FaRedoAlt } from 'react-icons/fa';
import { createLogger } from '@/utils/logger';
import styles from '@/styles/FormatPage.module.css';

const logger = createLogger('ErrorBoundary');

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Catches unexpected rendering errors in child component trees and renders
 * a user-friendly recovery view without exposing internal stack traces.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    logger.error('Unhandled UI rendering error caught by ErrorBoundary', {
      action: 'RENDER_ERROR',
      errorName: error.name,
      componentStackLength: errorInfo.componentStack?.length ?? 0,
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.fallbackTitle ?? 'Đã có sự cố hiển thị';
    const message =
      this.props.fallbackMessage ??
      'Hệ thống gặp lỗi ngoài ý muốn khi hiển thị nội dung. Vui lòng thử tải lại.';

    return (
      <div className={styles.stateContainer} role="alert" aria-live="assertive">
        <FaExclamationTriangle className={styles.stateIcon} aria-hidden="true" />
        <h2 className={styles.stateTitle}>{title}</h2>
        <p className={styles.stateDesc}>{message}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button type="button" className={styles.actionBtn} onClick={this.handleReset}>
            <FaRedoAlt aria-hidden="true" />
            <span>Thử lại</span>
          </button>
          <Link href="/" className={styles.actionBtn} style={{ background: '#334155' }}>
            <FaHome aria-hidden="true" />
            <span>Về trang chủ</span>
          </Link>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
