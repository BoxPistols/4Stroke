/**
 * Markdown Renderer Module
 * Provides real-time markdown rendering for textareas
 */

import { marked } from 'https://cdn.jsdelivr.net/npm/marked@12.0.0/lib/marked.esm.js';
import DOMPurify from 'https://cdn.jsdelivr.net/npm/dompurify@3.0.8/dist/purify.es.mjs';

// Configure marked options
marked.setOptions({
  breaks: true,       // Convert \n to <br>
  gfm: true,          // GitHub Flavored Markdown
  headerIds: true,
  mangle: false,
  sanitize: false     // We'll use DOMPurify instead
});

let lastActiveTextarea = null;
let shortcutHandler = null;

function isMacPlatform() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
}

function getShortcutHint() {
  return isMacPlatform() ? '⌘E / ⌘⇧E' : 'Ctrl+E / Ctrl+Shift+E';
}

/**
 * Create preview container for a textarea
 */
function createPreviewContainer(textarea) {
  const container = document.createElement('div');
  container.className = 'markdown-preview';
  container.id = `preview-${textarea.id}`;
  container.style.display = 'none';

  // Match textarea's styling
  container.classList.add('stroke-preview');

  container.addEventListener('click', () => {
    lastActiveTextarea = textarea;
  });

  // Insert after textarea
  textarea.parentNode.insertBefore(container, textarea.nextSibling);

  return container;
}

/**
 * Create toggle button for edit/preview mode
 */
function createToggleButton(textarea, preview) {
  const strokeBox = textarea.closest('.garage-stroke-box');
  if (!strokeBox) return null;

  const h3 = strokeBox.querySelector('h3');
  if (!h3) return null;

  // Create button container
  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'markdown-toggle-container';

  const button = document.createElement('button');
  button.className = 'markdown-toggle-btn';
  button.type = 'button';
  button.textContent = 'Preview';
  button.title = `Toggle Markdown Preview (${getShortcutHint()})`;

  button.addEventListener('click', (e) => {
    e.preventDefault();
    lastActiveTextarea = textarea;
    togglePreview(textarea, preview, button);
  });

  buttonContainer.appendChild(button);
  h3.appendChild(buttonContainer);

  return button;
}

/**
 * Toggle between edit and preview mode
 */
function togglePreview(textarea, preview, button) {
  const isPreview = preview.style.display !== 'none';
  lastActiveTextarea = textarea;

  if (isPreview) {
    // Switch to edit mode
    preview.style.display = 'none';
    textarea.style.display = '';
    button.textContent = 'Preview';
    button.classList.remove('active');
    textarea.focus();
  } else {
    // Switch to preview mode
    renderMarkdown(textarea, preview);
    textarea.style.display = 'none';
    preview.style.display = '';
    button.textContent = 'Edit';
    button.classList.add('active');
  }
}

/**
 * Render markdown content
 */
function renderMarkdown(textarea, preview) {
  const content = textarea.value || '';

  // Convert markdown to HTML
  const rawHtml = marked.parse(content);

  // Sanitize HTML to prevent XSS
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'strong', 'em', 'u', 's', 'del',
      'ul', 'ol', 'li',
      'blockquote', 'code', 'pre',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'input', 'label'  // For checkboxes
    ],
    ALLOWED_ATTR: [
      'href', 'title', 'alt', 'src',
      'type', 'checked', 'disabled',
      'class', 'id'
    ],
    ALLOW_DATA_ATTR: false
  });

  preview.innerHTML = cleanHtml || '<p class="empty-preview">No content</p>';

  // Handle checkboxes for task lists
  processTaskLists(preview);
}

/**
 * Process GitHub-style task lists
 */
function processTaskLists(preview) {
  const checkboxes = preview.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(checkbox => {
    // Make checkboxes readonly in preview mode
    checkbox.disabled = true;
  });
}

/**
 * Initialize markdown rendering for all textareas
 */
export function initMarkdownRenderer() {
  const textareas = document.querySelectorAll('textarea.stroke');
  lastActiveTextarea = null;

  textareas.forEach(textarea => {
    // Create preview container
    const preview = createPreviewContainer(textarea);

    // Create toggle button
    createToggleButton(textarea, preview);

    // Track last focused stroke so shortcut works even after entering preview mode
    textarea.addEventListener('focus', () => {
      lastActiveTextarea = textarea;
    });

    // Store reference for later use
    textarea.dataset.previewId = preview.id;
  });

  // Setup keyboard shortcuts
  setupKeyboardShortcuts();

  console.log('✓ Markdown renderer initialized for', textareas.length, 'textareas');
}

/**
 * Setup keyboard shortcuts for toggling preview (Mac: Cmd, Win/Linux: Ctrl)
 * Supports Cmd/Ctrl + E and Cmd/Ctrl + Shift + E (avoids Chrome-reserved Cmd+Shift+M/P)
 */
function setupKeyboardShortcuts() {
  if (shortcutHandler) {
    window.removeEventListener('keydown', shortcutHandler, true);
  }

  shortcutHandler = (e) => {
    const isEKey = e.code === 'KeyE' || (e.key || '').toLowerCase() === 'e';
    if (!(e.metaKey || e.ctrlKey) || e.altKey || !isEKey) return;

    // Resolve target textarea: focused textarea -> stroke box containing active element -> last active stroke
    const activeElement = document.activeElement;
    let targetTextarea = null;

    if (activeElement?.tagName === 'TEXTAREA' && activeElement.classList.contains('stroke')) {
      targetTextarea = activeElement;
    } else if (activeElement?.closest) {
      const strokeBox = activeElement.closest('.garage-stroke-box');
      if (strokeBox) {
        targetTextarea = strokeBox.querySelector('textarea.stroke');
      }
    }

    if (!targetTextarea && lastActiveTextarea && document.contains(lastActiveTextarea)) {
      targetTextarea = lastActiveTextarea;
    }

    if (!targetTextarea) return;

    const preview = getPreview(targetTextarea);
    const button = targetTextarea.closest('.garage-stroke-box')?.querySelector('.markdown-toggle-btn');
    if (preview && button) {
      e.preventDefault();
      e.stopPropagation();
      togglePreview(targetTextarea, preview, button);
    }
  };

  window.addEventListener('keydown', shortcutHandler, true);
}

/**
 * Get preview element for a textarea
 */
export function getPreview(textarea) {
  const previewId = textarea.dataset.previewId;
  return previewId ? document.getElementById(previewId) : null;
}

/**
 * Check if textarea is in preview mode
 */
export function isPreviewMode(textarea) {
  const preview = getPreview(textarea);
  return preview && preview.style.display !== 'none';
}

/**
 * Force switch to edit mode (useful when user wants to edit)
 */
export function switchToEditMode(textarea) {
  const preview = getPreview(textarea);
  if (!preview) return;

  const strokeBox = textarea.closest('.garage-stroke-box');
  const button = strokeBox?.querySelector('.markdown-toggle-btn');

  if (preview.style.display !== 'none') {
    togglePreview(textarea, preview, button);
  }
}

/**
 * Update preview if currently in preview mode
 * Useful when textarea value changes externally (e.g., from minimap sync)
 */
export function updatePreviewIfActive(textarea) {
  const preview = getPreview(textarea);
  if (!preview) return;

  // Only update if currently in preview mode
  if (preview.style.display !== 'none') {
    renderMarkdown(textarea, preview);
  }
}
