// Pull public data only. A visitor never needs a GitHub account or access token.
(() => {
  const owner = "Xiamuxuxu";
  const home = "https://github.com/" + owner;
  const api = "https://api.github.com/";
  const profile = home + "/" + owner;
  const raw = "https://raw.githubusercontent.com/" + owner + "/" + owner + "/";
  const dialog = $("#archive"),
    body = dialog.querySelector(".archive-body");
  const tr = (zh, english) => (en ? english : zh);
  const oldPosts = {
    "articles/2026-12-23-world-labs-martel/README.md": "martel",
    "articles/2026-12-22-gpt-ada/README.md": "ada",
  };
  const encode = (path) => path.split("/").map(encodeURIComponent).join("/");
  const el = (tag, text, cls) => {
    const item = document.createElement(tag);
    if (text != null) item.textContent = text;
    if (cls) item.className = cls;
    return item;
  };
  function link(title, url) {
    const a = el("a", title);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  function button(title, action) {
    const b = el("button", title);
    b.onclick = action;
    return b;
  }
  async function load(url, json = true) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9500);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!res.ok) throw Error(String(res.status));
      return await (json ? res.json() : res.text());
    } finally {
      clearTimeout(timer);
    }
  }
  async function projects() {
    const result = [];
    for (let i = 1; ; i++) {
      const batch = await load(
        api + "users/" + owner + "/repos?type=owner&sort=pushed&per_page=100&page=" + i,
      );
      if (!Array.isArray(batch)) throw Error("Invalid repository list");
      result.push(
        ...batch.filter((r) => r.owner?.login === owner && r.private === false && r.visibility === "public"),
      );
      if (batch.length < 100) return result;
    }
  }
  const articles = new Map();
  function posts(tree) {
    if (tree.truncated || !tree.tree) throw Error("Incomplete tree");
    return tree.tree
      .filter((f) => f.type === "blob" && /^articles\/.+\.md$/i.test(f.path))
      .map((f) => {
        const file = f.path
          .replace(/\/README\.md$/i, "")
          .replace(/\.md$/i, "")
          .split("/")
          .pop();
        const date = f.path.match(/\d{4}-\d\d-\d\d/)?.[0] || "";
        const id = oldPosts[f.path];
        const folder = f.path.slice(0, f.path.lastIndexOf("/") + 1);
        const members = (t) =>
          t.tree.filter((x) => x.type === "blob" && x.path.startsWith(folder)).map((x) => [x.path, x.sha]);
        const original = publishedCatalog.profile.tree.find((x) => x.path === f.path);
        return {
          ...f,
          date,
          id,
          original:
            !!id &&
            original?.sha === f.sha &&
            JSON.stringify(members(tree)) === JSON.stringify(members(publishedCatalog.profile)),
          title: id
            ? $("#" + id + "-name").textContent.trim()
            : file.replace(/^\d{4}-\d\d-\d\d[-_ ]?/, "").replace(/[-_]+/g, " "),
          url: profile + "/blob/" + tree.sha + "/" + encode(f.path),
          source: raw + tree.sha + "/" + encode(f.path),
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.path.localeCompare(a.path));
  }
  function read(post) {
    if (!articles.has(post.source))
      articles.set(
        post.source,
        load(post.source, false).catch((err) => {
          articles.delete(post.source);
          throw err;
        }),
      );
    return articles.get(post.source);
  }
  const data = { repos: publishedCatalog.repos, posts: posts(publishedCatalog.profile) };
  const state = { repos: "pending", posts: "pending" };
  let view = "",
    request = 0,
    checked = 0;
  function open(title, key) {
    clearPeek();
    target = depth;
    view = key;
    request++;
    $("#archive-title").textContent = title;
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    return request;
  }
  function listing(key) {
    const isWork = key === "repos";
    const title = isWork
      ? tr("全部公开仓库", "Public repositories")
      : tr("夏目派 · 全部文章", "Xiaomupai · All articles");
    open(title + "  /  " + data[key].length, key);
    const source = isWork ? home + "?tab=repositories" : profile + "/tree/HEAD/articles";
    const meta = el("div", null, "archive-meta");
    meta.append(link("GitHub ↗", source));
    if (state[key] === "pending") meta.append(el("span", tr("正在更新…", "Updating…")));
    if (state[key] === "offline")
      meta.append(button(tr("暂用已发布版本 · 重试", "Saved edition · Retry"), () => sync(true)));
    body.append(meta);
    for (const item of data[key]) {
      const row = el("div", null, "archive-row");
      if (isWork) {
        const url = home + "/" + encodeURIComponent(item.name);
        const title = button(item.name, () => files(item, url));
        title.className = "archive-title";
        const detail = el(
          "small",
          [item.language, item.pushed_at?.slice(0, 10)].filter(Boolean).join("  ·  "),
        );
        row.append(title, detail);
        if (item.description) row.append(el("p", item.description));
        const actions = el("div", null, "archive-actions");
        actions.append(
          button(tr("浏览文件", "Files"), () => files(item, url)),
          link(tr("源码 ↗", "Code ↗"), url),
        );
        const demo =
          item.homepage || (item.has_pages ? "https://xiamuxuxu.github.io/" + item.name + "/" : "");
        if (/^https:\/\//i.test(demo) && item.name !== "xuyingying")
          actions.append(link(tr("访问网站 ↗", "Visit ↗"), demo));
        row.append(actions);
      } else {
        const title = button(item.title, () => story(item, true));
        title.className = "archive-title";
        row.append(title, el("small", item.date || "Markdown"));
      }
      body.append(row);
    }
  }
  async function files(repo, url) {
    const ticket = open(repo.name, "files");
    const meta = el("div", null, "archive-meta");
    meta.append(
      button(tr("← 全部仓库", "← All repositories"), () => listing("repos")),
      link("GitHub ↗", url),
    );
    const status = el("p", tr("正在读取文件…", "Loading files…"));
    body.append(meta, status);
    try {
      const tree = await load(
        api + "repos/" + owner + "/" + encodeURIComponent(repo.name) + "/git/trees/HEAD?recursive=1",
      );
      if (ticket !== request) return;
      const paths = tree.tree.filter((f) => f.type === "blob");
      status.textContent = tree.truncated
        ? tr("文件较多，完整目录见 GitHub", "Full list on GitHub")
        : paths.length + tr(" 个文件", " files");
      const list = el("div", null, "file-list");
      let shown = 0;
      const more = button(tr("继续显示", "Show more"), () => {
        for (const f of paths.slice(shown, shown + 80)) {
          list.append(link(f.path, url + "/blob/" + tree.sha + "/" + encode(f.path)));
          shown++;
        }
        more.hidden = shown >= paths.length;
      });
      body.append(list, more);
      more.click();
    } catch {
      status.replaceChildren(
        link(tr("在 GitHub 浏览最新文件 ↗", "View the latest files on GitHub ↗"), url),
      );
    }
  }
  // Build a fresh, allowlisted DOM. Never inject user-authored HTML into the page.
  function markup(md, post) {
    const tpl = el("template");
    tpl.innerHTML = marked.parse(md);
    const safe = new Set(
      "p strong em del blockquote h1 h2 h3 h4 h5 h6 ol ul li hr br pre code table thead tbody tr th td a img".split(
        " ",
      ),
    );
    function copy(from, to) {
      for (const node of from.childNodes) {
        if (node.nodeType === 3) {
          to.append(node.textContent);
          continue;
        }
        const tag = node.localName;
        if (!safe.has(tag)) continue;
        const out = el(tag === "h1" ? "h2" : tag);
        if (tag === "a" || tag === "img") {
          const src = node.getAttribute(tag === "a" ? "href" : "src");
          if (!src) continue;
          let u;
          try {
            u = new URL(src, post.source);
          } catch {
            continue;
          }
          if (u.protocol !== "https:") continue;
          if (tag === "a") {
            out.href = u.href;
            out.target = "_blank";
            out.rel = "noopener noreferrer";
          } else {
            out.alt = node.alt;
            out.loading = "lazy";
            out.referrerPolicy = "no-referrer";
            out.src = u.href;
          }
        }
        copy(node, out);
        to.append(out);
      }
    }
    const article = el("article", null, "prose");
    copy(tpl.content, article);
    return article;
  }
  async function story(post, back) {
    const ticket = open("夏目派", "story");
    const meta = el("div", null, "archive-meta");
    meta.append(
      button(tr("← 全部文章", "← All articles"), () => listing("posts")),
      link("GitHub ↗", post.url),
    );
    body.append(meta);
    const local = () => body.append($("#" + post.id + " .prose").cloneNode(true));
    if (post.id && post.original) local();
    else {
      const loading = el("p", tr("正在读取文章…", "Loading article…"));
      body.append(loading);
      try {
        const md = await read(post);
        if (ticket !== request) return;
        loading.replaceWith(markup(md, post));
      } catch {
        if (ticket !== request) return;
        loading.replaceWith(link(tr("在 GitHub 阅读最新原文 ↗", "Read on GitHub ↗"), post.url));
        if (post.id) local();
      }
    }
    const finish = body.querySelector(".finish button");
    if (finish) finish.onclick = () => (back ? listing("posts") : dialog.close());
  }
  // Keep two reading slots on the canvas. Long archives scroll inside the dialog.
  const slots = [...page.querySelectorAll(".posts .post")];
  const copies = [...mirror.querySelectorAll(".posts .post")];
  function headlines() {
    slots.forEach((btn, i) => {
      const post = data.posts[i];
      for (const row of [btn, copies[i]]) {
        row.style.display = post ? "" : "none";
        if (!post) continue;
        const title = row.querySelector(".post-title");
        const initial = post.original && slots.find((b) => b.dataset.open === post.id);
        if (initial) {
          const source = initial.querySelector(".post-title");
          title.textContent = (row === btn ? en : !en) ? source.dataset.en : source.dataset.zh;
        } else title.textContent = post.title;
      }
    });
    layout();
  }
  $("#language").addEventListener("click", headlines);
  function refresh(key) {
    if (key === "posts" && state[key] !== "pending") headlines();
    all('[data-catalog="' + key + '"] .total').forEach(
      (n) => (n.textContent = String(data[key].length).padStart(2, "0")),
    );
    if (view === key && dialog.open) listing(key);
  }
  function sync(force = false) {
    if (!force && Date.now() - checked < 290000) return;
    checked = Date.now();
    async function update(key, source) {
      state[key] = "pending";
      refresh(key);
      try {
        data[key] = await source();
        state[key] = "ready";
      } catch {
        state[key] = "offline";
      }
      refresh(key);
    }
    update("repos", projects);
    update("posts", async () => {
      const list = posts(await load(api + "repos/" + owner + "/" + owner + "/git/trees/main?recursive=1"));
      for (const post of list.filter((p) => !p.original).slice(0, 12)) {
        read(post)
          .then((md) => {
            const title = md.match(/^#\s+(.+)$/m)?.[1];
            if (!title) return;
            post.title = title;
            if (data.posts.slice(0, 2).includes(post)) headlines();
            if (dialog.open && view === "posts") {
              const i = data.posts.indexOf(post);
              if (i >= 0) body.querySelectorAll(".archive-title")[i].textContent = title;
            }
          })
          .catch(() => {});
      }
      return list;
    });
  }
  page.querySelectorAll("[data-catalog]").forEach(
    (btn) =>
      (btn.onclick = () => {
        sync();
        listing(btn.dataset.catalog);
      }),
  );
  const originals = Object.fromEntries(slots.map((b) => [b.dataset.open, b.onclick]));
  slots.forEach((btn, i) => {
    btn.onclick = () => {
      const post = data.posts[i];
      if (!post) listing("posts");
      else if (post.original && originals[post.id]) originals[post.id]();
      else story(post, false);
    };
  });
  dialog.addEventListener("close", () => {
    view = "";
    request++;
    body.replaceChildren();
  });
  window.addEventListener("online", () => sync(true));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  setInterval(() => {
    if (!document.hidden && !dialog.open) sync();
  }, 300000);
  sync();
})();
