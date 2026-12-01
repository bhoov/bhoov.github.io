import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import { spawn } from "node:child_process";
import { createServer, connect } from "node:net";
import { request } from "node:http";

// The blog (blog/) is a separate Astro project; `pnpm build` builds it into build/blog/.
// Under `npm run dev` (in the root or in blog/, which runs this one), this integration starts the blog's own dev server
// (`npm run dev:blog` in blog/) on a free port, and this server forwards /blog/ to it, so the whole site, blog included,
// is at one address with live reload.
const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
const blogPort = await freePort();

// Stop the blog's dev server and its children (npm runs astro through a shell, so kill the whole process group).
const stopBlog = () => {
  const child = globalThis.blogDevChild;
  if (child?.exitCode === null) {
    try { process.kill(-child.pid); } catch {}
  }
  globalThis.blogDevChild = null;
};

// The blog's dev server writes its own files with root paths, without /blog/: a page loads /@vite/client and
// /src/figures/x.svelte, a module imports /node_modules/.vite/deps/svelte.js, and Bloggie's dev tools post to /__jump-to-source.
// At this address those paths are the site's own, so a blog page would get the site's files (or a 404) and its figures would not run.
// So the forwarding puts /blog in front of these paths in what the blog's server sends (HTML, JavaScript, CSS),
// and takes it off again in the requests that come back. Page paths (/blog/posts/...) are already under /blog/ and stay as they are.
const BLOG_DEV_PATH = String.raw`(?:@vite|@id|@fs|src|node_modules|bloggie|__[\w-]+)(?=[/?"'\x60)]|$)`;
const blogDevPath = new RegExp(String.raw`^/blog(?=/${BLOG_DEV_PATH})`);
// A quoted or url(...) root path; not the module path that names a module's own HMR context, which must stay the server's.
const blogDevReference = new RegExp(String.raw`(?<!createHotContext\()(["'\x60(]\s*)/(?=${BLOG_DEV_PATH})`, "g");
const rewriteBlogBody = (body, path) => {
  body = body.replace(blogDevReference, "$1/blog/");
  // The Vite client: fetch updated modules from /blog/... and open the HMR socket at /blog/.
  if (path.startsWith("/@vite/client")) body = body.replace(/(const base(?:\$1)? = )"\/" \|\| "\/";/g, '$1"/blog/";').replace('${"/"}`', '${"/blog/"}`');
  return body;
};
const blogUrl = (url) => url.replace(blogDevPath, "");

function forwardToBlog(req, res) {
  const url = blogUrl(req.url);
  // No compression, so the body can be rewritten; no If-None-Match, so the browser cannot keep a copy from before the rewrite.
  const { "if-none-match": _, ...headers } = req.headers;
  const upstream = request({ host: "localhost", port: blogPort, method: req.method, path: url, headers: { ...headers, host: `localhost:${blogPort}`, "accept-encoding": "identity" } }, (blogRes) => {
    const type = blogRes.headers["content-type"] ?? "";
    if (!/text\/html|javascript|text\/css/.test(type)) {
      res.writeHead(blogRes.statusCode, blogRes.headers);
      blogRes.pipe(res);
      return;
    }
    const chunks = [];
    blogRes.on("data", (chunk) => chunks.push(chunk));
    blogRes.on("end", () => {
      const body = rewriteBlogBody(Buffer.concat(chunks).toString("utf8"), url);
      const { "content-length": _length, etag: _etag, ...rest } = blogRes.headers;
      res.writeHead(blogRes.statusCode, { ...rest, "content-length": Buffer.byteLength(body) });
      res.end(body);
    });
  });
  upstream.on("error", () => {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(`The blog's dev server (port ${blogPort}) is not answering yet; reload in a moment.`);
  });
  req.pipe(upstream);
}

function forwardSocketToBlog(req, socket, head) {
  const url = req.url.replace(/^\/blog\/(?=\?|$)/, "/"); // the blog's HMR socket is at / on its own server
  const upstream = connect(blogPort, "localhost", () => {
    const lines = [`${req.method} ${url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${/^host$/i.test(req.rawHeaders[i]) ? `localhost:${blogPort}` : req.rawHeaders[i + 1]}`);
    upstream.write(lines.join("\r\n") + "\r\n\r\n");
    if (head?.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
}

function blogDevServer() {
  return {
    name: "blog-dev-server",
    hooks: {
      "astro:server:setup": ({ server, logger }) => {
        // A config change restarts the dev server in the same process: stop the blog server that the old config started.
        stopBlog();
        // --ignore-lock: this server owns the child and stops it, so the child needs no lock file. Without it, a blog dev
        // server already running on its own (`npm run dev:blog`) holds blog/'s lock and the child refuses to start; and when
        // an agent runs `npm run dev`, Astro would move the child to the background, where stopBlog cannot reach it.
        const child = spawn("npm", ["run", "dev:blog", "--", "--port", String(blogPort), "--strictPort", "--ignore-lock"], { cwd: new URL("./blog/", import.meta.url), stdio: ["ignore", "inherit", "inherit"], detached: true });
        child.on("error", (error) => logger.warn(`could not start the blog's dev server (run npm --prefix blog install): ${error.message}`));
        globalThis.blogDevChild = child;
        if (!globalThis.blogDevExitHook) {
          globalThis.blogDevExitHook = true;
          process.on("exit", stopBlog);
          for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => { stopBlog(); process.exit(); });
        }
        // GitHub Pages redirects /blog to /blog/; do the same here, before the blog's requests are forwarded.
        server.middlewares.use((req, res, next) => {
          if (req.url === "/blog") {
            res.writeHead(301, { Location: "/blog/" });
            res.end();
          } else if (req.url.startsWith("/blog/")) forwardToBlog(req, res);
          else next();
        });
        // The Vite client of a blog page opens its HMR socket at /blog/ (see rewriteBlogBody); the site's own socket is at /.
        server.httpServer?.on("upgrade", (req, socket, head) => {
          if (req.url.startsWith("/blog/")) forwardSocketToBlog(req, socket, head);
        });
        logger.info(`blog dev server on port ${blogPort}, served here at /blog/`);
      },
      "astro:server:done": stopBlog,
    },
  };
}

export default defineConfig({
  site: "https://bhoov.com",
  outDir: "./build", // gh-pages publishes this directory
  build: {
    // Write `cv.html` instead of `cv/index.html`.
    // This keeps the old URLs and lets the relative asset paths in `_data/*.yaml` resolve from every page.
    format: "file",
  },
  integrations: [mdx(), blogDevServer()],
  markdown: {
    shikiConfig: { theme: "github-light" },
  },
  redirects: {
    "/holdmetight": "https://forms.gle/BNWQT3UeYmbqBpCf8",
    // The old project pages; each work now has its page at /research/<slug> (src/pages/research/[slug].astro).
    "/nrgpt": "/research/nrgpt",
    "/epadam": "/research/lsrdam",
    "/drdam": "/research/drdam",
    "/energy-transformer": "/research/energy-transformer",
    "/memory-in-plain-sight": "/research/memory-in-plain-sight",
    // HAMUX is covered by the Associative Memory tutorial and no longer has its own page.
    "/research/hamux": "/research/am-tutorial",
  },
});
