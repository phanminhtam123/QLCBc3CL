import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { FirestoreErrorInfo, firebaseConfig } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Đã xảy ra lỗi không mong muốn.';
    let isQuotaError = false;

    try {
      const parsed = JSON.parse(error.message) as FirestoreErrorInfo;
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota exceeded')) {
          isQuotaError = true;
          message =
            'Hệ thống lưu trữ đám mây tạm thời hết hạn mức miễn phí trong ngày (sẽ tự đặt lại vào ngày mai).';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          message =
            'Không có quyền truy cập dữ liệu đám mây. Vui lòng đăng nhập lại bằng tài khoản Google đã xác thực email.';
        } else {
          message = parsed.error;
        }
      }
    } catch {
      if (message.toLowerCase().includes('quota exceeded')) {
        isQuotaError = true;
      }
    }

    return { hasError: true, message, isQuotaError };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9FA] p-6 dark:bg-[#111317]">
        <div className="w-full max-w-lg rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#191C22]">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
            <div>
              <h1 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Đã xảy ra lỗi kết nối dữ liệu
              </h1>
              <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-400">
                {this.state.message}
              </p>
              {this.state.isQuotaError && (
                <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
                  Bạn có thể kiểm tra hạn mức tại{' '}
                  <a
                    href={upgradeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-red-700 underline dark:text-red-400"
                  >
                    Firebase Console
                  </a>
                  .
                </p>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                Tải lại ứng dụng
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
