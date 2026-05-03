const escapeHtml = (value) =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const generateRedirectHtml = (token) => {
  const safeToken = escapeHtml(token);
  const scriptToken = JSON.stringify(String(token || ''));

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Authentication Complete</title>
  </head>
  <body style="font-family: Arial, sans-serif; padding: 24px; line-height: 1.5;">
    <h2>Google Sign-In Complete</h2>
    <p>You can close this window and return to the app.</p>
    <p><strong>Token (fallback):</strong></p>
    <pre style="white-space: pre-wrap; word-break: break-all; background: #f3f4f6; padding: 12px; border-radius: 8px;">${safeToken}</pre>

    <script>
      (function () {
        var token = ${scriptToken};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: 'GOOGLE_AUTH_SUCCESS', token: token }, '*');
        }
        window.close();
      })();
    </script>
  </body>
</html>`;
};

module.exports = {
  generateRedirectHtml,
};
