/* Data sources for Potsis Lab. Both expose: head(), tree(), text(path), blobURL(path), put(path, base64, message). */
(function () {
  "use strict";

  const MIME = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
    svg: "image/svg+xml", pdf: "application/pdf", csv: "text/csv", txt: "text/plain", md: "text/markdown",
    json: "application/json", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
  const mimeOf = (path) => MIME[(path.split(".").pop() || "").toLowerCase()] || "application/octet-stream";

  function safeStore(op, key, val) {
    try {
      if (op === "get") return localStorage.getItem(key);
      if (op === "set") localStorage.setItem(key, val);
      if (op === "del") localStorage.removeItem(key);
    } catch (e) { /* storage may be unavailable; caching is optional */ }
    return null;
  }

  class GitHubSource {
    constructor({ owner, repo, branch, token }) {
      this.owner = owner; this.repo = repo; this.branch = branch || "main"; this.token = token;
      this.files = new Map();      // path -> {sha, size}
      this.textCache = new Map();  // sha -> text
      this.urlCache = new Map();   // sha -> object URL
      this.sha = "";
      this.demo = false;
    }

    async api(path, opts = {}) {
      const res = await fetch("https://api.github.com/repos/" + this.owner + "/" + this.repo + path, {
        cache: "no-cache",
        ...opts,
        headers: {
          Authorization: "Bearer " + this.token,
          "X-GitHub-Api-Version": "2022-11-28",
          Accept: "application/vnd.github+json",
          ...(opts.headers || {}),
        },
      });
      if (!res.ok) {
        let detail = "";
        try { detail = (await res.json()).message || ""; } catch (e) { /* not JSON */ }
        const err = new Error(res.status === 401 ? "The access token was refused. Check it in Settings."
          : res.status === 404 ? "Repository " + this.owner + "/" + this.repo + " not found, or the token cannot read it."
          : res.status === 403 && /rate limit/i.test(detail) ? "GitHub rate limit reached. Try again in a few minutes."
          : "GitHub answered " + res.status + (detail ? ": " + detail : ""));
        err.status = res.status;
        throw err;
      }
      return res;
    }

    async head() {
      const res = await this.api("/branches/" + encodeURIComponent(this.branch));
      return (await res.json()).commit.sha;
    }

    async tree(sha) {
      const res = await this.api("/git/trees/" + sha + "?recursive=1");
      const data = await res.json();
      this.files = new Map();
      for (const t of data.tree) if (t.type === "blob") this.files.set(t.path, { sha: t.sha, size: t.size });
      this.sha = sha;
      return this.files;
    }

    async text(path) {
      const f = this.files.get(path);
      if (!f) return null;
      if (this.textCache.has(f.sha)) return this.textCache.get(f.sha);
      const stored = safeStore("get", "potsislab:blob:" + f.sha);
      if (stored !== null) { this.textCache.set(f.sha, stored); return stored; }
      const res = await this.api("/git/blobs/" + f.sha, { headers: { Accept: "application/vnd.github.raw+json" } });
      const txt = await res.text();
      this.textCache.set(f.sha, txt);
      if (txt.length < 150000 && !path.endsWith("usage.jsonl") && !path.endsWith("status.json")) {
        safeStore("set", "potsislab:blob:" + f.sha, txt);
      }
      return txt;
    }

    async blobURL(path) {
      const f = this.files.get(path);
      if (!f) return null;
      if (this.urlCache.has(f.sha)) return this.urlCache.get(f.sha);
      const res = await this.api("/git/blobs/" + f.sha, { headers: { Accept: "application/vnd.github.raw+json" } });
      const blob = new Blob([await res.arrayBuffer()], { type: mimeOf(path) });
      const url = URL.createObjectURL(blob);
      this.urlCache.set(f.sha, url);
      return url;
    }

    async putFile(path, base64, message) {
      // Create or update: an update needs the file's current blob sha.
      const enc = path.split("/").map(encodeURIComponent).join("/");
      let sha;
      try {
        const res = await this.api("/contents/" + enc + "?ref=" + encodeURIComponent(this.branch));
        sha = (await res.json()).sha;
      } catch (e) {
        if (e.status !== 404) throw e;
      }
      await this.api("/contents/" + enc, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ message, content: base64, branch: this.branch }, sha ? { sha } : {})),
      });
    }
    async put(path, base64, message) {
      const enc = path.split("/").map(encodeURIComponent).join("/");
      await this.api("/contents/" + enc, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, content: base64, branch: this.branch }),
      });
    }
  }

  class DemoSource {
    constructor(files) {
      this.store = files;  // path -> string, or {url} for figures shipped with the site
      this.demo = true;
      this.sha = "demo";
      this.files = new Map();
      this.n = 0;
    }
    async head() { return "demo-" + this.n; }
    async tree() {
      this.files = new Map(Object.keys(this.store).map((p) => [p, { sha: p, size: 1 }]));
      return this.files;
    }
    async text(path) {
      const v = this.store[path];
      return typeof v === "string" ? v : null;
    }
    async blobURL(path) {
      const v = this.store[path];
      if (!v) return null;
      if (typeof v === "object") return v.url;
      return URL.createObjectURL(new Blob([v], { type: mimeOf(path) }));
    }
    async putFile(path, base64) { return this.put(path, base64); }
    async put(path, base64) {
      const bin = atob(base64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      if (/\.(md|json|txt|csv|jsonl)$/i.test(path)) {
        this.store[path] = new TextDecoder().decode(bytes);
      } else {
        this.store[path] = { url: URL.createObjectURL(new Blob([bytes], { type: mimeOf(path) })) };
      }
      this.n += 1;
    }
  }

  window.LabSource = { GitHubSource, DemoSource, safeStore, mimeOf };
})();
