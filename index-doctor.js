// Finds what keeps a page out of Google: noindex, robots.txt, a wrong canonical and more.
// Paste into the browser console on your own page, then run: await indexDoctor.check()

globalThis.indexDoctor = (() => {
  /* ---------- robots.txt, read the way Google describes it ---------- */
  function groups(text) {
    const list = [];
    let open = null;                             // a group that still collects user-agent lines
    for (const raw of text.split(/\r?\n/)) {
      const m = raw.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
      if (!m) continue;
      const key = m[1].toLowerCase(), value = m[2];
      if (key === "user-agent") {
        if (!open) list.push((open = { agents: [], rules: [] }));
        open.agents.push(value.toLowerCase());
      } else if (key === "allow" || key === "disallow") {
        open = null;
        if (list.length && value) list.at(-1).rules.push({ allow: key === "allow", path: value, line: raw.trim() });
      }
    }
    return list;
  }
  function matches(path, rule) {                 // * stands for anything, $ for the end
    const end = rule.endsWith("$"), body = end ? rule.slice(0, -1) : rule;
    return new RegExp("^" + body.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (end ? "$" : "")).test(path);
  }
  // The rule that decides about an address, or null when nothing does
  function rule(text, url, agent = "googlebot") {
    const all = groups(text), own = all.filter((g) => g.agents.includes(agent));
    const rules = (own.length ? own : all.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
    const { pathname, search } = new URL(url);
    return rules.filter((r) => matches(pathname + search, r.path))
      .sort((a, b) => b.path.length - a.path.length || b.allow - a.allow)[0] || null;   // longest wins, then allow
  }

  /* ---------- noindex in a tag or in the X-Robots-Tag header ---------- */
  const says = (text, word) => text.toLowerCase().split(",").map((s) => s.trim()).some((s) => s === word || s === "none");
  function header(text) {                        // "noindex" or "googlebot: noindex, otherbot: nofollow"
    let bot = null;
    return text.toLowerCase().split(",").some((part) => {
      const m = part.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
      if (m && m[1] !== "unavailable_after" && !m[1].startsWith("max-")) { bot = m[1]; part = m[2]; }
      return (!bot || bot === "googlebot") && /^(noindex|none)$/.test(part.trim());
    });
  }

  const plain = (u) => { const x = new URL(u); return x.host.replace(/^www\./, "") + x.pathname.replace(/\/$/, ""); };

  // Everything about one page. level: "stop" keeps it out, "check" may be meant, "weak" only hurts.
  function inspect({ url, doc, status = 200, xRobots = "", robots = "", robotsStatus = 200 }) {
    const problems = [];
    const add = (id, level, reason, fix, source) => problems.push({ id, level, reason, fix, source });

    if (status >= 400) add("status", "stop", `The page answers with status ${status}`, "Google only keeps pages that answer with 200", String(status));

    const blocked = robotsStatus >= 500 ? { line: `robots.txt: ${robotsStatus}` } : robotsStatus < 400 ? rule(robots, url) : null;
    const isBlocked = blocked && !blocked.allow;
    if (isBlocked) add("robots", "stop", robotsStatus >= 500 ? "robots.txt gives a server error, so Google stops crawling" : "robots.txt does not let Google open this page", robotsStatus >= 500 ? "Make robots.txt answer again" : `Remove or narrow this line: ${blocked.line}`, blocked.line);

    const tags = [...doc.querySelectorAll("meta[name]")].filter((m) => /^(robots|googlebot)$/i.test(m.name) && says(m.content, "noindex"));
    if (tags.length) add("noindex", "stop", "A tag on the page tells search engines to leave it out", "Remove noindex. In WordPress: Settings > Reading, or the SEO plugin", tags[0].outerHTML);
    if (header(xRobots)) add("header", "stop", "The server sends noindex in a header you cannot see in the page", "Remove X-Robots-Tag in the server, hosting or plugin settings", `X-Robots-Tag: ${xRobots}`);
    if (isBlocked && (tags.length || header(xRobots))) add("conflict", "check", "noindex and robots.txt work against each other: Google cannot open the page, so it never sees the noindex", "To keep a page out, allow it in robots.txt and leave only noindex");

    const canon = [...doc.querySelectorAll('link[rel~="canonical" i]')];
    const inHead = canon.filter((l) => doc.head.contains(l));
    if (canon.length > inHead.length) add("canonical-body", "check", "A canonical link sits outside <head>, where Google ignores it", "Move it into <head>", canon.find((l) => !inHead.includes(l)).outerHTML);
    const targets = [...new Set(inHead.map((l) => l.getAttribute("href") || ""))];
    if (targets.length > 1) add("canonical-many", "check", "The page names more than one original, so Google picks for itself", "Keep one canonical link. Often two SEO plugins are active", targets.join("  and  "));
    else if (inHead.length) {
      let to = null;
      try { to = new URL(targets[0], url); } catch { /* reported below */ }
      if (!targets[0] || !to) add("canonical-empty", "check", "The canonical link has no valid address", `href="${url.split(/[?#]/)[0]}"`, inHead[0].outerHTML);
      else if (plain(to) !== plain(url)) {
        const host = to.host.replace(/^www\./, "") !== new URL(url).host.replace(/^www\./, "");
        add("canonical", host ? "stop" : "check", host ? `The page says that the original is on ${to.host}` : "The page says that another page is the original", `href="${url.split(/[?#]/)[0]}"${host ? "" : ", unless this is a copy"}`, inHead[0].outerHTML);
      }
    }

    const title = doc.querySelector("head title")?.textContent.trim();
    if (!title) add("title", "weak", "The page has no title, so Google makes one up", "<title>What the page is about</title>");
    if (!doc.querySelector('meta[name="description" i]')?.content.trim()) add("description", "weak", "There is no description, so Google picks some text from the page", '<meta name="description" content="...">');
    return problems;
  }

  async function check() {
    const url = location.href.split("#")[0];
    const get = (u) => fetch(u, { cache: "no-store" }).catch(() => null);
    const [page, robots] = await Promise.all([get(url), get(new URL("/robots.txt", url))]);
    const problems = inspect({
      url, doc: document, status: page?.status, xRobots: page?.headers.get("x-robots-tag") || "",
      robots: robots?.ok ? await robots.text() : "", robotsStatus: robots?.status
    });
    if (problems.length) console.table(problems.map(({ level, reason, fix, source = "" }) => ({ level, reason, fix, source })));
    else console.log("Nothing here keeps this page out of Google. A new page can still take days or weeks.");
    return problems;
  }

  return { check, inspect, rule };
})();
