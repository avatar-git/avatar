"use client";

import Card from "@/components/ui/Card";

const INSTALL = `npm install @morphaze/avatar-sdk`;

const TYPESCRIPT_EXAMPLE = `import { MorphazeClient } from '@morphaze/avatar-sdk';

const client = new MorphazeClient({
  apiKey: process.env.MORPHAZE_API_KEY!,
});

// Create avatar from photo
const avatar = await client.createAvatar({
  photo: photoFile,
  mode: 'standard_3view',
  outputFormat: 'glb',
});

// Poll for completion
const result = await client.waitForCompletion(avatar.jobId);
console.log('Avatar URL:', result.glbUrl);
console.log('VRM URL:', result.vrmUrl);`;

const REACT_EXAMPLE = `import { MorphazeProvider, AvatarCreator } from '@morphaze/avatar-sdk/react';

function App() {
  return (
    <MorphazeProvider apiKey={process.env.NEXT_PUBLIC_MORPHAZE_KEY!}>
      <AvatarCreator
        mode="standard_3view"
        onComplete={(avatar) => {
          console.log('Created:', avatar.glbUrl);
        }}
        onError={(error) => {
          console.error('Failed:', error.message);
        }}
      />
    </MorphazeProvider>
  );
}`;

const IFRAME_EXAMPLE = `<!-- Embed the Morphaze avatar creator -->
<iframe
  src="https://embed.morphaze.com?key=YOUR_API_KEY&mode=standard_3view"
  width="100%"
  height="600"
  frameborder="0"
  allow="camera"
  sandbox="allow-scripts allow-same-origin allow-forms"
></iframe>

<script>
  window.addEventListener('message', (event) => {
    if (event.data.type === 'morphaze:avatar:complete') {
      console.log('Avatar URL:', event.data.glbUrl);
    }
  });
</script>`;

const WEBHOOK_EXAMPLE = `// Express.js webhook handler
import express from 'express';
import { verifyWebhookSignature } from '@morphaze/avatar-sdk';

const app = express();

app.post('/webhooks/morphaze', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['x-morphaze-signature'] as string;
  const valid = verifyWebhookSignature(req.body, signature, process.env.WEBHOOK_SECRET!);

  if (!valid) {
    return res.status(401).send('Invalid signature');
  }

  const event = JSON.parse(req.body.toString());

  switch (event.type) {
    case 'avatar.processing.completed':
      console.log('Avatar ready:', event.data.glbUrl);
      break;
    case 'avatar.processing.failed':
      console.error('Processing failed:', event.data.error);
      break;
  }

  res.status(200).send('OK');
});`;

interface CodeBlockProps {
  title: string;
  language: string;
  code: string;
}

function CodeBlock({ title, language, code }: CodeBlockProps) {
  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-slate-400 font-medium">{title}</p>
        <button
          type="button"
          onClick={handleCopy}
          className="text-[10px] text-slate-500 hover:text-white transition-colors focus:outline-none px-2 py-1 rounded hover:bg-white/[0.04]"
        >
          Copy
        </button>
      </div>
      <div className="bg-black/40 rounded-lg p-4 overflow-x-auto">
        <pre className="text-sm text-slate-300 font-mono whitespace-pre">
          <code data-language={language}>{code}</code>
        </pre>
      </div>
    </div>
  );
}

export default function SdkPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">SDK Quick Start</h1>
        <p className="text-slate-400 text-sm mt-1">
          Integrate Morphaze avatar creation into your application.
        </p>
      </div>

      {/* Installation */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Installation</h2>
        <Card>
          <div className="bg-black/40 rounded-lg p-4">
            <pre className="text-sm text-green-400 font-mono">{INSTALL}</pre>
          </div>
        </Card>
      </section>

      {/* TypeScript */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">TypeScript</h2>
        <Card>
          <CodeBlock title="Create an avatar programmatically" language="typescript" code={TYPESCRIPT_EXAMPLE} />
        </Card>
      </section>

      {/* React */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">React</h2>
        <Card>
          <CodeBlock title="Drop-in React component" language="tsx" code={REACT_EXAMPLE} />
        </Card>
      </section>

      {/* iframe */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Iframe Embed</h2>
        <Card>
          <CodeBlock title="Embed in any web page" language="html" code={IFRAME_EXAMPLE} />
        </Card>
      </section>

      {/* Webhooks */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Webhook Handler</h2>
        <Card>
          <CodeBlock title="Verify and handle webhook events" language="typescript" code={WEBHOOK_EXAMPLE} />
        </Card>
      </section>

      {/* Playground note */}
      <section>
        <Card className="border-amber-500/20">
          <div className="flex items-start gap-3">
            <div className="text-amber-400 mt-0.5" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
            <div>
              <p className="text-white text-sm font-medium">Interactive Playground</p>
              <p className="text-slate-400 text-sm mt-1">
                A live playground for testing API calls requires a running server with valid API credentials.
                Use the code examples above with your own API key from the{" "}
                <a href="/developer/api-keys" className="text-accent-primary hover:underline">API Keys</a> page.
              </p>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
