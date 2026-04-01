"use client";

import { useState, useRef, useCallback } from "react";

/**
 * DescriptionCapture — Chat-style UI for description-based avatar generation.
 *
 * Allows users to describe their desired avatar in natural language,
 * generate it, preview the result, and iteratively refine.
 */

interface DescriptionCaptureProps {
  apiKey: string;
  baseUrl?: string;
  projectId: string;
  onAvatarReady?: (glbUrl: string, jobId: string) => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "system";
  content: string;
  timestamp: Date;
}

type GenerationStatus = "idle" | "generating" | "ready" | "error";

export default function DescriptionCapture({
  apiKey,
  baseUrl = "https://api.morphaze.com/v1",
  projectId,
  onAvatarReady,
}: DescriptionCaptureProps) {
  const [description, setDescription] = useState("");
  const [refinement, setRefinement] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "system",
      content:
        "Describe the face you want to create. Include details like face shape, features, skin tone, and any distinguishing characteristics.",
      timestamp: new Date(),
    },
  ]);
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const addMessage = useCallback((role: "user" | "system", content: string) => {
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      role,
      content,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, msg]);
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);

  const apiRequest = useCallback(
    async (path: string, body: Record<string, unknown>) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { message?: string }).message ?? `Request failed: ${res.status}`);
      }
      return res.json();
    },
    [apiKey, baseUrl]
  );

  const pollJob = useCallback(
    async (jobId: string): Promise<{ status: string; glbUrl?: string }> => {
      const maxAttempts = 60;
      for (let i = 0; i < maxAttempts; i++) {
        const res = await fetch(`${baseUrl}/api/text-to-avatar/status/${jobId}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        const data = await res.json();
        if (data.status === "completed") return data;
        if (data.status === "failed") throw new Error("Generation failed");
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("Generation timed out");
    },
    [apiKey, baseUrl]
  );

  const handleGenerate = useCallback(async () => {
    if (!description.trim()) return;

    addMessage("user", description);
    setStatus("generating");
    setErrorMsg("");

    try {
      addMessage("system", "Generating your avatar...");
      const result = await apiRequest("/api/text-to-avatar", {
        description,
        orgId: "default",
        projectId,
      });

      setCurrentJobId(result.jobId);
      const completed = await pollJob(result.jobId);

      setGlbUrl(completed.glbUrl ?? null);
      setStatus("ready");
      addMessage("system", "Your avatar is ready! You can refine it by describing changes below.");
      onAvatarReady?.(completed.glbUrl ?? "", result.jobId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Generation failed";
      setStatus("error");
      setErrorMsg(msg);
      addMessage("system", `Error: ${msg}`);
    }

    setDescription("");
  }, [description, projectId, addMessage, apiRequest, pollJob, onAvatarReady]);

  const handleRefine = useCallback(async () => {
    if (!refinement.trim() || !currentJobId) return;

    addMessage("user", `Refine: ${refinement}`);
    setStatus("generating");
    setErrorMsg("");

    try {
      addMessage("system", "Applying refinements...");
      const result = await apiRequest("/generate/refine", {
        jobId: currentJobId,
        refinement,
        orgId: "default",
      });

      setCurrentJobId(result.jobId);
      const completed = await pollJob(result.jobId);

      setGlbUrl(completed.glbUrl ?? null);
      setStatus("ready");
      addMessage("system", "Refinement applied! Continue describing changes or accept the result.");
      onAvatarReady?.(completed.glbUrl ?? "", result.jobId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Refinement failed";
      setStatus("error");
      setErrorMsg(msg);
      addMessage("system", `Error: ${msg}`);
    }

    setRefinement("");
  }, [refinement, currentJobId, addMessage, apiRequest, pollJob, onAvatarReady]);

  return (
    <div style={containerStyle}>
      {/* Chat messages */}
      <div style={chatAreaStyle}>
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              ...messageBubbleStyle,
              alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              backgroundColor: msg.role === "user" ? "#2563eb" : "#1e1e2e",
            }}
          >
            <span style={{ fontSize: 13, color: "#ccc" }}>{msg.content}</span>
          </div>
        ))}
        {status === "generating" && (
          <div style={{ ...messageBubbleStyle, alignSelf: "flex-start", backgroundColor: "#1e1e2e" }}>
            <span style={{ fontSize: 13, color: "#888" }}>Processing...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Preview area placeholder */}
      {glbUrl && status === "ready" && (
        <div style={previewAreaStyle}>
          <span style={{ color: "#888", fontSize: 12 }}>
            Avatar preview: {glbUrl}
          </span>
        </div>
      )}

      {/* Input area */}
      <div style={inputAreaStyle}>
        {status === "idle" || status === "error" ? (
          <>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleGenerate()}
              placeholder="Describe the face you want to create..."
              style={inputStyle}
            />
            <button
              onClick={handleGenerate}
              disabled={!description.trim()}
              style={buttonStyle}
            >
              Generate
            </button>
          </>
        ) : (
          <>
            <input
              type="text"
              value={refinement}
              onChange={(e) => setRefinement(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRefine()}
              placeholder="Describe refinements (e.g., 'make the jaw narrower')..."
              style={inputStyle}
              disabled={status === "generating"}
            />
            <button
              onClick={handleRefine}
              disabled={!refinement.trim() || status === "generating"}
              style={buttonStyle}
            >
              Refine
            </button>
          </>
        )}
      </div>

      {errorMsg && (
        <div style={{ padding: "8px 16px", color: "#e55", fontSize: 12 }}>
          {errorMsg}
        </div>
      )}
    </div>
  );
}

// ── Styles ─────────────────────────────────────────────────────────

const containerStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  height: "100%",
  backgroundColor: "#0a0a0a",
  color: "#fff",
  fontFamily: "system-ui, sans-serif",
};

const chatAreaStyle: React.CSSProperties = {
  flex: 1,
  overflowY: "auto",
  padding: 16,
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const messageBubbleStyle: React.CSSProperties = {
  maxWidth: "80%",
  padding: "10px 14px",
  borderRadius: 12,
};

const previewAreaStyle: React.CSSProperties = {
  height: 80,
  margin: "0 16px",
  borderRadius: 8,
  border: "1px solid #333",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#111",
};

const inputAreaStyle: React.CSSProperties = {
  display: "flex",
  gap: 8,
  padding: 16,
  borderTop: "1px solid #222",
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: "10px 14px",
  borderRadius: 8,
  border: "1px solid #333",
  backgroundColor: "#111",
  color: "#fff",
  fontSize: 14,
  outline: "none",
};

const buttonStyle: React.CSSProperties = {
  padding: "10px 20px",
  borderRadius: 8,
  border: "none",
  backgroundColor: "#2563eb",
  color: "#fff",
  fontSize: 14,
  cursor: "pointer",
  fontWeight: 600,
};
