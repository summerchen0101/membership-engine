import { getAppUrl } from "@/lib/logistics-v2-shared";

/** 組出綠界回跳 HTML 內要用的絕對網址（需與 APP_URL 一致）。 */
export function toAbsoluteAppUrl(pathOrUrl: string, requestOrigin?: string): string {
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  const base = getAppUrl() || (requestOrigin?.replace(/\/$/, "") ?? "");
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return base ? `${base.replace(/\/$/, "")}${path}` : path;
}

/**
 * 在綠界子視窗載入：若有 opener 則讓主視窗導向目標並關閉子視窗；否則同視窗導向。
 * 用於金流 OrderResultURL、物流 client-return，配合本站 window.open 綠界流程。
 */
export function buildEcpayBrowserReturnHtml(absoluteTargetUrl: string): string {
  const u = JSON.stringify(absoluteTargetUrl);
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>完成</title></head><body><p style="font-family:system-ui,sans-serif;text-align:center;margin:2rem;color:#444">處理完成，請回到原視窗繼續。</p><script>(function(){var u=${u};try{if(window.opener&&!window.opener.closed){window.opener.location.replace(u);window.close();return}}catch(e){}location.replace(u)})();</script></body></html>`;
}
