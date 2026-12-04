// Froala (legacy) and CKEditor rich text widgets
const containerSelector = ":is(coyo-rich-text-editor-widget, coyo-rich-text-ckeditor-widget) .rte-html-container";
const headerSelector = "h1,h2,h3,h4,h5,h6";
const TOC_MARKER_ID = "fhs-toc-generated";
const WIKI_PATTERN = /\/pages\/.*\/apps\/wiki\//;

let headers = null;
let contentObserver = null;
let wikiArticleWatcher = null;
let currentUrl = window.location.href;

function isWikiPage() {
  return WIKI_PATTERN.test(window.location.pathname);
}

function getTocTitle() {
  const lang = document.documentElement.lang || 'en';
  return lang.startsWith('de') ? 'Inhaltsverzeichnis' : 'Table of Contents';
}

// Condition: more than two headers or toc-flag set
function shouldCreateToc() {
  headers = document.querySelectorAll(`${containerSelector} :is(${headerSelector})`);
  if (document.getElementById('enable-toc')) {
    console.log('[TOC Check] 🎌 enable-toc flag found');
    return true;
  }
  console.log(`[TOC Check] 📊 Found ${headers.length} headers (need >2 to create TOC)`);
  return headers.length > 2;
}

function slugify(text) {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTocSection(tocContent) {
  const section = document.createElement('section');
  section.id = TOC_MARKER_ID;
  section.className = 'cui-pb-l';

  section.innerHTML = `
    <div coyomentionpeek class="rte-html-container fr-view cat-article">
      ${tocContent}
    </div>
    <div style=" border;border-top-style: solid;border-top-width: 1px;margin-top: 1.5rem;border-color: rgba(105, 118, 135, 0.25);"></div>
  `;

  return section;
}

function generateCoyoTOC() {
  console.log('[TOC] 🔨 generateCoyoTOC() called');

  if (!shouldCreateToc()) {
    console.log('[TOC] ❌ Should not create TOC (conditions not met)');
    return;
  }
  console.log('[TOC] ✅ Should create TOC - conditions met');

  // Don't create TOC if already exists
  if (document.getElementById(TOC_MARKER_ID)) {
    console.log('[TOC] ⚠️ TOC already exists, skipping');
    return;
  }

  // Assign stable ids to all headers
  const allHeaders = Array.from(headers);
  if (!allHeaders.length) {
    console.log('[TOC] ❌ No headers found, aborting');
    return;
  }
  console.log(`[TOC] 📝 Found ${allHeaders.length} headers to process`);

  allHeaders.forEach((header, idx) => {
    if (!header.id || header.id === 'isPasted') {
      const slug = slugify(header.textContent || ('header-' + idx));
      header.id = `toc-${idx}-${slug}`;
    }
  });

  // Build TOC HTML
  let tocHtml = `<h3 id="toc-js">${getTocTitle()}</h3><ul style="padding-left:1rem; display: flex; flex-direction: column; gap: 0.2rem;" class="toc-list">`;

  const minLevel = Math.min(...allHeaders.map(h => parseInt(h.tagName.substring(1), 10)));

  allHeaders.forEach((header) => {
    const rawText = header.textContent?.trim();
    if (!rawText) return;
    const text = escapeHtml(rawText);

    const level = parseInt(header.tagName.substring(1), 10);
    const indent = (level - minLevel) * 12;
    const listStyle = (level - minLevel) < 1 ? 'disc' : 'circle';
    tocHtml += `<li style="margin-left: ${indent}px; list-style-type: ${listStyle};"><a href="#${header.id}" class="toc-link" style="text-decoration: underline;">${text}</a></li>`;
  });

  tocHtml += '</ul>';

  const tocSection = createTocSection(tocHtml);

  // Find insertion point - after the article header sections, before the main content section
  const wikiArticle = document.querySelector('.wiki-article');
  if (!wikiArticle) return;

  const headline = wikiArticle.querySelector('[data-test="wiki-article-title-details-view"]');
  if (headline) {
    headline.after(tocSection);
    console.log('[TOC] ✨ TOC successfully inserted into DOM');
  } else {
    console.log('[TOC] ⚠️ Could not find headline insertion point');
  }

  // Add click handlers for smooth scrolling
  const tocLinks = tocSection.querySelectorAll('.toc-link');
  tocLinks.forEach(link => {
    link.addEventListener('click', function (e) {
      e.preventDefault();
      const targetId = this.getAttribute('href').substring(1);
      const target = document.getElementById(targetId);
      if (!target) return;

      const rect = target.getBoundingClientRect();
      const scrollOffset = 65;
      const top = window.scrollY + rect.top - scrollOffset;
      window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });
}

// Debounced trigger for TOC generation
let tocTimer = null;
function scheduleTOCUpdate() {
  console.log('[TOC] 📅 Scheduling TOC update (debounced 50ms)');
  clearTimeout(tocTimer);
  tocTimer = setTimeout(() => {
    console.log('[TOC] ⚡ Executing scheduled TOC generation');
    generateCoyoTOC();
  }, 50);
}

// Create observer for content changes - watches for new containers
function createContentObserver() {
  return new MutationObserver((mutations) => {
    console.log(`[TOC Observer] 👀 Content change detected (${mutations.length} mutation(s))`);
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (!n || !n.querySelector) continue;
        // Check if new containers were added
        if ((n.matches && n.matches(containerSelector)) ||
          (n.querySelectorAll && n.querySelectorAll(containerSelector).length)) {
          console.log('[TOC Observer] 🎯 New container found, triggering TOC update');
          scheduleTOCUpdate();
          return;
        }
      }
    }
    console.log('[TOC Observer] ℹ️ No relevant containers in this mutation batch');
  });
}

// Wait for .wiki-article to appear, then attach observer to it
function attachWikiObserver() {
  console.log('[TOC Setup] 🔍 attachWikiObserver() called');
  const wikiArticle = document.querySelector('.wiki-article');

  if (wikiArticle) {
    // Wiki article exists, attach observer directly
    console.log('[TOC Setup] ✅ .wiki-article found in DOM');
    if (contentObserver) {
      console.log('[TOC Setup] 🔄 Disconnecting existing content observer');
      contentObserver.disconnect();
    }
    contentObserver = createContentObserver();
    contentObserver.observe(wikiArticle, {
      childList: true,
      subtree: true
    });
    console.log('[TOC Setup] 👁️ Content observer now watching .wiki-article');
    scheduleTOCUpdate();
  } else {
    // Wiki article doesn't exist yet, watch body for it to appear
    console.log('[TOC Setup] ⏳ .wiki-article not found, watching body for it to appear');
    if (wikiArticleWatcher) {
      wikiArticleWatcher.disconnect();
    }
    wikiArticleWatcher = new MutationObserver((mutations) => {
      if (document.querySelector('.wiki-article')) {
        // Wiki article appeared, switch to observing it
        console.log('[TOC Watcher] 🎉 .wiki-article appeared in DOM!');
        wikiArticleWatcher.disconnect();
        wikiArticleWatcher = null;
        attachWikiObserver();
      }
    });
    wikiArticleWatcher.observe(document.body, {
      childList: true,
      subtree: true
    });
    console.log('[TOC Setup] 👁️ Watcher now monitoring body for .wiki-article');
  }
}

// Detach all observers and clean up
function detachWikiObserver() {
  console.log('[TOC Cleanup] 🧹 Detaching observers and cleaning up');
  if (contentObserver) {
    contentObserver.disconnect();
    contentObserver = null;
    console.log('[TOC Cleanup] ✅ Content observer disconnected');
  }
  if (wikiArticleWatcher) {
    wikiArticleWatcher.disconnect();
    wikiArticleWatcher = null;
    console.log('[TOC Cleanup] ✅ Wiki article watcher disconnected');
  }
  clearTimeout(tocTimer);

  // Remove TOC if it exists
  const existingToc = document.getElementById(TOC_MARKER_ID);
  if (existingToc) {
    existingToc.remove();
    console.log('[TOC Cleanup] 🗑️ Existing TOC removed from DOM');
  }
}

// Handle URL changes
function handleUrlChange() {
  const newUrl = window.location.href;

  if (newUrl === currentUrl) return;

  console.log('[TOC Navigation] 🔄 URL changed:', newUrl);

  const wasWikiPage = WIKI_PATTERN.test(currentUrl);
  const isNowWikiPage = WIKI_PATTERN.test(newUrl);

  console.log(`[TOC Navigation] 📊 Was wiki: ${wasWikiPage}, Is wiki: ${isNowWikiPage}`);

  currentUrl = newUrl;

  if (isNowWikiPage) {
    // Clean up old TOC and observers before re-attaching
    console.log('[TOC Navigation] ➡️ Navigated to wiki page');
    detachWikiObserver();
    attachWikiObserver();
  } else if (wasWikiPage) {
    console.log('[TOC Navigation] ⬅️ Navigated away from wiki page');
    detachWikiObserver();
  }
}

// Poll for URL changes — reliable for late-loaded scripts in SPAs
console.log('[TOC Init] 🚀 TOC script loaded');
const pollInterval = setInterval(handleUrlChange, 500);
window.addEventListener('popstate', handleUrlChange);
console.log('[TOC Init] ⏱️ URL polling started (500ms interval)');

// Initialize on load
if (isWikiPage()) {
  console.log('[TOC Init] ✅ Current page is a wiki page, initializing...');
  attachWikiObserver();
} else {
  console.log('[TOC Init] ℹ️ Current page is not a wiki page, standing by...');
}