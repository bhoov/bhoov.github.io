# Blog

The blog at https://bhoov.com/blog/, made with [Bloggie](https://github.com/bhoov/bloggie): interactive posts, each with an optional slide deck.
It is a separate Astro project inside the main site's repository, with its own `package.json` (npm, not pnpm).

## Write

```sh
cd blog
npm install
npm run dev      # the whole site, the same as npm run dev in the main site: http://localhost:4321/blog/
```

A post is one folder, `src/pages/posts/<slug>/`: `index.mdx`, and `slides.mdx` for its deck.
A post with `tags: [wip]` shows 🚧 on the home page; it is still published when the site deploys.
To keep a post off the site, start its folder name with `_`.
The example post that shows every feature is `bloggie/template/src/pages/posts/how-this-blog-works/`.
Set the title, author and home link in `src/site.js`.

## Publish

The main site's deploy builds this blog and copies `dist/` to `build/blog/` (see `../README.md`).
`npm run build` here builds only the blog, into `dist/`, and checks every link and citation.

## Change Bloggie

The engine is `bloggie/`, a git subtree of https://github.com/bhoov/bloggie.
Edit it in place; the dev server shows each change.
Commit the change, then:

```sh
npm run bloggie:update                                   # merge Bloggie's latest main into bloggie/
npm run bloggie:push -- -m "What changed" --body "Why"   # list what would be sent; nothing is sent
npm run bloggie:push -- -m "What changed" --yes --main   # send it to Bloggie's main (or omit --main for a pull request)
```

Only the content of `bloggie/` goes to Bloggie, as one commit; this repository's commits and messages do not.
Never run `git subtree push` or `git subtree split`.
