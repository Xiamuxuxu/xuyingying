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
        api + "users/" + owner + "/repos?type=owner&sort=created&direction=desc&per_page=100&page=" + i,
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
          external: original?.sha === f.sha ? original?.external : null,
          title:
            original?.sha === f.sha && original?.title
              ? original.title
              : id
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
  let request = 0;
  function open(title) {
    clearPeek();
    target = depth;

    request++;
    $("#archive-title").textContent = title;
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    return request;
  }
  async function files(repo, url) {
    const ticket = open(repo.name);
    const meta = el("div", null, "archive-meta");
    meta.append(
      button(tr("← 返回作品", "← Projects"), () => dialog.close()),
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
  async function story(post) {
    const ticket = open("夏目派");
    const meta = el("div", null, "archive-meta");
    meta.append(
      button(tr("← 返回写作", "← Writing"), () => dialog.close()),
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
    if (finish) finish.onclick = () => dialog.close();
  }
  const details = new Map([
    [
      "agent-token-ledger",
      [
        "Agent Token Ledger",
        "在本地看各款 AI 编程工具的用量、缓存命中和费用",
        "Track token usage, cache reuse and API costs locally",
      ],
    ],
    [
      "natsume-desktop-pet",
      [
        "Natsume Desktop Pet",
        "住在 Mac 桌面上的小伙伴，陪你过冬",
        "A desktop pet for Mac · Five winter scenes",
      ],
    ],
    [
      "scene-studio",
      ["Scene Studio", "从一张商品照，生成一组不同场景的主图", "From one photo to many scenes"],
    ],
    ["aowu-pet-proposal", ["Aowu", "把宠物日记变成一间可以走进去的小屋", "A pet journal with a 3D room"]],
  ]);
  function projectRow(repo, english) {
    const row = el("div");
    const url = home + "/" + encodeURIComponent(repo.name);
    const [title, zh, eng] = details.get(repo.name) || [repo.name, repo.description, repo.description];
    const demo = repo.homepage || (repo.has_pages ? "https://xiamuxuxu.github.io/" + repo.name + "/" : "");
    let main;
    if (repo.name === "natsume-desktop-pet")
      main = button(title, () => {
        clearPeek();
        target = depth;
        $("#pet").showModal();
        $("#pet .film").scrollLeft = 0;
        $("#pet").scrollTop = 0;
      });
    else if (repo.name === "agent-token-ledger") main = link(title, url + "/blob/main/docs/dashboard.png");
    else if (/^https:\/\//i.test(demo)) main = link(title, demo);
    else main = button(title, () => files(repo, url));
    main.append(el("small", (english ? eng : zh) || repo.language || repo.name));
    const source = link("↗", url);
    source.setAttribute("aria-label", title + " · GitHub");
    row.append(main, source);
    return row;
  }
  function postRow(post, english) {
    const short = {
      martel: ["从一张雪村照片走进 3D 街区", "From a snowy photo to a 3D street"],
      ada: ["GPT-Ada，谁能先用上？", "Who gets to use GPT-Ada first?"],
    };
    const title = post.original ? short[post.id][Number(english)] : post.title;
    const row = post.external
      ? link("", post.external)
      : button("", () => {
          if (!post.original) return story(post);
          clearPeek();
          target = depth;
          const reader = document.getElementById(post.id);
          reader.showModal();
          reader.scrollTop = 0;
        });
    row.className = "post";
    const text = el("span", null, "post-title");
    if (post.date) text.append(el("time", post.date));
    text.append(title);
    row.append(text);
    return row;
  }
  const lists = { repos: ".work-list", posts: ".posts" };
  for (const selector of Object.values(lists)) {
    const list = page.querySelector(selector),
      twin = mirror.querySelector(selector);
    list.addEventListener(
      "scroll",
      () => {
        twin.scrollTop = list.scrollTop;
      },
      { passive: true },
    );
  }
  function renderList(key) {
    const list = page.querySelector(lists[key]),
      twin = mirror.querySelector(lists[key]);
    const repos = key === "repos";
    const items = repos
      ? data.repos
          .filter((r) => ![owner, "xuyingying"].includes(r.name))
          .sort((a, b) =>
            (b.created_at || b.pushed_at || "").localeCompare(a.created_at || a.pushed_at || ""),
          )
      : data.posts;
    const build = repos ? projectRow : postRow;
    const top = list.scrollTop;
    const focused = [...list.querySelectorAll("a,button")].indexOf(document.activeElement);
    for (const [box, english] of [
      [list, en],
      [twin, !en],
    ]) {
      box.closest(".collection").querySelector(".total").textContent = String(items.length).padStart(2, "0");
      box.replaceChildren(...items.map((item) => build(item, english)));
      box.setAttribute("aria-label", repos ? (english ? "Projects" : "作品") : english ? "Writing" : "文章");
    }
    const twins = twin.querySelectorAll("button,a");
    list.querySelectorAll("button,a").forEach((link, i) => {
      link.onpointerenter = () => twins[i].classList.add("hovered");
      link.onpointerleave = () => twins[i].classList.remove("hovered");
      if (i === focused) link.focus({ preventScroll: true });
    });
    layout();
    twin.scrollTop = list.scrollTop = top;
  }
  function renderAll() {
    renderList("repos");
    renderList("posts");
  }
  $("#language").addEventListener("click", renderAll);
  dialog.addEventListener("close", () => {
    request++;
    body.replaceChildren();
  });
  let checked = 0;
  async function update(key, source) {
    try {
      const items = await source();
      data[key] = items;
      renderList(key);
      if (key !== "posts") return;
      // Resolve headings in small batches, leaving the complete list available immediately.
      const queue = items.filter((post) => !post.original && !post.external);
      while (queue.length && data.posts === items) {
        await Promise.allSettled(
          queue.splice(0, 4).map(async (post) => {
            const md = await read(post);
            const heading = md.match(/^#\s+(.+)$/m)?.[1];
            if (heading) post.title = heading;
            const external = md
              .trim()
              .match(/^#[^\n]+\s+\[[^\]]+\]\((https:\/\/mp\.weixin\.qq\.com\/s\/[\w-]+)\)$/);
            if (external) post.external = external[1];
          }),
        );
        if (data.posts === items) renderList("posts");
      }
    } catch {
      // Leave the last successful list in place during an outage.
    }
  }
  function sync(force = false) {
    if (!force && Date.now() - checked < 290000) return;
    checked = Date.now();
    update("repos", projects);
    update("posts", async () =>
      posts(await load(api + "repos/" + owner + "/" + owner + "/git/trees/main?recursive=1")),
    );
  }
  renderAll();
  window.addEventListener("online", () => sync(true));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  setInterval(() => {
    if (!document.hidden && !dialog.open) sync();
  }, 300000);
  sync();
})();
