const tokenCache = {
  cacheKey: null,
  accessToken: null,
  expiresAt: 0,
};

// In-memory store for PayU callback payloads so /payment-callback can read full data
const callbackStore = new Map();

function getPayuEndpoints(envMode) {
  const mode = String(envMode || 'production').trim().toLowerCase();
  const isTest = mode === 'test' || mode === 'uat';
  return {
    isTest,
    mode,
    oauthUrl: isTest
      ? 'https://uat-accounts.payu.in/oauth/token'
      : 'https://accounts.payu.in/oauth/token',
    oneApiBase: isTest
      ? 'https://uatoneapi.payu.in'
      : 'https://oneapi.payu.in',
  };
}

async function getAccessToken({ clientId, clientSecret, oauthUrl, cacheKey }) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    tokenCache.cacheKey === cacheKey &&
    tokenCache.accessToken &&
    nowSec < tokenCache.expiresAt - 60
  ) {
    return tokenCache.accessToken;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
    scope: 'create_payment_links update_payment_links read_payment_links',
  });

  const res = await fetch(oauthUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const errMsg = data.error_description || data.message || `PayU OAuth failed (${res.status})`;
    throw new Error(errMsg);
  }

  const expiresIn = Number(data.expires_in) || 3600;
  tokenCache.cacheKey = cacheKey;
  tokenCache.accessToken = data.access_token;
  tokenCache.expiresAt = nowSec + expiresIn;
  return tokenCache.accessToken;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readParsedBody(req) {
  const raw = await readRawBody(req);
  if (!raw) return {};

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(raw).entries());
  }

  try {
    return JSON.parse(raw);
  } catch {
    // Fallback to form-urlencoded if PayU omits header
    if (raw.includes('=')) {
      return Object.fromEntries(new URLSearchParams(raw).entries());
    }
    throw new Error('Invalid request body');
  }
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function getRequestOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export function createPayuMiddleware(env) {
  const { isTest, mode, oauthUrl, oneApiBase } = getPayuEndpoints(env.PAYU_ENV);
  const clientId = String((isTest ? env.TEST_CLIENT_ID : env.PAYU_CLIENT_ID) || env.PAYU_CLIENT_ID || '').trim();
  const clientSecret = String((isTest ? env.TEST_CLIENT_SECRET : env.PAYU_CLIENT_SECRET) || env.PAYU_CLIENT_SECRET || '').trim();
  const merchantId = String((isTest ? env.TEST_MERCHANT_ID : env.PAYU_MERCHANT_ID) || env.PAYU_MERCHANT_ID || '').trim();
  const cacheKey = `${mode}:${clientId}`;

  return async function payuMiddleware(req, res, next) {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const urlPath = reqUrl.pathname;

    // 1. Create Payment Link
    if (urlPath === '/api/payu/create-payment-link') {
      if (req.method !== 'POST') {
        return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
      }

      if (!clientId || !clientSecret || !merchantId) {
        return sendJson(res, 500, {
          ok: false,
          error: 'PayU credentials (PAYU_CLIENT_ID / PAYU_CLIENT_SECRET / PAYU_MERCHANT_ID) are not configured on server.',
        });
      }

      try {
        const body = await readParsedBody(req);
        const amount = Number(body.amount);
        const description = String(body.description || body.planTitle || 'Apphany Technologies Plan').trim();
        const customerName = String(body.customer?.name || 'Apphany Customer').trim();
        const customerEmail = String(body.customer?.email || 'customer@apphany.in').trim();
        const rawPhone = String(body.customer?.phone || '9876543210').replace(/\D/g, '').slice(-10);
        const customerPhone = rawPhone.length === 10 ? rawPhone : '9876543210';

        if (!Number.isFinite(amount) || amount <= 0) {
          return sendJson(res, 400, { ok: false, error: 'Valid payment amount is required.' });
        }

        const origin = String(body.origin || getRequestOrigin(req)).replace(/\/+$/, '');
        const configuredCallback = String(env.PAYU_CALLBACK_URL || '').trim();
        const candidateCallback = configuredCallback || `${origin}/api/payu/callback`;
        // PayU OneAPI rejects http://localhost in successURL/failureURL with 403; only send https:// callback URLs
        const hasHttpsCallback = /^https:\/\//i.test(candidateCallback);

        const accessToken = await getAccessToken({ clientId, clientSecret, oauthUrl, cacheKey });
        const invoiceNumber = `APH${Date.now()}`;

        const headers = {
          Authorization: `Bearer ${accessToken}`,
          merchantId,
          'Content-Type': 'application/json',
        };

        const payuPayload = {
          subAmount: Number(amount.toFixed(2)),
          isAmountFilledByCustomer: false,
          description,
          source: 'API',
          invoiceNumber,
          ...(hasHttpsCallback
            ? {
                successURL: candidateCallback,
                failureURL: candidateCallback,
              }
            : {}),
          customer: {
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
          },
          notify: {
            viaEmail: true,
            viaSms: true,
          },
        };

        const payuRes = await fetch(`${oneApiBase}/payment-links`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payuPayload),
        });

        const payuData = await payuRes.json().catch(() => ({}));
        const result = payuData?.result || payuData;
        const paymentUrl =
          result?.paymentLink ||
          result?.shortUrl ||
          result?.url ||
          payuData?.paymentLink ||
          null;

        if (!payuRes.ok || !paymentUrl) {
          const msg =
            payuData?.message ||
            payuData?.error_description ||
            payuData?.error ||
            `PayU returned status ${payuRes.status}`;
          return sendJson(res, payuRes.status >= 400 ? payuRes.status : 502, {
            ok: false,
            error: msg,
          });
        }

        callbackStore.set(invoiceNumber, {
          invoiceNumber,
          planTitle: body.planTitle || description,
          amount: Number(amount.toFixed(2)),
          customer: {
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
          },
          status: 'initiated',
          createdAt: new Date().toISOString(),
        });

        return sendJson(res, 200, {
          ok: true,
          paymentUrl,
          invoiceNumber,
          callbackUrl: hasHttpsCallback ? candidateCallback : null,
          result,
        });
      } catch (err) {
        return sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Failed to create PayU payment link.',
        });
      }
    }

    // 2. PayU Callback Endpoint (receives POST form data or GET query params from PayU)
    if (urlPath === '/api/payu/callback') {
      try {
        const queryParams = Object.fromEntries(reqUrl.searchParams.entries());
        const bodyParams = req.method === 'POST' ? await readParsedBody(req) : {};
        const callbackData = {
          ...queryParams,
          ...bodyParams,
          receivedAt: new Date().toISOString(),
        };

        const ref = `CB${Date.now()}`;
        const existing = callbackData.txnid ? callbackStore.get(callbackData.txnid) : null;
        const mergedRecord = {
          ...(existing || {}),
          ...callbackData,
          ref,
        };

        callbackStore.set(ref, mergedRecord);
        if (callbackData.txnid) {
          callbackStore.set(callbackData.txnid, mergedRecord);
        }

        const redirectParams = new URLSearchParams({ ref });
        if (callbackData.status) redirectParams.set('status', String(callbackData.status));
        if (callbackData.txnid) redirectParams.set('txnid', String(callbackData.txnid));
        if (callbackData.mihpayid) redirectParams.set('mihpayid', String(callbackData.mihpayid));
        if (callbackData.amount) redirectParams.set('amount', String(callbackData.amount));

        res.statusCode = 302;
        res.setHeader('Location', `/payment-callback?${redirectParams.toString()}`);
        res.end();
        return;
      } catch (err) {
        res.statusCode = 302;
        res.setHeader(
          'Location',
          `/payment-callback?status=error&error=${encodeURIComponent(err?.message || 'Callback error')}`
        );
        res.end();
        return;
      }
    }

    // 3. Fetch stored callback data JSON (and optionally live PayU status) for frontend /payment-callback page
    if (urlPath === '/api/payu/callback-data') {
      const ref = reqUrl.searchParams.get('ref') || reqUrl.searchParams.get('txnid');
      const invoiceNumber = reqUrl.searchParams.get('invoiceNumber') || ref;
      const stored = ref ? callbackStore.get(ref) : null;

      if (stored) {
        return sendJson(res, 200, {
          ok: true,
          data: stored,
        });
      }

      if (invoiceNumber && clientId && clientSecret && merchantId) {
        try {
          const accessToken = await getAccessToken({ clientId, clientSecret, oauthUrl, cacheKey });
          const statusRes = await fetch(`${oneApiBase}/payment-links/${encodeURIComponent(invoiceNumber)}`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              merchantId,
            },
          });
          const statusData = await statusRes.json().catch(() => ({}));
          if (statusRes.ok && statusData?.result) {
            return sendJson(res, 200, {
              ok: true,
              data: statusData.result,
            });
          }
        } catch {
          // Fall through to null
        }
      }

      return sendJson(res, 200, {
        ok: false,
        data: null,
      });
    }

    // 4. Live PayU Payment Link Status Check (used for automatic return/navigation when payment completes or fails)
    if (urlPath === '/api/payu/status') {
      const invoiceNumber = String(reqUrl.searchParams.get('invoiceNumber') || '').trim();
      if (!invoiceNumber) {
        return sendJson(res, 400, { ok: false, error: 'invoiceNumber is required' });
      }

      const stored = callbackStore.get(invoiceNumber);
      if (stored && stored.status && stored.status !== 'initiated') {
        const raw = String(stored.status).toLowerCase();
        const normalized =
          raw === 'success' || raw === 'paid' || raw === 'captured'
            ? 'success'
            : raw === 'failure' || raw === 'failed' || raw === 'error'
              ? 'failure'
              : 'pending';
        return sendJson(res, 200, {
          ok: true,
          status: normalized,
          data: stored,
        });
      }

      if (!clientId || !clientSecret || !merchantId) {
        return sendJson(res, 500, { ok: false, error: 'PayU credentials not configured' });
      }

      try {
        const accessToken = await getAccessToken({ clientId, clientSecret, oauthUrl, cacheKey });
        const statusRes = await fetch(`${oneApiBase}/payment-links/${encodeURIComponent(invoiceNumber)}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            merchantId,
          },
        });
        const statusData = await statusRes.json().catch(() => ({}));
        const result = statusData?.result;

        if (!statusRes.ok || !result) {
          return sendJson(res, 200, {
            ok: false,
            status: 'pending',
            data: stored || null,
          });
        }

        const pStatus = String(result.paymentStatus || result.status || '').toLowerCase();
        const collected = Number(result.totalAmountCollected || 0);
        let normalized = 'pending';

        if (pStatus.includes('paid') || pStatus === 'success' || pStatus === 'captured' || collected > 0) {
          normalized = 'success';
        } else if (
          pStatus.includes('fail') ||
          pStatus.includes('expir') ||
          pStatus.includes('cancel') ||
          pStatus === 'inactive'
        ) {
          normalized = 'failure';
        }

        const merged = {
          ...(stored || {}),
          ...result,
          invoiceNumber,
          status: normalized === 'pending' ? result.paymentStatus || 'pending' : normalized,
        };

        if (normalized !== 'pending') {
          callbackStore.set(invoiceNumber, merged);
        }

        return sendJson(res, 200, {
          ok: true,
          status: normalized,
          data: merged,
        });
      } catch (err) {
        return sendJson(res, 500, {
          ok: false,
          status: 'pending',
          error: err?.message || 'Status lookup failed',
        });
      }
    }

    return next();
  };
}
