# bilalhussain.no

Personal site, built by GitHub Pages with Jekyll.

## Pages

| Address | File |
| --- | --- |
| `/` | `index.html` |
| `/projects/` | `projects/index.html` |
| `/projects/fireseason/app/` | `projects/fireseason/app/index.html` + `assets/js/fireseason.js` |
| `/cv/` | `cv/index.html` |
| `/blog/` | `blog/index.html`, posts in `_posts/` |
| `/contact/` | `contact/index.html` |

The menu is in `_includes/nav.html` and the shared page frame in `_layouts/default.html`.

## Writing a blog post

Add a file to `_posts/` named `YYYY-MM-DD-some-title.md`. See `_drafts/example-post.md` for the format.
It shows up at `/blog/some-title/` a minute after the commit.

## Contact form

The form sends through [Web3Forms](https://web3forms.com). Put the access key in `contact_form_key` in `_config.yml`.
The key only allows sending messages to the inbox it was made for. The email address itself is never on the site.

## FireSeason data

`projects/fireseason/data/` is exported from the FireSeason repo:

    python tools/export_fireseason.py ../FireSeason-Nasa-Hackathon projects/fireseason/data

## Daily puzzle

`assets/data/puzzles.json` holds 424 puzzles from the Lichess puzzle database (CC0).
The puzzle shown is picked from the date, so everyone sees the same one on a given day.
