require('dotenv').config();

const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const python = process.env.PYTHON_EXECUTABLE || 'python3';
const env = {
  ...process.env,
  AI_INTERNAL_TOKEN: process.env.AI_INTERNAL_TOKEN || crypto.randomBytes(32).toString('hex')
};
const port = env.AI_PORT || '8787';
const children = new Set();
let stopping = false;
let requestedExit = 0;

function stop(status) {
  if (stopping) return;
  stopping = true;
  requestedExit = status;
  for (const child of children) child.kill('SIGTERM');
  if (children.size) {
    setTimeout(() => {
      for (const child of children) child.kill('SIGKILL');
    }, 5000).unref();
  }
  process.exitCode = status;
}

function start(command, args) {
  const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
  children.add(child);
  child.on('error', (error) => {
    console.error(`Unable to start ${command}: ${error.code}`);
    stop(1);
  });
  child.on('close', (code) => {
    children.delete(child);
    if (!stopping) stop(code || 1);
    process.exitCode = requestedExit;
  });
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

start(python, ['-m', 'uvicorn', 'ai_backend.api:app', '--host', '127.0.0.1', '--port', port, '--no-access-log']);

(async () => {
  for (let attempt = 0; attempt < 60 && !stopping; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`, {
        headers: { 'X-Internal-Token': env.AI_INTERNAL_TOKEN },
        signal: AbortSignal.timeout(500)
      });
      if (response.ok) {
        if (!stopping) start(process.execPath, ['server.js']);
        return;
      }
    } catch {
      // The worker may still be importing dependencies.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!stopping) {
    console.error('The Python AI service did not become ready.');
    stop(1);
  }
})();
