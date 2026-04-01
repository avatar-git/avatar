"use client";

import ErrorRecovery from "@/components/ui/ErrorRecovery";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center px-4">
      <ErrorRecovery
        error={error.message || "An unexpected error occurred."}
        onRetry={reset}
        onGoBack={() => { window.location.href = "/"; }}
        suggestions={[
          "Refresh the page and try again",
          "Clear your browser cache and reload",
          "Try using a different browser (Chrome 113+ recommended)",
          "Ensure WebGL 2.0 is enabled in your browser settings",
        ]}
      />
    </div>
  );
}
