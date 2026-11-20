// Site-wide constants used by the layouts and the home page.
export const site = {
  title: 'Blog',
  // The deployed blog's address: bhoov.com serves it under /blog/ (astro.config.mjs sets the base path).
  url: 'https://bhoov.com/blog/',
  // The link before the blog's title on every page, back to the main site.
  home: { href: 'https://bhoov.com/', label: 'Benjamin Hoover' },
  author: 'Benjamin Hoover',
  description: 'Talks and interactive essays by Benjamin Hoover on associative memory, energy-based models and reasoning.',
  lede: 'Talks and interactive essays on associative memory, energy-based models and reasoning. Each post has live figures, and most have the slide deck from the talk.',
}

// "18 September 2026" and "2026-09-18" for a front-matter date.
export const longDate = (date) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const isoDate = (date) => new Date(date).toISOString().slice(0, 10)
