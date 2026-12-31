/**
 * CSP-Clean Bilingual (`en` / `vi`) HTML & External Script Renderer for DuckChess Universal Extension
 * Auth Popup & Polar International Checkout Return Page.
 * Zero inline scripts — all client interactivity lives in `/api/ext/auth/popup.js`.
 */

function escapeHtmlAttr(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const ALLOWED_POSTMESSAGE_ORIGINS = new Set([
  'https://www.chess.com',
  'https://chess.com',
  'https://lichess.org',
  'https://duckconvitt.github.io',
  'https://duckchess.chesstutor.workers.dev',
]);

export function sanitizeOpenerOrigin(rawOrigin) {
  const s = String(rawOrigin || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s).origin;
    if (ALLOWED_POSTMESSAGE_ORIGINS.has(parsed)) return parsed;
    if (/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(parsed)) return parsed;
  } catch {
    // ignore malformed origin
  }
  return '';
}

/**
 * Resolves UI language (`'vi'` | `'en'`) for Extension Auth Popup & Polar Return Page:
 * - Explicit `?lang=en` or `?lang=vi` wins.
 * - Otherwise inspects `Accept-Language` header (`vi*` -> `'vi'`, else `'en'`).
 */
export function resolveExtAuthLang(rawLangParam = '', acceptLanguageHeader = '') {
  const explicit = String(rawLangParam || '').trim().toLowerCase();
  if (explicit === 'en') return 'en';
  if (explicit === 'vi') return 'vi';
  const accept = String(acceptLanguageHeader || '').trim().toLowerCase();
  if (accept.startsWith('vi')) return 'vi';
  return 'en';
}

const AUTH_I18N = {
  vi: {
    pageTitle: 'Đăng nhập duckchess',
    subtitle: 'Đăng nhập tài khoản để đồng bộ tiện ích',
    googleContinue: 'Tiếp tục bằng Google',
    orAccountDivider: 'Hoặc tài khoản DuckChess',
    handoffWarn:
      '⚠ Trang này không mở trực tiếp từ cửa sổ bàn cờ. Chỉ tích xác nhận nếu chính bạn vừa bấm Đăng nhập từ tiện ích DuckChess trên thiết bị này.',
    tabLogin: 'Đăng nhập',
    tabRegister: 'Tạo tài khoản mới',
    labelDisplayName: 'Tên hiển thị',
    placeholderDisplayName: 'VD: Kỳ Thủ Vịt',
    labelUsername: 'Tên đăng nhập (không dấu)',
    placeholderUsername: 'vd: kythuvit123',
    labelPassword: 'Mật khẩu',
    placeholderPassword: 'Tối thiểu 6 ký tự',
    consentHtml:
      'Tôi đồng ý với Điều khoản sử dụng &amp; Chính sách bảo vệ dữ liệu cá nhân của DuckChess.',
    submitLogin: 'Đăng nhập &amp; Quay lại bàn cờ',
    successPageTitle: 'Đăng nhập thành công — duckchess',
    successHeading: 'Đã kết nối duckchess!',
    successGreetingPrefix: 'Xin chào',
    successBodyHtml:
      'Phiên đăng nhập đã được gửi tự động về bàn cờ <b>Chess.com / Lichess</b>. Cửa sổ này sẽ tự đóng sau giây lát (hoặc bạn có thể chuyển lại về tab bàn cờ).',
    copyTokenBtn: '📋 Sao chép mã đăng nhập (dự phòng cho Safari iOS)',
    polarPageTitle: 'Thanh toán thành công — duckchess VIP',
    polarHeading: 'Thanh toán thành công!',
    polarSubtitle: 'DuckChess VIP Không giới hạn ($3.99/tháng)',
    polarBodyHtml:
      'Gói <b>DuckChess VIP Không giới hạn</b> của bạn đang được kích hoạt tự động. Hãy quay lại tab bàn cờ <b>Chess.com / Lichess</b> — mũi tên gợi ý sẽ tự mở khóa trong vài giây!',
    polarCloseBtn: 'Đóng &amp; Quay lại bàn cờ',
  },
  en: {
    pageTitle: 'Sign in — duckchess',
    subtitle: 'Sign in to connect extension',
    googleContinue: 'Continue with Google',
    orAccountDivider: 'Or DuckChess Account',
    handoffWarn:
      '⚠ This page was not opened directly from a chessboard tab. Only check this box if you personally clicked Sign in from the DuckChess extension on this device.',
    tabLogin: 'Sign in',
    tabRegister: 'Create Account',
    labelDisplayName: 'Display Name',
    placeholderDisplayName: 'e.g. Grandmaster Duck',
    labelUsername: 'Username',
    placeholderUsername: 'e.g. duckmaster123',
    labelPassword: 'Password',
    placeholderPassword: 'At least 6 characters',
    consentHtml: 'I agree to the DuckChess Terms of Use &amp; Privacy Policy.',
    submitLogin: 'Sign in &amp; Return to Board',
    successPageTitle: 'Connected — duckchess',
    successHeading: 'Connected to duckchess!',
    successGreetingPrefix: 'Welcome,',
    successBodyHtml:
      'Your session has been synced automatically to your <b>Chess.com / Lichess</b> chessboard. This window will close momentarily (or you can switch back to your board tab).',
    copyTokenBtn: '📋 Copy login code (iOS Safari fallback)',
    polarPageTitle: 'Payment Confirmed — duckchess VIP',
    polarHeading: 'Payment Confirmed!',
    polarSubtitle: 'DuckChess VIP Unlimited ($3.99/month)',
    polarBodyHtml:
      'Your <b>DuckChess VIP Unlimited</b> subscription is activating automatically. Switch back to your <b>Chess.com / Lichess</b> tab — move hints will unlock within seconds!',
    polarCloseBtn: 'Close &amp; Return to Chessboard',
  },
};

const POPUP_CSS = `
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;background:radial-gradient(circle at 20% 10%,#1b2b1d 0%,#0d140e 70%);color:#ecf4e6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
  .card{width:100%;max-width:400px;background:rgba(18,26,19,0.96);border:1.5px solid rgba(150,198,62,0.68);border-radius:18px;padding:22px 20px;box-shadow:0 18px 48px rgba(0,0,0,0.6)}
  .brand{display:flex;align-items:center;gap:12px;margin-bottom:14px}
  .brand-text{flex:1;min-width:0}
  .lang-switch{margin-left:auto;display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:999px;background:#151f16;border:1px solid rgba(150,198,62,0.35);font-size:11px;font-weight:800;flex-shrink:0}
  .lang-opt{color:#9eb093;text-decoration:none;padding:1px 3px;border-radius:4px}
  .lang-opt:hover{color:#ecf4e6}
  .lang-opt.active{color:#d9ff48}
  .lang-sep{color:#4b5e45}
  .duck-badge{width:42px;height:42px;border-radius:12px;background:radial-gradient(circle at 30% 25%,rgba(217,255,72,0.25),rgba(22,36,24,0.95));border:1px solid rgba(250,204,21,0.55);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0}
  .title{font-size:18px;font-weight:800;color:#d9ff48;letter-spacing:-0.2px}
  .subtitle{font-size:12px;color:#a5b89a;margin-top:2px;line-height:1.35}
  .perks{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
  .pill{font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px;background:rgba(150,198,62,0.16);border:1px solid rgba(217,255,72,0.38);color:#d9ff48}
  .pill.gold{background:rgba(250,204,21,0.14);border-color:rgba(250,204,21,0.45);color:#fde047}
  .google-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:11px 14px;border-radius:11px;border:1px solid rgba(255,255,255,0.2);background:#ffffff;color:#111827;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer;transition:transform 0.1s ease,box-shadow 0.15s ease;box-shadow:0 4px 12px rgba(0,0,0,0.25)}
  .google-btn:hover{background:#f8fafc;box-shadow:0 6px 16px rgba(0,0,0,0.35)}
  .google-btn:active{transform:scale(0.98)}
  .google-btn[aria-disabled="true"]{opacity:0.6;cursor:not-allowed}
  .gsi-wrap{display:flex;justify-content:center;margin-bottom:4px}
  .note-box{margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(245,158,11,0.13);border:1px solid rgba(251,191,36,0.4);color:#fde68a;font-size:11.5px;line-height:1.4}
  .handoff-warn-box{display:flex;align-items:flex-start;gap:8px;margin-bottom:12px;padding:9px 11px;border-radius:10px;background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.6);color:#fef3c7;font-size:11.5px;line-height:1.42;cursor:pointer}
  .handoff-warn-box input{margin-top:2px;accent-color:#f59e0b;flex-shrink:0}
  .err-box{margin-bottom:12px;padding:9px 11px;border-radius:9px;background:rgba(239,68,68,0.15);border:1px solid rgba(248,113,113,0.5);color:#fecaca;font-size:12px;line-height:1.4}
  .ok-box{margin-bottom:12px;padding:12px;border-radius:11px;background:rgba(34,197,94,0.15);border:1px solid rgba(74,222,128,0.55);color:#bbf7d0;font-size:13px;line-height:1.45}
  .divider{display:flex;align-items:center;gap:10px;margin:16px 0 12px;color:#7f9375;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px}
  .divider::before,.divider::after{content:"";flex:1;height:1px;background:rgba(150,198,62,0.22)}
  .tabs{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:3px;border-radius:10px;background:#151f16;border:1px solid rgba(150,198,62,0.25);margin-bottom:12px}
  .tab-btn{appearance:none;border:none;border-radius:7px;padding:7px 8px;font-size:12px;font-weight:700;color:#9eb093;background:transparent;cursor:pointer}
  .tab-btn[data-active="true"]{background:rgba(150,198,62,0.25);color:#d9ff48;border:1px solid rgba(217,255,72,0.45)}
  .field{margin-bottom:10px}
  .field label{display:block;font-size:11.5px;font-weight:700;color:#c5d4bc;margin-bottom:4px}
  .input{width:100%;padding:10px 11px;border-radius:9px;border:1px solid rgba(150,198,62,0.35);background:#141d15;color:#f3f8ee;font-size:14px;outline:none}
  .input:focus{border-color:#d9ff48;box-shadow:0 0 0 2px rgba(217,255,72,0.16)}
  .consent{display:flex;align-items:flex-start;gap:8px;font-size:11.2px;color:#a8ba9e;line-height:1.35;margin:8px 0 12px}
  .consent input{margin-top:2px;accent-color:#a3e635}
  .submit-btn{width:100%;padding:11px 14px;border-radius:10px;border:none;background:#d9ff48;color:#10170d;font-size:13.5px;font-weight:800;cursor:pointer;transition:background 0.15s ease}
  .submit-btn:hover{background:#e5ff78}
  .submit-btn:disabled{opacity:0.55;cursor:wait}
  .copy-btn{margin-top:10px;width:100%;padding:9px 12px;border-radius:9px;border:1px solid rgba(217,255,72,0.5);background:#1d2b1e;color:#d9ff48;font-size:12px;font-weight:700;cursor:pointer}
  .hidden{display:none!important}
`;

export function renderExtAuthPopupHtml({
  handoffId = '',
  openerOrigin = '',
  googleMode = 'none', // 'oauth_code' | 'gis_token' | 'none'
  googleClientId = '',
  errorText = '',
  lang = 'vi',
} = {}) {
  const uiLang = lang === 'en' ? 'en' : 'vi';
  const t = AUTH_I18N[uiLang];
  const cleanChallenge = /^[0-9a-f]{64}$/i.test(String(handoffId || '').trim())
    ? String(handoffId).trim().toLowerCase()
    : '';
  const safeHandoff = escapeHtmlAttr(cleanChallenge);
  const safeOrigin = escapeHtmlAttr(openerOrigin);
  const safeClientId = escapeHtmlAttr(googleClientId);
  const googleStartHref = `/api/ext/auth/google/start?handoff=${encodeURIComponent(cleanChallenge)}&origin=${encodeURIComponent(openerOrigin)}&lang=${encodeURIComponent(uiLang)}`;
  const switchEnHref = `/api/ext/auth/popup?handoff=${encodeURIComponent(cleanChallenge)}&origin=${encodeURIComponent(openerOrigin)}&lang=en`;
  const switchViHref = `/api/ext/auth/popup?handoff=${encodeURIComponent(cleanChallenge)}&origin=${encodeURIComponent(openerOrigin)}&lang=vi`;

  let googleBlockHtml = '';
  let dividerHtml = `<div class="divider">${t.orAccountDivider}</div>`;
  if (googleMode === 'oauth_code') {
    googleBlockHtml = `
      <a class="google-btn" id="dc-google-oauth-link" referrerpolicy="same-origin" href="${escapeHtmlAttr(googleStartHref)}">
        <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
        <span>${t.googleContinue}</span>
      </a>`;
  } else if (googleMode === 'gis_token') {
    googleBlockHtml = `
      <div class="gsi-wrap"><div id="dc-gsi-button"></div></div>
      <script src="https://accounts.google.com/gsi/client" async defer></script>`;
  } else {
    googleBlockHtml = '';
    dividerHtml = '';
  }

  return `<!DOCTYPE html>
<html lang="${uiLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${t.pageTitle}</title>
  <style>${POPUP_CSS}</style>
</head>
<body>
  <div class="card" id="dc-auth-root"
       data-lang="${uiLang}"
       data-handoff="${safeHandoff}"
       data-origin="${safeOrigin}"
       data-google-mode="${escapeHtmlAttr(googleMode)}"
       data-google-client-id="${safeClientId}">
    <div class="brand">
      <div class="duck-badge">🦆</div>
      <div class="brand-text">
        <div class="title">duckchess</div>
        <div class="subtitle">${t.subtitle}</div>
      </div>
      <div class="lang-switch" aria-label="Language">
        <a class="lang-opt ${uiLang === 'en' ? 'active' : ''}" id="dc-lang-en" referrerpolicy="same-origin" href="${escapeHtmlAttr(switchEnHref)}">EN</a>
        <span class="lang-sep">|</span>
        <a class="lang-opt ${uiLang === 'vi' ? 'active' : ''}" id="dc-lang-vi" referrerpolicy="same-origin" href="${escapeHtmlAttr(switchViHref)}">VI</a>
      </div>
    </div>

    <div id="dc-error" class="err-box ${errorText ? '' : 'hidden'}">${escapeHtmlAttr(errorText)}</div>
    <div id="dc-success" class="ok-box hidden"></div>

    <label id="dc-handoff-warn" class="handoff-warn-box hidden">
      <input id="inp-handoff-confirm" type="checkbox" />
      <span>${t.handoffWarn}</span>
    </label>

    <div id="dc-forms-wrap">
      ${googleBlockHtml}
      ${dividerHtml}

      <div class="tabs">
        <button type="button" class="tab-btn" id="tab-login" data-active="true">${t.tabLogin}</button>
        <button type="button" class="tab-btn" id="tab-register" data-active="false">${t.tabRegister}</button>
      </div>

      <form id="dc-account-form" autocomplete="on">
        <div class="field hidden" id="field-displayname">
          <label for="inp-displayname">${t.labelDisplayName}</label>
          <input id="inp-displayname" class="input" type="text" maxlength="32" placeholder="${escapeHtmlAttr(t.placeholderDisplayName)}" />
        </div>
        <div class="field">
          <label for="inp-username">${t.labelUsername}</label>
          <input id="inp-username" class="input" type="text" required minlength="3" maxlength="24" placeholder="${escapeHtmlAttr(t.placeholderUsername)}" autocomplete="username" />
        </div>
        <div class="field">
          <label for="inp-password">${t.labelPassword}</label>
          <input id="inp-password" class="input" type="password" required minlength="6" maxlength="128" placeholder="${escapeHtmlAttr(t.placeholderPassword)}" autocomplete="current-password" />
        </div>
        <label class="consent hidden" id="field-consent">
          <input id="inp-consent" type="checkbox" checked />
          <span>${t.consentHtml}</span>
        </label>
        <button type="submit" class="submit-btn" id="btn-submit">${t.submitLogin}</button>
      </form>
    </div>
  </div>
  <script src="/api/ext/auth/popup.js"></script>
</body>
</html>`;
}

export function renderExtAuthSuccessHtml({
  token,
  user,
  quota,
  openerOrigin = '',
  lang = 'vi',
} = {}) {
  const uiLang = lang === 'en' ? 'en' : 'vi';
  const t = AUTH_I18N[uiLang];
  const payloadJson = JSON.stringify({
    type: 'DUCKCHESS_EXT_AUTH',
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      publicCode: user.publicCode,
      email: user.email || null,
      pictureUrl: user.pictureUrl || null,
    },
    quota: quota || null,
  });

  return `<!DOCTYPE html>
<html lang="${uiLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${t.successPageTitle}</title>
  <style>${POPUP_CSS}</style>
</head>
<body>
  <div class="card" id="dc-auth-complete"
       data-lang="${uiLang}"
       data-origin="${escapeHtmlAttr(openerOrigin)}"
       data-token="${escapeHtmlAttr(token)}"
       data-payload="${escapeHtmlAttr(payloadJson)}">
    <div class="brand">
      <div class="duck-badge">✅</div>
      <div class="brand-text">
        <div class="title">${t.successHeading}</div>
        <div class="subtitle">${t.successGreetingPrefix} <b>${escapeHtmlAttr(user.displayName || user.username)}</b> (${escapeHtmlAttr(user.publicCode)})</div>
      </div>
    </div>
    <div class="ok-box">
      ${t.successBodyHtml}
    </div>
    <button type="button" class="copy-btn" id="dc-copy-token-btn">${t.copyTokenBtn}</button>
  </div>
  <script src="/api/ext/auth/popup.js"></script>
</body>
</html>`;
}

export function renderExtPolarReturnHtml({
  checkoutId = '',
  lang = 'en',
} = {}) {
  const uiLang = lang === 'vi' ? 'vi' : 'en';
  const t = AUTH_I18N[uiLang];
  const cleanCheckoutId = /^[a-zA-Z0-9_-]{3,128}$/.test(String(checkoutId || '').trim())
    ? String(checkoutId).trim()
    : '';

  return `<!DOCTYPE html>
<html lang="${uiLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${t.polarPageTitle}</title>
  <style>${POPUP_CSS}</style>
</head>
<body>
  <div class="card" id="dc-polar-return"
       data-lang="${uiLang}"
       data-checkout-id="${escapeHtmlAttr(cleanCheckoutId)}">
    <div class="brand">
      <div class="duck-badge">👑</div>
      <div class="brand-text">
        <div class="title">${t.polarHeading}</div>
        <div class="subtitle">${t.polarSubtitle}</div>
      </div>
    </div>
    <div class="ok-box" id="dc-polar-msg">
      ${t.polarBodyHtml}
    </div>
    <button type="button" class="submit-btn" id="dc-polar-close-btn">${t.polarCloseBtn}</button>
  </div>
  <script src="/api/ext/auth/popup.js"></script>
</body>
</html>`;
}

export const EXT_AUTH_POPUP_JS = `(function () {
  "use strict";

  var CLIENT_STRINGS = {
    vi: {
      syncingOk: "✅ Đăng nhập thành công! Đang đồng bộ về bàn cờ...",
      copyFallbackBtn: "📋 Sao chép mã đăng nhập (dự phòng Safari iOS)",
      copiedPopup: "✅ Đã sao chép mã! Quay lại bàn cờ và dán vào khung nổi.",
      copiedComplete: "✅ Đã sao chép mã! Quay lại tab bàn cờ.",
      genericErr: "Đã xảy ra lỗi, vui lòng thử lại.",
      submitLogin: "Đăng nhập & Quay lại bàn cờ",
      submitRegister: "Tạo tài khoản & Nhận 5 ván Free",
      consentErr: "Vui lòng đồng ý với Điều khoản sử dụng để tạo tài khoản.",
      loginFailErr: "Đăng nhập không thành công.",
      networkErr: "Không thể kết nối máy chủ DuckChess. Vui lòng thử lại.",
      googleFailErr: "Xác thực Google thất bại.",
      googleNetErr: "Lỗi kết nối khi xác thực Google.",
      polarCloseFallback: "✅ Bạn có thể đóng tab này và chuyển về tab bàn cờ Chess.com / Lichess."
    },
    en: {
      syncingOk: "✅ Signed in! Syncing back to chessboard...",
      copyFallbackBtn: "📋 Copy login code (iOS Safari fallback)",
      copiedPopup: "✅ Code copied! Return to the chessboard and paste it into the HUD.",
      copiedComplete: "✅ Code copied! Switch back to your chessboard tab.",
      genericErr: "Something went wrong. Please try again.",
      submitLogin: "Sign in & Return to Board",
      submitRegister: "Create Account & Get 5 Free Games",
      consentErr: "Please agree to the Terms of Use to create an account.",
      loginFailErr: "Sign in failed.",
      networkErr: "Could not connect to DuckChess server. Please try again.",
      googleFailErr: "Google authentication failed.",
      googleNetErr: "Connection error during Google authentication.",
      polarCloseFallback: "✅ You can now close this tab and return to your Chess.com / Lichess board."
    }
  };

  function detectDocLang(el) {
    var attr = (el && el.getAttribute("data-lang")) || document.documentElement.getAttribute("lang") || "en";
    return String(attr).toLowerCase() === "vi" ? "vi" : "en";
  }

  var polarReturnRoot = document.getElementById("dc-polar-return");
  if (polarReturnRoot) {
    var polarLang = detectDocLang(polarReturnRoot);
    var polarDict = CLIENT_STRINGS[polarLang] || CLIENT_STRINGS.en;
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", "/api/ext/billing/polar/return");
      }
    } catch (_) {}
    var closeBtn = document.getElementById("dc-polar-close-btn");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        try { window.close(); } catch (_) {}
        setTimeout(function () {
          var msgBox = document.getElementById("dc-polar-msg");
          if (msgBox) msgBox.textContent = polarDict.polarCloseFallback;
        }, 250);
      });
    }
    return;
  }

  function finishAndNotify(payload, targetOrigin, tokenStr, dict) {
    try {
      if (window.opener && !window.opener.closed && targetOrigin) {
        window.opener.postMessage(payload, targetOrigin);
      }
    } catch (_) {}

    var successBox = document.getElementById("dc-success");
    var formsWrap = document.getElementById("dc-forms-wrap");
    var errBox = document.getElementById("dc-error");
    var warnBox = document.getElementById("dc-handoff-warn");
    if (errBox) errBox.classList.add("hidden");
    if (warnBox) warnBox.classList.add("hidden");
    if (formsWrap) formsWrap.classList.add("hidden");
    if (successBox) {
      successBox.classList.remove("hidden");
      successBox.textContent = dict.syncingOk;
      if (tokenStr) {
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "copy-btn";
        copyBtn.textContent = dict.copyFallbackBtn;
        copyBtn.addEventListener("click", function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(tokenStr).then(function () {
              copyBtn.textContent = dict.copiedPopup;
            });
          }
        });
        successBox.appendChild(copyBtn);
      }
    }
    setTimeout(function () {
      try { window.close(); } catch (_) {}
    }, 1100);
  }

  var completeRoot = document.getElementById("dc-auth-complete");
  if (completeRoot) {
    var completeLang = detectDocLang(completeRoot);
    var completeDict = CLIENT_STRINGS[completeLang] || CLIENT_STRINGS.en;
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", "/ext-auth");
      }
    } catch (_) {}
    var origin = completeRoot.getAttribute("data-origin") || "";
    var rawPayload = completeRoot.getAttribute("data-payload") || "";
    var rawToken = completeRoot.getAttribute("data-token") || "";
    try {
      var parsed = JSON.parse(rawPayload);
      if (window.opener && !window.opener.closed && origin) {
        window.opener.postMessage(parsed, origin);
      }
    } catch (_) {}
    var btnCopy = document.getElementById("dc-copy-token-btn");
    if (btnCopy && rawToken) {
      btnCopy.addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(rawToken).then(function () {
            btnCopy.textContent = completeDict.copiedComplete;
          });
        }
      });
    }
    setTimeout(function () {
      try { window.close(); } catch (_) {}
    }, 1200);
    return;
  }

  var root = document.getElementById("dc-auth-root");
  if (!root) return;

  var uiLang = detectDocLang(root);
  var dict = CLIENT_STRINGS[uiLang] || CLIENT_STRINGS.en;
  var rawHandoffAttr = (root.getAttribute("data-handoff") || "").trim().toLowerCase();
  var rawHandoffId = /^[0-9a-f]{64}$/.test(rawHandoffAttr) ? rawHandoffAttr : "";
  var openerOrigin = root.getAttribute("data-origin") || "";
  var googleMode = root.getAttribute("data-google-mode") || "none";
  var googleClientId = root.getAttribute("data-google-client-id") || "";

  var hasOpener = Boolean(window.opener);
  try {
    if (hasOpener && window.opener.closed) hasOpener = false;
  } catch (_) {}

  var handoffId = hasOpener ? rawHandoffId : "";
  var googleLink = document.getElementById("dc-google-oauth-link") || document.querySelector(".google-btn[href]");
  var handoffWarnBox = document.getElementById("dc-handoff-warn");
  var handoffConfirmChk = document.getElementById("inp-handoff-confirm");

  function syncGoogleLinkHref() {
    if (!googleLink) return;
    var q = [];
    if (handoffId) q.push("handoff=" + encodeURIComponent(handoffId));
    if (openerOrigin) q.push("origin=" + encodeURIComponent(openerOrigin));
    q.push("lang=" + encodeURIComponent(uiLang));
    googleLink.setAttribute(
      "href",
      "/api/ext/auth/google/start" + (q.length > 0 ? "?" + q.join("&") : "")
    );
  }

  if (rawHandoffId && !hasOpener) {
    handoffId = "";
    syncGoogleLinkHref();
    if (handoffWarnBox && handoffConfirmChk) {
      handoffConfirmChk.checked = false;
      handoffWarnBox.classList.remove("hidden");
      handoffConfirmChk.addEventListener("change", function () {
        handoffId = handoffConfirmChk.checked ? rawHandoffId : "";
        syncGoogleLinkHref();
      });
    }
  } else if (handoffWarnBox) {
    handoffWarnBox.classList.add("hidden");
  }

  var tabLogin = document.getElementById("tab-login");
  var tabRegister = document.getElementById("tab-register");
  var fieldDisplayName = document.getElementById("field-displayname");
  var fieldConsent = document.getElementById("field-consent");
  var btnSubmit = document.getElementById("btn-submit");
  var errBox = document.getElementById("dc-error");
  var form = document.getElementById("dc-account-form");
  var mode = "login";

  function showError(msg) {
    if (!errBox) return;
    errBox.textContent = msg || dict.genericErr;
    errBox.classList.remove("hidden");
  }

  function setMode(nextMode) {
    mode = nextMode;
    var isReg = mode === "register";
    tabLogin.setAttribute("data-active", isReg ? "false" : "true");
    tabRegister.setAttribute("data-active", isReg ? "true" : "false");
    fieldDisplayName.classList.toggle("hidden", !isReg);
    fieldConsent.classList.toggle("hidden", !isReg);
    btnSubmit.textContent = isReg ? dict.submitRegister : dict.submitLogin;
    if (errBox) errBox.classList.add("hidden");
  }

  tabLogin.addEventListener("click", function () { setMode("login"); });
  tabRegister.addEventListener("click", function () { setMode("register"); });

  var unconfBtn = document.getElementById("dc-google-unconfigured");
  if (unconfBtn) {
    unconfBtn.addEventListener("click", function () {
      setMode("register");
      document.getElementById("inp-username").focus();
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (errBox) errBox.classList.add("hidden");
    var username = document.getElementById("inp-username").value.trim();
    var password = document.getElementById("inp-password").value;
    var displayName = document.getElementById("inp-displayname").value.trim();
    var consent = document.getElementById("inp-consent").checked;

    if (mode === "register" && !consent) {
      showError(dict.consentErr);
      return;
    }

    btnSubmit.disabled = true;
    var endpoint = mode === "register" ? "/api/ext/auth/account/register" : "/api/ext/auth/account/login";
    var body = mode === "register"
      ? { username: username, password: password, displayName: displayName || username, acceptTerms: true, acceptPrivacy: true, handoffId: handoffId }
      : { identifier: username, password: password, handoffId: handoffId };

    fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-DuckChess-Client": "ext-popup-v26"
      },
      body: JSON.stringify(body)
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        btnSubmit.disabled = false;
        if (!data || !data.ok) {
          showError((data && data.error) || dict.loginFailErr);
          return;
        }
        finishAndNotify(
          { type: "DUCKCHESS_EXT_AUTH", token: data.token, user: data.user, quota: data.quota || null },
          openerOrigin,
          data.token,
          dict
        );
      })
      .catch(function () {
        btnSubmit.disabled = false;
        showError(dict.networkErr);
      });
  });

  if (googleMode === "gis_token" && googleClientId) {
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (tries > 40) { clearInterval(timer); return; }
      if (window.google && window.google.accounts && window.google.accounts.id) {
        clearInterval(timer);
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: function (resp) {
            if (!resp || !resp.credential) return;
            fetch("/api/ext/auth/google/token", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-DuckChess-Client": "ext-popup-v26"
              },
              body: JSON.stringify({ idToken: resp.credential, handoffId: handoffId })
            })
              .then(function (r) { return r.json(); })
              .then(function (data) {
                if (!data || !data.ok) {
                  showError((data && data.error) || dict.googleFailErr);
                  return;
                }
                finishAndNotify(
                  { type: "DUCKCHESS_EXT_AUTH", token: data.token, user: data.user, quota: data.quota || null },
                  openerOrigin,
                  data.token,
                  dict
                );
              })
              .catch(function () {
                showError(dict.googleNetErr);
              });
          }
        });
        var target = document.getElementById("dc-gsi-button");
        if (target) {
          window.google.accounts.id.renderButton(target, {
            theme: "outline",
            size: "large",
            width: 340,
            text: "continue_with",
            locale: uiLang === "vi" ? "vi" : "en"
          });
        }
      }
    }, 150);
  }
})();
`;
