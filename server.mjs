import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { getLatestNews, getLatestNewsMeta, getNewsArchiveMeta, getNewsArchivePage, SOURCE_URL } from "./lib/news.mjs";
import { getInvestmentNews, getInvestmentNewsMeta, SOURCE_URL as INVESTMENT_SOURCE_URL } from "./lib/investment-news.mjs";
import { coordinatorPage } from "./api/coordinator.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT || 4173);

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

function send(response, status, body, type = "text/plain; charset=utf-8") {
  const isTextAsset = /^(text\/(html|css|javascript)|application\/json)/.test(type);
  response.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": isTextAsset ? "no-cache" : "public, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  });
  response.end(body);
}

const cleanRoutes = new Map([
  ["/", "index.html"],
  ["/nieuws", "nieuws.html"],
  ["/wedstrijdverslagen", "wedstrijdverslagen.html"],
  ["/wedstrijden", "wedstrijden.html"],
  ["/lid-worden", "lid-worden.html"],
  ["/clubzaken", "clubzaken.html"],
  ["/lidmaatschap", "lidmaatschap.html"],
  ["/veilig-bij-sev", "veilig-bij-sev.html"],
  ["/organisatie-contact", "organisatie-contact.html"],
  ["/privacy", "privacy.html"],
  ["/de-investering", "de-investering.html"],
  ["/proeftrainen", "proeftrainen/index.html"],
  ["/proeftrainen/beheer", "proeftrainen/beheer.html"],
  ["/proeftrainen/coordinator", "proeftrainen/coordinator.html"]
]);

createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/proeftrainen/coordinator") {
    send(response, 200, coordinatorPage(url.searchParams.get("naam")), "text/html; charset=utf-8");
    return;
  }
  if (url.pathname === "/api/news") {
    try {
      const archiveYears = url.searchParams.get("years");
      const archive = archiveYears ? await getNewsArchivePage({
        archiveYears,
        years: url.searchParams.get("filterYears"),
        audiences: url.searchParams.get("audiences"),
        search: url.searchParams.get("search"),
        page: url.searchParams.get("page"),
        perPage: url.searchParams.get("perPage"),
        kind: url.searchParams.get("kind")
      }) : null;
      const items = archive ? archive.items : await getLatestNews(url.searchParams.get("limit"), { kind: url.searchParams.get("kind") });
      const dataStatus = archive ? getNewsArchiveMeta() : getLatestNewsMeta();
      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": dataStatus.stale || dataStatus.refreshing ? "no-store" : "public, max-age=60, stale-while-revalidate=300"
      });
      response.end(JSON.stringify({ source: SOURCE_URL, updatedAt: new Date().toISOString(), dataStatus, items, ...(archive || {}) }));
    } catch (error) {
      send(
        response,
        502,
        JSON.stringify({ error: "Nieuwsbron tijdelijk niet bereikbaar", detail: error.message }),
        "application/json; charset=utf-8"
      );
    }
    return;
  }

  if (url.pathname === "/api/investering-news") {
    try {
      const items = await getInvestmentNews(url.searchParams.get("limit"));
      const dataStatus = getInvestmentNewsMeta();
      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": dataStatus.stale || dataStatus.refreshing ? "no-store" : "public, max-age=60, stale-while-revalidate=300"
      });
      response.end(JSON.stringify({ source: INVESTMENT_SOURCE_URL, updatedAt: new Date().toISOString(), dataStatus, items }));
    } catch (error) {
      send(
        response,
        502,
        JSON.stringify({ error: 'Nieuws over Club van 50 "De InVESTEring" tijdelijk niet bereikbaar', detail: error.message }),
        "application/json; charset=utf-8"
      );
    }
    return;
  }

  const requested = cleanRoutes.get(url.pathname) || url.pathname.slice(1);
  const safePath = normalize(requested).replace(/^(\.\.(\\|\/|$))+/, "");
  const blocked = /^(api|lib)(\\|\/)|^(server\.mjs|package(?:-lock)?\.json|vercel\.json)$/i.test(safePath);

  if (!safePath || blocked) {
    send(response, 404, "Niet gevonden");
    return;
  }

  try {
    const file = await readFile(join(ROOT, safePath));
    send(response, 200, file, mimeTypes[extname(safePath).toLowerCase()] || "application/octet-stream");
  } catch {
    send(response, 404, "Niet gevonden");
  }
}).listen(PORT, () => {
  console.log(`SEV clubsite-concept draait op http://localhost:${PORT}`);
});
