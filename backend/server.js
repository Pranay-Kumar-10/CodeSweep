const express = require('express');
const cors = require('cors');
const config = require('./config');
const projectRoutes = require('./routes/projectRoutes');

const app = express();
app.disable('x-powered-by');

// Allow only the configured frontend origins. In local development, support
// the standard Vite localhost origins; production should set FRONTEND_ORIGIN.
const configuredOrigins = (process.env.FRONTEND_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = new Set(configuredOrigins.length
  ? configuredOrigins
  : ['http://localhost:5173', 'http://127.0.0.1:5173']);

app.use((req, res, next) => {
  // Baseline security headers for the JSON API.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const origin = req.get('origin');
  // Non-browser clients (curl/local scripts) do not send Origin and remain usable.
  if (origin && !allowedOrigins.has(origin)) {
    res.status(403).json({ success: false, error: 'This origin is not allowed to access the CodeSweep API.' });
    return;
  }
  next();
});

app.use(cors({
  origin(origin, callback) {
    // No Origin is common for local CLI requests. Browser origins are checked above.
    callback(null, !origin || allowedOrigins.has(origin));
  },
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
  optionsSuccessStatus: 204,
}));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/projects', projectRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Not found.' });
});

// Final safety net — never let a stack trace or filesystem path leak to a client.
// Express 4 does not automatically forward rejected async route handlers, so
// routes wrap async controllers and arrive here with normalized errors.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599
    ? err.status
    : err.type === 'entity.parse.failed' ? 400
      : err.type === 'entity.too.large' ? 413
        : 500;
  if (status >= 500) console.error('Unhandled server error:', err);
  const message = status === 400
    ? 'The request contains invalid data.'
    : status === 413
      ? 'The request is too large.'
      : status === 403
        ? 'Request is not allowed.'
        : 'Something went wrong while processing the project. Please try again.';
  res.status(status).json({ success: false, error: message });
});

app.listen(config.PORT, config.HOST, () => {
  console.log(`CodeSweep backend listening on http://${config.HOST}:${config.PORT}`);
  console.log(`Uploads stored under: ${config.UPLOAD_ROOT}`);
});
