# Table of Contents Script

A small JS utility to generate a table of contents on Haiilo wiki pages.
`toc_tamper.js` is a template for using toc.js with Tampermonkey.

> **Note:** This project is not affiliated with, endorsed, or sponsored by Haiilo. It is an independent utility created to enhance the user experience on Haiilo wiki pages.

Limitation: The script currently only works with RTF text field widgets (both the Froala `coyo-rich-text-editor-widget` and the CKEditor `coyo-rich-text-ckeditor-widget`) on wiki pages (wikis are built with those by default). The script can handle multiple RTF widgets.

## Minify the script

Prerequisites:

- Node.js (22+ recommended)
- npm

Install

```bash
npm install
```

Build / Minify

This project uses `esbuild` to produce a minified bundle. It will automatically exclude all `console` calls.

```bash
npm run minify
# outputs: dist/toc.min.js
```

## How to Use

After minifying the script, inject it into your Haiilo instance using the tracking code feature:

1. Navigate to your Haiilo admin settings
2. Go to the tracking code section
3. Copy the contents of `dist/toc.min.js` and paste it wrappend inside a `<script>` tag, into the tracking code field
4. Save your changes

The script will automatically generate a table of contents on wiki pages that contain more than 2 headers. The script does not permanently alter content - the TOC is only temporary.

### Alternative: Browser Extension

For testing or personal use, you can use the Tampermonkey helper script:

1. Install [Tampermonkey](https://www.tampermonkey.net/) browser extension
2. Use `toc_tamper.js` as a template
3. Update the script to include your minified code

## How It Works

### SPA Navigation Detection

The script is designed to be injected via Haiilo's tracking script functionality, which loads after the SPA framework has initialized. To reliably detect navigation in this late-load scenario:

- **URL Polling:** Checks `window.location.href` every 500ms to detect SPA route changes
- **Popstate Listener:** Fast-path for browser back/forward navigation
- **Wiki Pattern Matching:** Uses regex `/\/pages\/.*\/apps\/wiki\//` to identify wiki pages

When entering a wiki page (including wiki-to-wiki navigation), the script cleans up any existing TOC and observers, then reinitializes for the new page.

### Two-Tier Observer System

The script uses nested MutationObservers to handle asynchronous content loading:

#### Tier 1: `wikiArticleWatcher`

- **Target:** `document.body`
- **Purpose:** Wait for the `.wiki-article` container to appear in the DOM
- **Lifecycle:** Self-destructs once `.wiki-article` is found

#### Tier 2: `contentObserver`

- **Target:** `.wiki-article` element
- **Purpose:** Watch for rich text containers (`.rte-html-container` inside `coyo-rich-text-editor-widget` or `coyo-rich-text-ckeditor-widget`) that hold the actual headers
- **Triggers:** When matching content nodes are added
- **Debouncing:** 50ms delay prevents duplicate TOC generation during rapid DOM updates

#### Flow

```
URL change → attachWikiObserver()
                ↓
          .wiki-article exists?
          ↙              ↘
       NO                 YES
        ↓                  ↓
  wikiArticleWatcher   contentObserver
  (wait for container) (watch for content)
        ↓                  ↓
        └──────────────────┘
                ↓
         generateCoyoTOC()
```

### TOC Generation Logic

- **Threshold:** Requires > 2 headers OR presence of `#enable-toc` element
- **ID Assignment:** Each header gets a stable ID (`toc-{index}-{slug}`) for anchor links
- **Insertion Point:** After the article title (`[data-test="wiki-article-title-details-view"]`), before main content
- **Smooth Scrolling:** Click handlers with 65px offset for fixed headers
- **Localization:** Title switches between "Table of Contents" (English) and "Inhaltsverzeichnis" (German) based on `document.documentElement.lang`
