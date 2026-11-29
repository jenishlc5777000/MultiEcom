/** Turn a referrer / utm_source into a readable traffic source, and a user agent into device, browser and OS. */

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)(duckduckgo\.com|search\.yahoo\.com|yandex\.)/, "Other search"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, "Pinterest"],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, "X (Twitter)"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com)$/, "AI assistants"],
];

const UTM_NAMES: Record<string, string> = { ig: "Instagram", insta: "Instagram", instagram: "Instagram", fb: "Facebook", facebook: "Facebook", whatsapp: "WhatsApp", wa: "WhatsApp", google: "Google", youtube: "YouTube", yt: "YouTube" };

export function trafficSource(referrer: string | null | undefined, utmSource: string | null | undefined, ownHost: string) {
  const utm = utmSource?.trim().toLowerCase();
  if (utm) return { source: UTM_NAMES[utm] ?? utm.slice(0, 40).replace(/^./, (c) => c.toUpperCase()), referrerHost: hostOf(referrer) };
  const host = hostOf(referrer);
  if (!host || host === ownHost || host === `www.${ownHost}` || `www.${host}` === ownHost) return { source: "Direct", referrerHost: undefined };
  for (const [rx, name] of SOURCES) if (rx.test(host)) return { source: name, referrerHost: host };
  return { source: "Other websites", referrerHost: host };
}

function hostOf(url: string | null | undefined) {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase() || undefined;
  } catch {
    return undefined;
  }
}

export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|lighthouse|headless|phantom|puppeteer|playwright|facebookexternalhit|whatsapp\/|curl|wget|python|axios|node-fetch/i.test(ua);

export function describeAgent(ua: string) {
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? "Tablet" : /Mobi|iPhone|iPod|Android/i.test(ua) ? "Mobile" : "Desktop";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Instagram/.test(ua)
          ? "Instagram app"
          : /FBAN|FBAV/.test(ua)
            ? "Facebook app"
            : /Firefox|FxiOS/.test(ua)
              ? "Firefox"
              : /Chrome|CriOS/.test(ua)
                ? "Chrome"
                : /Safari/.test(ua)
                  ? "Safari"
                  : "Other";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Other";
  return { device, browser, os };
}
