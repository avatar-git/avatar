#!/usr/bin/env node

/**
 * create-morphaze-app — Scaffold a Morphaze Avatar project in seconds.
 *
 * Usage:
 *   npx create-morphaze-app my-avatar-app
 *   npx create-morphaze-app my-avatar-app --template react
 *   npx create-morphaze-app my-avatar-app --template nextjs
 *
 * Templates:
 *   react   — Vite + React + Three.js + @morphaze/avatar-sdk (default)
 *   nextjs  — Next.js App Router + Three.js + @morphaze/avatar-sdk
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

// ---------------------------------------------------------------------------
// Parse args
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const projectName = args.find((a) => !a.startsWith("--")) || "my-avatar-app";
const template =
  args.find((a) => a.startsWith("--template="))?.split("=")[1] ??
  (args.includes("--nextjs") ? "nextjs" : "react");

const projectPath = path.resolve(process.cwd(), projectName);

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

console.log();
console.log(`  \x1b[35m▲ Morphaze Avatar SDK\x1b[0m`);
console.log(`  Creating ${projectName} with template: ${template}`);
console.log();

if (fs.existsSync(projectPath)) {
  console.error(`  \x1b[31m✗\x1b[0m Directory ${projectName} already exists.`);
  process.exit(1);
}

// Copy template
const templateDir = path.join(__dirname, "..", "templates", template);
if (!fs.existsSync(templateDir)) {
  console.error(
    `  \x1b[31m✗\x1b[0m Template "${template}" not found. Available: react, nextjs`,
  );
  process.exit(1);
}

copyDir(templateDir, projectPath);

// Update package.json name
const pkgPath = path.join(projectPath, "package.json");
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
  pkg.name = projectName;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
}

// Create .env.local with placeholder
fs.writeFileSync(
  path.join(projectPath, ".env.local"),
  `# Get your API key at https://dashboard.morphaze.com\nMORPHAZE_API_KEY=ak_live_your_key_here\n`,
);

console.log(`  \x1b[32m✓\x1b[0m Project created at ./${projectName}`);
console.log();
console.log("  Next steps:");
console.log(`    cd ${projectName}`);
console.log("    npm install");
console.log("    npm run dev");
console.log();
console.log(
  "  Get your API key at \x1b[36mhttps://dashboard.morphaze.com\x1b[0m",
);
console.log();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
