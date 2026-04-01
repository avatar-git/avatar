"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";

export default function SignupPage() {
  const router = useRouter();
  const { signUpWithEmail, signInWithGoogle, signInWithGitHub, loading, error } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (password.length < 8) {
      setLocalError("Password must be at least 8 characters.");
      return;
    }

    try {
      await signUpWithEmail(email, password, name);
      setSuccess(true);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Sign up failed");
    }
  }

  async function handleOAuth(provider: "google" | "github") {
    try {
      if (provider === "google") await signInWithGoogle();
      else await signInWithGitHub();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "OAuth failed");
    }
  }

  const displayError = localError || error;

  if (success) {
    return (
      <div className="w-full max-w-[400px] text-center">
        <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-[24px] font-bold text-[#1D1D1F] mb-2">Check your email</h1>
        <p className="text-[15px] text-[#6E6E73] mb-6">
          We sent a confirmation link to <span className="font-medium text-[#1D1D1F]">{email}</span>.
          Click the link to activate your account.
        </p>
        <Link
          href="/login"
          className="inline-flex h-[44px] px-6 items-center justify-center rounded-[12px] bg-[#1D1D1F] text-white text-[15px] font-medium hover:bg-[#2D2D2F] transition-colors"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[400px]">
      <h1 className="text-[28px] font-bold text-[#1D1D1F] tracking-tight text-center mb-2">
        Create your account
      </h1>
      <p className="text-[15px] text-[#6E6E73] text-center mb-8">
        Start creating 3D avatars for free.
      </p>

      {/* OAuth Providers */}
      <div className="flex flex-col gap-3 mb-6">
        <button
          type="button"
          onClick={() => handleOAuth("google")}
          disabled={loading}
          className="flex items-center justify-center gap-3 w-full h-[48px] rounded-[12px] border border-black/[0.08] bg-white text-[#1D1D1F] text-[15px] font-medium hover:bg-[#F5F5F7] transition-colors disabled:opacity-50"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
          Continue with Google
        </button>
        <button
          type="button"
          onClick={() => handleOAuth("github")}
          disabled={loading}
          className="flex items-center justify-center gap-3 w-full h-[48px] rounded-[12px] border border-black/[0.08] bg-white text-[#1D1D1F] text-[15px] font-medium hover:bg-[#F5F5F7] transition-colors disabled:opacity-50"
        >
          <svg className="w-5 h-5" fill="#1D1D1F" viewBox="0 0 24 24"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>
          Continue with GitHub
        </button>
      </div>

      {/* Divider */}
      <div className="flex items-center gap-4 mb-6">
        <div className="flex-1 h-px bg-black/[0.08]" />
        <span className="text-[12px] text-[#6E6E73] font-medium uppercase tracking-wider">or</span>
        <div className="flex-1 h-px bg-black/[0.08]" />
      </div>

      {/* Email Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label htmlFor="name" className="block text-[13px] text-[#6E6E73] mb-1.5">
            Full Name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="w-full h-[48px] px-4 rounded-[12px] border border-black/[0.08] bg-white text-[#1D1D1F] text-[15px] placeholder:text-[#6E6E73]/50 focus:outline-none focus:ring-2 focus:ring-[#1D1D1F]/20 transition-shadow"
          />
        </div>
        <div>
          <label htmlFor="email" className="block text-[13px] text-[#6E6E73] mb-1.5">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full h-[48px] px-4 rounded-[12px] border border-black/[0.08] bg-white text-[#1D1D1F] text-[15px] placeholder:text-[#6E6E73]/50 focus:outline-none focus:ring-2 focus:ring-[#1D1D1F]/20 transition-shadow"
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-[13px] text-[#6E6E73] mb-1.5">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 8 characters"
            className="w-full h-[48px] px-4 rounded-[12px] border border-black/[0.08] bg-white text-[#1D1D1F] text-[15px] placeholder:text-[#6E6E73]/50 focus:outline-none focus:ring-2 focus:ring-[#1D1D1F]/20 transition-shadow"
          />
        </div>

        {displayError && (
          <p className="text-[13px] text-red-600 bg-red-50 rounded-[8px] px-3 py-2">
            {displayError}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-[48px] rounded-[12px] bg-[#1D1D1F] text-white text-[15px] font-medium hover:bg-[#2D2D2F] transition-colors disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>

        <p className="text-[12px] text-[#6E6E73] text-center">
          By signing up, you agree to our Terms of Service and Privacy Policy.
        </p>
      </form>

      {/* Footer link */}
      <div className="mt-6 text-center">
        <Link
          href="/login"
          className="text-[14px] text-[#1D1D1F] hover:underline"
        >
          Already have an account? <span className="font-medium">Sign in</span>
        </Link>
      </div>
    </div>
  );
}
