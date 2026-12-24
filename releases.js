const releaseCacheKey = "portoteca-switch1-releases-v3";
const releaseRefreshInterval = 6 * 60 * 60 * 1000;
const releaseRetryInterval = 60 * 1000;
const numericOrder = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

// Keep the author-specific naming rules for the original catalog.
const versionedArchives = {
  "alien-shooter": /^alien_shooter-nx-v\d+(?:\.\d+){1,3}\.zip$/i,
  "fear-2": /^fear2v\d+(?:\.\d+){1,3}(?:-fix\d*)?\.zip$/i,
  "gta-san-andreas": /^CarlNX_v\d+(?:\.\d+){1,3}(?:_BETA)?\.zip$/i,
  injustice: /^injustice-nx-\d+(?:\.\d+){1,3}\.zip$/i,
  "lost-planet-2": /^lp2-nx-v\d+(?:\.\d+){1,3}\.zip$/i,
  "splinter-cell-conviction": /^splintercell_nx_\d+(?:\.\d+){1,3}\.zip$/i,
  "tenchu-z": /^tenchu-nx-\d+(?:\.\d+){1,3}(?:-fix\d*)?\.zip$/i,
  "the-evil-within": /^evil_within-nx-v\d+(?:\.\d+){1,3}\.zip$/i,
  openttd: /^openttd_\d+(?:\.\d+){1,3}_switch\.zip$/i,
  "sonic-robo-blast-2": /^srb2switch22_\d+(?:\.\d+){1,3}\.full\.zip$/i,
  "mario-kart-ds": /^MKDS_RE_NX-v\d+(?:\.\d+){1,3}\.nro$/i,
  "f-zero-gx": /^FZeroGX-nx_v\d+(?:\.\d+){1,3}(?:-rc\d+)?_usa\.zip$/i,
};
const otherBuild = /(?:switch[\s_-]*(?:2|pro)|nx[\s_-]*2|(?:^|[^a-z\d])(?:ns2|s2|ryujinx|yuzu))(?=$|[^a-z\d])/i;
const prereleaseTag = /alpha|beta|preview|(?:^|[-._])rc\d*/i;

function provider(port) {
  return port.projectUrl?.startsWith("https://gitlab.com/") ? "gitlab" : "github";
}

function splitVersion(tag) {
  const match = typeof tag === "string" && /^([a-z][a-z\d_-]*?[-_])?v?(\d+(?:\.\d+){1,3})((?:[ab](?=-)|[-._][a-z])[a-z\d._-]*)?$/i.exec(tag);
  if (!match) return null;
  return { prefix: (match[1] || "").toLowerCase(), number: match[2], suffix: (match[3] || "").toLowerCase() };
}

function tagParts(port, tag) {
  if (port.id === "dark-timeshift") {
    const match = typeof tag === "string" && /^p(\d+)-notel$/i.exec(tag);
    if (match) return { prefix: "p", number: match[1], suffix: "-notel" };
  }
  if (port.version === "tools-2") {
    const match = typeof tag === "string" && /^tools-(\d+)$/i.exec(tag);
    if (match) return { prefix: "tools", number: match[1], suffix: "" };
  }
  return splitVersion(tag);
}

function compareVersions(port, first, second) {
  if (first === second) return 0;
  const next = tagParts(port, first);
  const previous = tagParts(port, second);
  if (!next || !previous || next.prefix !== previous.prefix || otherBuild.test(first)) return null;
  const nextNumbers = next.number.split(".").map(Number);
  const previousNumbers = previous.number.split(".").map(Number);
  for (let index = 0; index < Math.max(nextNumbers.length, previousNumbers.length); index++) {
    const difference = (nextNumbers[index] || 0) - (previousNumbers[index] || 0);
    if (difference) return difference;
  }
  const stage = (suffix) => prereleaseTag.test(suffix) ? -1 : /fix|hotfix/i.test(suffix) ? 1 : 0;
  return stage(next.suffix) - stage(previous.suffix)
    || (/^[-.]?r\d+$|^[ab]-r\d+$|fix|alpha|beta|rc/i.test(next.suffix)
      ? numericOrder.compare(next.suffix, previous.suffix) : 0);
}

function assetForVersion(port, baseline, version) {
  const previous = tagParts(port, port.version);
  const next = tagParts(port, version);
  if (!previous || !next) return baseline;
  const oldVersion = previous.number + previous.suffix;
  const newVersion = next.number + next.suffix;
  const replaceToken = (oldToken, newToken) => {
    const index = baseline.toLowerCase().indexOf(oldToken);
    if (index < 0 || /^\d/.test(baseline[index - 1] || "") || /^\d/.test(baseline[index + oldToken.length] || "")) return null;
    if (baseline.toLowerCase().indexOf(oldToken, index + oldToken.length) >= 0) return null;
    return baseline.slice(0, index) + newToken + baseline.slice(index + oldToken.length);
  };
  return replaceToken(oldVersion, newVersion) || replaceToken(previous.number, next.number) || baseline;
}

function assetMatches(port, baseline, filename, version, primary = false) {
  if (typeof filename !== "string" || otherBuild.test(filename)) return false;
  const expected = assetForVersion(port, baseline, version);
  return filename.toLowerCase() === expected.toLowerCase()
    || (primary && Boolean(versionedArchives[port.id]?.test(filename)));
}

function safePath(value, origin, pathTest) {
  try {
    const url = new URL(value);
    return url.origin === origin && !url.username && !url.password && !url.search && !url.hash
      && pathTest(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

function validAssetUrl(port, version, filename, value) {
  if (!/^[^/\\?#]+$/.test(filename)) return false;
  if (provider(port) === "github") {
    return safePath(value, "https://github.com", (path) =>
      path.toLowerCase() === ("/" + port.repo + "/releases/download/" + version + "/" + filename).toLowerCase());
  }
  const project = "/" + port.repo.toLowerCase();
  return safePath(value, "https://gitlab.com", (path) => {
    const lower = path.toLowerCase();
    if (lower === project + "/-/releases/" + version.toLowerCase() + "/downloads/" + filename.toLowerCase()) return true;
    if (lower.startsWith("/api/v4/projects" + project + "/packages/generic/")) {
      const [name, packageVersion, file, ...extra] = lower.slice(("/api/v4/projects" + project + "/packages/generic/").length).split("/");
      return Boolean(name) && packageVersion === version.toLowerCase().replace(/^v/, "") && file === filename.toLowerCase() && !extra.length;
    }
    const originalUpload = new URL(port.downloadUrl).pathname.match(/^\/-\/project\/\d+\/uploads\//)?.[0];
    if (!originalUpload || !path.startsWith(originalUpload)) return false;
    const [directory, file, ...extra] = path.slice(originalUpload.length).split("/");
    return /^[a-f\d]{32}$/i.test(directory) && file === filename && !extra.length;
  });
}

function validReleaseUrl(port, entry) {
  const gitlab = provider(port) === "gitlab";
  const path = "/" + port.repo + (gitlab ? "/-/releases/" : "/releases/tag/") + entry.version;
  return safePath(entry.releaseUrl, gitlab ? "https://gitlab.com" : "https://github.com", (value) => value.toLowerCase() === path.toLowerCase());
}

function packageAssets(port) {
  return (port.additionalDownloads || []).map((file) => ({
    label: file.label, name: decodeURIComponent(new URL(file.url).pathname.split("/").at(-1)),
  })).concat(port.setupAsset ? [{ name: port.setupAsset }] : []);
}

function validSelection(port, entry) {
  if (!entry || !port.asset || !assetMatches(port, port.asset, entry.asset, entry.version, true)
    || !validAssetUrl(port, entry.version, entry.asset, entry.downloadUrl) || !validReleaseUrl(port, entry)) return false;
  const packages = packageAssets(port);
  if (!Array.isArray(entry.packages) || entry.packages.length !== packages.length) return false;
  return packages.every((file, index) => {
    const item = entry.packages[index];
    return item && assetMatches(port, file.name, item.name, entry.version)
      && validAssetUrl(port, entry.version, item.name, item.url);
  });
}

function selectSwitch1Release(port, releases, previous) {
  if (!port.asset || port.monitorOnly) return null;
  const minimum = previous?.version || port.version;
  const available = releases.filter((release) => !release.draft && Number.isFinite(Date.parse(release.publishedAt))
    && Date.parse(release.publishedAt) <= Date.now() && !otherBuild.test(release.version)
    && (!release.prerelease || prereleaseTag.test(port.version) || port.version === "nightly")
    && (compareVersions(port, release.version, minimum) > 0
      || (!previous && port.version === "latest" && release.version === "latest")))
    .sort((first, second) => compareVersions(port, second.version, first.version)
      || Date.parse(second.publishedAt) - Date.parse(first.publishedAt));

  for (const release of available) {
    const compatible = release.assets.filter((asset) => !otherBuild.test(asset.label || ""));
    const find = (filename, primary) => compatible.find((item) => assetMatches(port, filename, item.name, release.version, primary)
      && validAssetUrl(port, release.version, item.name, item.url));
    const asset = find(port.asset, true);
    if (!asset) continue;
    const packages = packageAssets(port).map((file) => find(file.name, false));
    if (packages.some((item) => !item)) continue;
    const entry = {
      version: release.version, asset: asset.name, downloadUrl: asset.url, releaseUrl: release.url,
      packages: packages.map(({ name, url }) => ({ name, url })),
    };
    if (validSelection(port, entry)) return entry;
  }
  return null;
}

function validatedReleaseState(ports, saved, old) {
  const entries = Object.fromEntries(ports.flatMap((port) => {
    const legacy = old?.entries?.[port.id];
    const entry = saved?.entries?.[port.id] || (legacy && { ...legacy, packages: [] });
    const order = compareVersions(port, entry?.version, port.version);
    return order !== null && order >= 0 && !port.monitorOnly && validSelection(port, entry) ? [[port.id, entry]] : [];
  }));
  return { entries, checks: saved?.checks || {}, retryAt: saved?.retryAt || {} };
}

function currentPort(port, releaseCache) {
  const update = releaseCache.entries[port.id];
  if (!update) return port;
  const additionalDownloads = (port.additionalDownloads || []).map((file, index) => ({
    label: file.label, url: update.packages[index].url,
  }));
  const setupUrl = port.setupAsset ? update.packages.at(-1).url : "";
  return { ...port, ...update, additionalDownloads, setupUrl };
}

async function fetchPortReleases(port, releaseCache, fetcher) {
  const gitlab = provider(port) === "gitlab";
  const endpoint = gitlab
    ? "https://gitlab.com/api/v4/projects/" + encodeURIComponent(port.repo) + "/releases?per_page=20"
    : "https://api.github.com/repos/" + port.repo + "/releases?per_page=30";
  const response = await fetcher(endpoint, { signal: AbortSignal.timeout(7000) });
  const remaining = response.headers.get("x-ratelimit-remaining") ?? response.headers.get("ratelimit-remaining");
  const retryAfter = response.headers.get("retry-after");
  if (response.status === 429 || remaining === "0" || (response.status === 403 && retryAfter)) {
    const seconds = Number(retryAfter);
    const reset = Number(response.headers.get("x-ratelimit-reset") || response.headers.get("ratelimit-reset"));
    const retryAt = Math.max(seconds ? Date.now() + seconds * 1000 : 0, reset * 1000);
    releaseCache.retryAt[provider(port)] = retryAt > Date.now() ? retryAt + 1000 : Date.now() + 60 * releaseRetryInterval;
  }
  if (response.status === 404 && port.monitorOnly) return [];
  if (!response.ok) throw new Error("HTTP " + response.status);
  const releases = await response.json();
  if (!Array.isArray(releases)) throw new Error("Resposta inesperada");
  return releases.map((release) => ({
    description: [release.name, release.body, release.description].filter(Boolean).join(" "),
    version: release.tag_name, draft: gitlab ? !release._links?.self : release.draft !== false,
    prerelease: Boolean(release.prerelease || prereleaseTag.test(release.tag_name)),
    publishedAt: gitlab ? release.released_at : release.published_at,
    url: gitlab ? release._links?.self : release.html_url,
    assets: gitlab
      ? (release.assets?.links || []).map((link) => ({ name: link.name, url: link.direct_asset_url || link.url }))
      : (release.assets || []).filter((asset) => asset.state === "uploaded")
        .map((asset) => ({ name: asset.name, label: asset.label, assetId:asset.id, declaredSize:asset.size, url: asset.browser_download_url })),
  }));
}

function releaseProgress(ports, releaseCache) {
  const now = Date.now();
  const due = ports.filter((port) => now - (releaseCache.checks[port.id]?.at || 0) >= releaseRefreshInterval);
  const failed = ports.filter((port) => releaseCache.checks[port.id]?.failed).length;
  return { checked: ports.length - due.length, failed, due };
}

async function refreshPortReleases(ports, releaseCache, {
  force = false, preferredId, fetcher = fetch, save = () => {}, verify = () => true,
} = {}) {
  const before = releaseProgress(ports, releaseCache);
  const queue = before.due.length || !force ? before.due : [...ports];
  queue.sort((first, second) => Number(second.id === preferredId) - Number(first.id === preferredId)
    || (releaseCache.checks[first.id]?.at || 0) - (releaseCache.checks[second.id]?.at || 0));
  let updated = 0;

  for (const host of ["gitlab", "github"]) {
    const pending = queue.filter((port) => provider(port) === host);
    for (let offset = 0; offset < pending.length; offset += 3) {
      if ((releaseCache.retryAt[host] || 0) > Date.now()) break;
      const batch = pending.slice(offset, offset + 3);
      const results = await Promise.allSettled(batch.map(async (port) => {
        const releases = await fetchPortReleases(port, releaseCache, fetcher);
        const selection = selectSwitch1Release(port, releases, releaseCache.entries[port.id]);
        if (selection && !await verify(selection)) throw new Error("Arquivo indisponível");
        return selection;
      }));
      for (const [index, result] of results.entries()) {
        const port = batch[index];
        if (result.status === "rejected" && releaseCache.retryAt[host] > Date.now()) continue;
        releaseCache.checks[port.id] = { at: Date.now(), failed: result.status === "rejected" };
        if (result.status === "rejected") continue;
        const selection = result.value;
        if (selection) {
          releaseCache.entries[port.id] = selection;
          updated++;
        }
      }
      await save(releaseCache);
      if (offset === 0 && results.every((result) => result.status === "rejected"
        && (result.reason instanceof TypeError || result.reason.name === "TimeoutError"))) {
        releaseCache.retryAt[host] = Date.now() + 5 * releaseRetryInterval;
        await save(releaseCache);
        break;
      }
    }
  }

  const { checked, failed, due } = releaseProgress(ports, releaseCache);
  return { checked, failed, updated, limited: due.some((port) => releaseCache.retryAt[provider(port)] > Date.now()) };
}

if (typeof module !== "undefined") {
  module.exports = { validatedReleaseState, refreshPortReleases, releaseProgress, provider, fetchPortReleases, selectSwitch1Release, assetForVersion, packageAssets };
}

