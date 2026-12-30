// Email apps can only load a picture from a public address, so this is the live
// site even in development. The file is public/email-logo.png, at three times
// the size it is shown.
const LOGO = "https://ai-notes-vert.vercel.app/email-logo.png";

/**
 * The email with a password reset code.
 *
 * Email apps ignore much of modern CSS, so the layout is a table and the styles
 * are written on each element. The <style> block is only for dark mode: apps
 * that skip it show the light version. The colours copy globals.css.
 *
 * Email cannot run a copy button. Instead, the gap in the code is only padding,
 * so a double-click or long press selects all 8 digits. Where user-select works,
 * one click does.
 *
 * There are no links, so it does not look like a trap. If the logo is blocked,
 * nothing is lost, because the name is beside it. The subject has no code in it, because send-jer keeps subjects in a log.
 */
export function resetEmail(code: string, minutes: number) {
  const font = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no">
<title>Your AI Notes reset code</title>
<style>
@media (prefers-color-scheme: dark) {
  .page { background: #121417 !important; }
  .card { background: #1a1c20 !important; border-color: #33353b !important; }
  .main { color: #e6e8eb !important; }
  .quiet { color: #a7abb3 !important; }
  .code { background: #151e30 !important; color: #e6e8eb !important; }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#f6f7f9">
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f7f9">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px">
<tr><td class="card" style="padding:28px 24px;background:#ffffff;border:1px solid #dcdee2;border-radius:16px;${font}">
<p class="main" style="margin:0 0 24px;font-size:16px;line-height:28px;font-weight:600;color:#1c1f25"><img src="${LOGO}" alt="" width="28" height="28" style="margin-right:8px;border:0;vertical-align:middle">AI Notes</p>
<h1 class="main" style="margin:0 0 8px;font-size:24px;line-height:32px;font-weight:700;color:#1c1f25">Your reset code</h1>
<p class="main" style="margin:0 0 20px;font-size:16px;line-height:24px;color:#1c1f25">Enter it in AI Notes to choose a new password.</p>
<p class="code main" style="margin:0 0 20px;padding:20px 8px;background:#e1eafd;border-radius:10px;font-size:36px;line-height:44px;font-weight:700;letter-spacing:2px;text-align:center;white-space:nowrap;-webkit-user-select:all;user-select:all;color:#1c1f25">${code.slice(0, 4)}<span style="padding-left:12px">${code.slice(4)}</span></p>
<p class="main" style="margin:0 0 20px;font-size:16px;line-height:24px;color:#1c1f25">It works once, for ${minutes} minutes. Do not share it with anyone.</p>
<p class="quiet" style="margin:0;font-size:14px;line-height:21px;color:#575b63">If you did not ask for this, you can ignore this email. Your password has not changed.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  return { subject: "Your AI Notes reset code", html };
}
