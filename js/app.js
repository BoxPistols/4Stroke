// Storage service import
import { getStorageMode, isLocalMode, isOnlineMode, Storage, downgradeToLocalIfNeeded } from './storage-service.js';
import { waitForFirebaseCheck } from './firebase-available.js';

// URL converter import
import { processPastedText, processPastedTextSync } from './url-converter.js';

// Settings import
import {
  initializeSettings,
  openSettingsModal,
  closeSettingsModal,
  saveSettingsFromForm,
  resetSettings,
  resetSettingsWithConfirmation,
  showConfirmation,
  getGarageDataIdFromPosition,
  getPositionFromGarageDataId,
  loadSettings
} from './settings.js';

// Minimap import
import {
  initializeMinimap,
  setMinimapUserId
} from './minimap.js';

// Markdown renderer import
import { initMarkdownRenderer } from './markdown-renderer.js';

// Utilities import
import { TIMINGS, BREAKPOINTS, FEATURES, GARAGE } from './constants.js';
import { debounce } from './utils/debounce.js';
import { confirmDialog } from './utils/confirm-dialog.js';
import { DOM, showAutoSaveMessage } from './utils/dom-cache.js';
// Note: numberToGarageId and getNotePosition are no longer needed here
// as we use getGarageDataIdFromPosition for garage order mapping

// Debounce timer
let saveTimer = null;

document.addEventListener("DOMContentLoaded", async function () {
  // Firebase可用性チェックを待ち、利用不可ならローカルモードにダウングレード
  await waitForFirebaseCheck();
  downgradeToLocalIfNeeded();

  const mode = getStorageMode();
  console.log(`[INFO] App starting in ${mode} mode`);

  // Note: DOM elements and autoSave function are now imported from dom-cache.js

  /**
   * Load data from storage (Local or Firestore)
   * Uses garage order mapping to display data at correct UI positions
   *
   * The garage order determines which garage data is displayed at each UI position:
   * - UI positions (DOM elements) are fixed: garageA, garageB, garageC, garageD
   * - Data displayed at each position depends on garageOrder setting
   *
   * Example: If garageOrder is ['garageC', 'garageA', 'garageD', 'garageB']
   * - Position 0 (DOM garageA) displays GARAGE-C's title and strokes
   * - Position 1 (DOM garageB) displays GARAGE-A's title and strokes
   * - etc.
   */
  async function loadData(userId) {
    try {
      console.log('[INFO] Loading data...', { userId, mode: getStorageMode() });
      const garages = await Storage.loadAllGarages(userId);
      console.log('[INFO] Garages loaded:', garages);

      const textareas = DOM.textareas;
      const uiPositionIds = ['garageA', 'garageB', 'garageC', 'garageD'];

      // Populate UI using garage order mapping
      for (let uiPosition = 0; uiPosition < GARAGE.COUNT; uiPosition++) {
        // Get which garage data should be displayed at this UI position
        const dataGarageId = getGarageDataIdFromPosition(uiPosition);
        const garage = garages[dataGarageId];
        const uiGarageId = uiPositionIds[uiPosition];

        // Safety check: skip if garage data is missing
        if (!garage) {
          console.warn(`[WARNING] No data for ${dataGarageId}`);
          continue;
        }

        // Update the garage title (h2 element)
        const garageElement = document.getElementById(uiGarageId);
        if (garageElement) {
          const titleElement = garageElement.querySelector('.garage-title');
          if (titleElement) {
            const garageLetter = dataGarageId.replace('garage', '');
            titleElement.textContent = `GARAGE-${garageLetter}`;
          }
        }

        // Set title input (using UI position's DOM element)
        const titleInput = DOM.getTitleInput(uiGarageId);
        if (titleInput) {
          titleInput.value = garage.title || '';
        }

        // Set strokes (4 strokes per garage)
        for (let j = 1; j <= GARAGE.STROKES_PER_GARAGE; j++) {
          const strokeIndex = uiPosition * GARAGE.STROKES_PER_GARAGE + j;
          const textarea = textareas[strokeIndex - 1];
          if (textarea) {
            textarea.value = garage[`stroke${j}`] || '';
          }
        }
      }

      console.log('[SUCCESS] Data loaded');
    } catch (error) {
      console.error('[ERROR] Data load failed:', error);
      console.error('[ERROR] Error details:', {
        message: error.message,
        stack: error.stack,
        name: error.name
      });
      alert(`Failed to load data. Please refresh the page.\n\nError: ${error.message}`);
    }
  }

  /**
   * Setup textarea input event listeners
   * Uses garageOrder mapping to save data to the correct garage
   */
  function setupTextareaListeners(userId) {
    const textareas = DOM.textareas;

    textareas.forEach((elm, i) => {
      // Calculate UI position and stroke number from textarea index
      const uiPosition = Math.floor(i / GARAGE.STROKES_PER_GARAGE); // 0-3
      const strokeNum = (i % GARAGE.STROKES_PER_GARAGE) + 1; // 1-4

      // Keyup event with debounce
      elm.addEventListener("keyup", (event) => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
          // Get the data garage ID from UI position using garageOrder mapping
          const garageId = getGarageDataIdFromPosition(uiPosition);
          const fieldKey = `stroke${strokeNum}`;

          try {
            await Storage.saveStroke(userId, garageId, fieldKey, event.target.value);
            showAutoSaveMessage();
          } catch (error) {
            console.error('[ERROR] Save failed:', error);
          }
        }, TIMINGS.DEBOUNCE_DELAY);
      });

      // URL to Markdown conversion on paste
      if (FEATURES.URL_CONVERSION_ENABLED) {
        elm.addEventListener("paste", async (event) => {
          event.preventDefault();

          const pastedText = (event.clipboardData || window.clipboardData).getData('text');
          if (!pastedText) return;

          console.log('[INFO] URL conversion: Processing pasted text');

          try {
            const processedText = await processPastedText(pastedText);

            // Insert processed text at cursor position
            const start = elm.selectionStart;
            const end = elm.selectionEnd;
            const currentValue = elm.value;

            elm.value = currentValue.substring(0, start) + processedText + currentValue.substring(end);

            // Set cursor position after inserted text
            const newCursorPos = start + processedText.length;
            elm.setSelectionRange(newCursorPos, newCursorPos);

            // Trigger save - use garageOrder mapping
            const garageId = getGarageDataIdFromPosition(uiPosition);
            const fieldKey = `stroke${strokeNum}`;

            await Storage.saveStroke(userId, garageId, fieldKey, elm.value);
            showAutoSaveMessage();

            console.log('[SUCCESS] URL conversion completed');
          } catch (error) {
            console.error('[ERROR] URL conversion failed:', error);
            // Fallback: insert original text
            const start = elm.selectionStart;
            const end = elm.selectionEnd;
            const currentValue = elm.value;
            elm.value = currentValue.substring(0, start) + pastedText + currentValue.substring(end);
          }
        });
      }
    });
  }

  /**
   * Setup title input event listeners
   * Uses garageOrder mapping to save title to the correct garage
   */
  function setupTitleListeners(userId) {
    const titleInputs = DOM.titleInputs;

    titleInputs.forEach((input, i) => {
      const uiPosition = i; // Title input index corresponds to UI position (0-3)

      input.addEventListener("keyup", (event) => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
          // Get the data garage ID from UI position using garageOrder mapping
          const garageId = getGarageDataIdFromPosition(uiPosition);
          try {
            await Storage.saveTitle(userId, garageId, event.target.value);
            showAutoSaveMessage();
          } catch (error) {
            console.error('[ERROR] Title save failed:', error);
          }
        }, TIMINGS.DEBOUNCE_DELAY);
      });
    });
  }

  /**
   * Setup stroke delete button listeners
   * Uses garageOrder mapping to delete from the correct garage
   */
  function setupStrokeDeleteListeners(userId) {
    const clearBtns = DOM.clearBtns;
    const textareas = DOM.textareas;

    clearBtns.forEach((btn, i) => {
      // Calculate UI position and stroke number from button index
      const uiPosition = Math.floor(i / GARAGE.STROKES_PER_GARAGE); // 0-3
      const strokeNum = (i % GARAGE.STROKES_PER_GARAGE) + 1; // 1-4

      btn.addEventListener("click", async () => {
        const textarea = textareas[i];
        if (!textarea.value) {
          return;
        }

        const ok = await confirmDialog("Delete this stroke?", {
          title: "Delete Stroke",
          confirmLabel: "Delete",
          cancelLabel: "Cancel",
          danger: true,
        });
        if (ok) {
          // Get the data garage ID from UI position using garageOrder mapping
          const garageId = getGarageDataIdFromPosition(uiPosition);
          const fieldKey = `stroke${strokeNum}`;

          try {
            await Storage.deleteStroke(userId, garageId, fieldKey);
            textarea.value = "";
            showAutoSaveMessage();
          } catch (error) {
            console.error('[ERROR] Delete failed:', error);
          }
        }
      });
    });
  }

  /**
   * Setup title delete button listeners
   * Uses garageOrder mapping to delete from the correct garage
   */
  function setupTitleDeleteListeners(userId) {
    const titleDeleteBtns = DOM.titleDeleteBtns;

    titleDeleteBtns.forEach((btn, i) => {
      const uiPosition = i; // Title delete button index corresponds to UI position (0-3)

      btn.addEventListener("click", async () => {
        const titleInput = btn.previousElementSibling;
        if (!titleInput.value) {
          return;
        }

        const ok = await confirmDialog(`Delete "${titleInput.value}"?`, {
          title: "Delete Title",
          confirmLabel: "Delete",
          cancelLabel: "Cancel",
          danger: true,
        });
        if (ok) {
          // Get the data garage ID from UI position using garageOrder mapping
          const garageId = getGarageDataIdFromPosition(uiPosition);

          try {
            await Storage.saveTitle(userId, garageId, '');
            titleInput.value = "";
            showAutoSaveMessage();
          } catch (error) {
            console.error('[ERROR] Title delete failed:', error);
          }
        }
      });
    });
  }

  /**
   * Setup garage delete button listeners
   * Uses garageOrder mapping to delete the correct garage's data
   */
  function setupGarageDeleteListeners(userId) {
    const garageClearBtns = DOM.garageClearBtns;
    const textareas = DOM.textareas;
    const titleInputs = DOM.titleInputs;

    garageClearBtns.forEach((btn, garageIndex) => {
      const uiPosition = garageIndex; // Garage button index corresponds to UI position (0-3)

      btn.addEventListener("click", async () => {
        // Get the data garage ID from UI position using garageOrder mapping
        const garageId = getGarageDataIdFromPosition(uiPosition);
        const garageLetter = garageId.replace('garage', '');

        const ok = await confirmDialog(`Delete GARAGE-${garageLetter}?`, {
          title: "Delete Garage",
          confirmLabel: "Delete",
          cancelLabel: "Cancel",
          danger: true,
        });
        if (ok) {
          try {
            await Storage.deleteGarage(userId, garageId);

            // Clear UI
            const startIndex = uiPosition * GARAGE.STROKES_PER_GARAGE;
            for (let i = startIndex; i < startIndex + GARAGE.STROKES_PER_GARAGE; i++) {
              textareas[i].value = "";
            }

            // Clear title
            if (titleInputs[uiPosition]) {
              titleInputs[uiPosition].value = "";
            }

            showAutoSaveMessage();
          } catch (error) {
            console.error('[ERROR] Garage delete failed:', error);
          }
        }
      });
    });
  }

  /**
   * Setup logout/mode switch button listeners
   */
  function setupLogoutButton() {
    const logoutBtn = DOM.logoutBtn;
    const userInfo = DOM.userInfo;

    if (!logoutBtn || !userInfo) {
      console.error('[ERROR] Logout button or user-info not found!');
      return;
    }

    console.log('[INFO] Setting up logout button, current mode:', getStorageMode());

    // Mobile: Toggle expanded state on first click
    let isExpanded = false;
    let expandTimeout = null;

    const isMobile = () => window.innerWidth <= BREAKPOINTS.MOBILE;

    userInfo.addEventListener('click', (e) => {
      if (!isMobile()) return;

      if (!isExpanded) {
        e.stopPropagation();
        userInfo.classList.add('expanded');
        isExpanded = true;

        // Auto-collapse after timeout
        expandTimeout = setTimeout(() => {
          userInfo.classList.remove('expanded');
          isExpanded = false;
        }, TIMINGS.AUTO_COLLAPSE_DELAY);
      }
    });

    // Collapse when clicking outside
    document.addEventListener('click', (e) => {
      if (isMobile() && isExpanded && !userInfo.contains(e.target)) {
        userInfo.classList.remove('expanded');
        isExpanded = false;
        clearTimeout(expandTimeout);
      }
    });

    // Actual logout/mode switch action
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      // On mobile, if not expanded, expand instead of action
      if (isMobile() && !isExpanded) {
        userInfo.classList.add('expanded');
        isExpanded = true;
        return;
      }

      console.log('[INFO] Logout button clicked, mode:', getStorageMode());

      if (isOnlineMode()) {
        // Logout from online mode
        if (confirm('Logout?')) {
          const { logout } = await import('./auth.js');
          try {
            await logout();
            window.location.href = '/login.html';
          } catch (error) {
            console.error('[ERROR] Logout failed:', error);
            alert('Logout failed');
          }
        }
      } else {
        // Switch to online mode
        if (confirm('Switch to online mode? You will need to login.')) {
          window.location.href = '/login.html';
        }
      }
    });
  }

  /**
   * Setup all event listeners - orchestrates all listener setup functions
   */
  function setupEventListeners(userId) {
    setupTextareaListeners(userId);
    setupTitleListeners(userId);
    setupStrokeDeleteListeners(userId);
    setupTitleDeleteListeners(userId);
    setupGarageDeleteListeners(userId);
    setupLogoutButton();
  }

  /**
   * Setup keyboard navigation for garages
   */
  function setupKeyboardNavigation() {
    let currentGarageIndex = 0;
    let isNavigating = false;
    let navigationTimeout = null;

    // Fixed UI positions (DOM order is always the same)
    const uiPositions = ['garageA', 'garageB', 'garageC', 'garageD'];

    // Load navigation shortcuts from settings
    const settings = loadSettings();
    const prevShortcut = settings.navigation.prev;
    const nextShortcut = settings.navigation.next;

    // Get current garage index based on scroll position
    function getCurrentGarageIndex() {
      const garageElements = uiPositions.map(id => document.getElementById(id));
      const scrollContainer = DOM.garagesContainer;

      if (!scrollContainer) return 0;

      // Find which garage is currently visible
      for (let i = 0; i < garageElements.length; i++) {
        const garage = garageElements[i];
        if (garage) {
          const rect = garage.getBoundingClientRect();
          const containerRect = scrollContainer.getBoundingClientRect();

          // Check if garage is in viewport
          if (rect.top >= containerRect.top && rect.top <= containerRect.bottom) {
            return i;
          }
        }
      }
      return currentGarageIndex;
    }

    // Navigate to specific garage
    function navigateToGarage(index) {
      if (index < 0 || index >= uiPositions.length) {
        return;
      }

      const targetGarage = document.getElementById(uiPositions[index]);
      if (targetGarage) {
        // Update current index BEFORE scrolling
        currentGarageIndex = index;

        // Use smooth scrolling but don't block rapid navigation
        targetGarage.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Mark as navigating
        isNavigating = true;

        // Clear previous timeout
        if (navigationTimeout) {
          clearTimeout(navigationTimeout);
        }

        // Reset navigation flag after animation
        navigationTimeout = setTimeout(() => {
          isNavigating = false;
        }, 300); // Short timeout to allow rapid consecutive navigation

        console.log(`[INFO] Navigated to ${uiPositions[index]}`);
      }
    }

    // Check if modifiers match the shortcut
    function modifiersMatch(event, shortcut) {
      const ctrlMatch = shortcut.modifiers.includes('ctrl') ? event.ctrlKey : !event.ctrlKey;
      const altMatch = shortcut.modifiers.includes('alt') ? event.altKey : !event.altKey;
      const shiftMatch = shortcut.modifiers.includes('shift') ? event.shiftKey : !event.shiftKey;
      const metaMatch = shortcut.modifiers.includes('meta') ? event.metaKey : !event.metaKey;

      return ctrlMatch && altMatch && shiftMatch && metaMatch;
    }

    // Keyboard event listener
    document.addEventListener('keydown', (event) => {
      // Check for navigation shortcuts (works even when typing)
      const prevKeyMatch = event.key === prevShortcut.key;
      const nextKeyMatch = event.key === nextShortcut.key;
      const prevModMatch = modifiersMatch(event, prevShortcut);
      const nextModMatch = modifiersMatch(event, nextShortcut);

      if (prevKeyMatch && prevModMatch) {
        event.preventDefault();
        navigateToGarage(currentGarageIndex - 1);
        return;
      }

      if (nextKeyMatch && nextModMatch) {
        event.preventDefault();
        navigateToGarage(currentGarageIndex + 1);
        return;
      }

      // Ignore plain arrow keys if user is typing in an input/textarea
      if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
        return;
      }

      // Get current garage index for plain arrow keys
      currentGarageIndex = getCurrentGarageIndex();

      switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowUp':
          event.preventDefault();
          navigateToGarage(currentGarageIndex - 1);
          break;
        case 'ArrowRight':
        case 'ArrowDown':
          event.preventDefault();
          navigateToGarage(currentGarageIndex + 1);
          break;
      }
    });

    console.log('[INFO] Keyboard navigation initialized');
  }

  /**
   * Update mode display in settings modal
   */
  function updateModeDisplay() {
    const currentModeDisplay = DOM.currentModeDisplay;
    const currentUserDisplay = DOM.currentUserDisplay;
    const modeSwitchText = DOM.modeSwitchText;

    if (isOnlineMode()) {
      if (currentModeDisplay) currentModeDisplay.textContent = 'Online Mode';
      // Will be updated with actual user email when logged in
      if (currentUserDisplay) currentUserDisplay.textContent = 'Logged in';
      if (modeSwitchText) modeSwitchText.textContent = 'Logout';
    } else {
      if (currentModeDisplay) currentModeDisplay.textContent = 'Local Mode';
      if (currentUserDisplay) currentUserDisplay.textContent = 'Not logged in';
      if (modeSwitchText) modeSwitchText.textContent = 'Switch to Online Mode';
    }
  }

  /**
   * Setup settings modal event listeners
   */
  function setupSettingsModal() {
    const settingsBtn = DOM.settingsBtn;
    const modalCloseBtn = DOM.modalCloseBtn;
    const saveSettingsBtn = DOM.saveSettingsBtn;
    const resetSettingsBtn = DOM.resetSettingsBtn;
    const cancelSettingsBtn = DOM.cancelSettingsBtn;
    const modeSwitchBtn = DOM.modeSwitchBtn;
    const modal = DOM.settingsModal;

    // Open modal
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        openSettingsModal();
        updateModeDisplay();
      });
    }

    // Close modal
    if (modalCloseBtn) {
      modalCloseBtn.addEventListener('click', () => {
        closeSettingsModal();
      });
    }

    if (cancelSettingsBtn) {
      cancelSettingsBtn.addEventListener('click', () => {
        closeSettingsModal();
      });
    }

    // Close modal on background click
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          closeSettingsModal();
        }
      });
    }

    // Save settings
    if (saveSettingsBtn) {
      saveSettingsBtn.addEventListener('click', () => {
        saveSettingsFromForm();
      });
    }

    // Reset settings
    if (resetSettingsBtn) {
      resetSettingsBtn.addEventListener('click', () => {
        resetSettingsWithConfirmation();
      });
    }

    // Mode switch
    if (modeSwitchBtn) {
      modeSwitchBtn.addEventListener('click', async () => {
        if (isOnlineMode()) {
          // Logout from online mode
          const confirmed = await showConfirmation(
            'Logout',
            'Are you sure you want to logout?'
          );
          if (confirmed) {
            const { logout } = await import('./auth.js');
            try {
              await logout();
              window.location.href = '/login.html';
            } catch (error) {
              console.error('[ERROR] Logout failed:', error);
              const { showToast } = await import('./settings.js');
              showToast('Logout failed');
            }
          }
        } else {
          // Switch to online mode
          const confirmed = await showConfirmation(
            'Switch to Online Mode',
            'You will need to login. Continue?'
          );
          if (confirmed) {
            window.location.href = '/login.html';
          }
        }
      });
    }

    console.log('[INFO] Settings modal initialized');
  }

  if (isOnlineMode()) {
    // Online mode - require authentication
    const { onAuthChange, getCurrentUser, logout } = await import('./auth.js');
    const { migrateFromLocalStorage } = await import('./firestore-crud.js');

    // 初回のauth状態チェックかどうかを追跡
    // Firebase Auth がセッションを復元する前に null が来る場合があるため、
    // 初回は少し待ってから再確認する（特にiOS PWAスタンドアロンモード）
    let isFirstCheck = true;

    onAuthChange(async (user) => {
      if (!user) {
        if (isFirstCheck) {
          isFirstCheck = false;
          // Firebase Authがセッション復元中の可能性があるため、少し待って再確認
          console.log('[AUTH] No user on first check, waiting for session restore...');
          await new Promise(resolve => setTimeout(resolve, 1500));
          const { getCurrentUser } = await import('./auth.js');
          const restoredUser = getCurrentUser();
          if (restoredUser) {
            console.log('[AUTH] Session restored after wait:', restoredUser.email);
            // onAuthChangeが再度fireされるので、ここではreturn
            return;
          }
          console.log('[AUTH] No session found after wait, redirecting to login');
        }
        window.location.href = '/login.html';
        return;
      }
      isFirstCheck = false;

      console.log('[SUCCESS] Logged in:', user.email);

      // Update user info display in settings modal
      const currentUserDisplay = DOM.currentUserDisplay;
      if (currentUserDisplay) {
        currentUserDisplay.textContent = user.email || 'Logged in';
      }

      // Update logout button text with user email
      const logoutBtn = DOM.logoutBtn;
      if (logoutBtn) {
        const logoutText = DOM.logoutText;
        if (logoutText) {
          logoutText.textContent = 'LOGOUT';
        }
        logoutBtn.title = `Logout (${user.email})`;
      }

      // Set user ID for minimap
      setMinimapUserId(user.uid);

      // Migrate from localStorage (first time only)
      await migrateFromLocalStorage(user.uid);

      // Load data
      await loadData(user.uid);

      // Setup event listeners
      setupEventListeners(user.uid);
    });
  } else {
    // Local mode - no authentication required
    console.log('[INFO] Running in local storage mode');

    // Update logout button for local mode
    const logoutBtn = DOM.logoutBtn;
    if (logoutBtn) {
      const logoutText = DOM.logoutText;
      if (logoutText) {
        logoutText.textContent = 'LOGIN';
      }
      logoutBtn.title = 'Switch to Online Mode';
    }

    // Load data from localStorage
    await loadData(null);

    // Setup event listeners
    setupEventListeners(null);
  }

  // CSS Scroll Snap Polyfill (only if available)
  const init = function () {
    if (typeof cssScrollSnapPolyfill !== 'undefined') {
      cssScrollSnapPolyfill();
    }
  };
  init();

  // Initialize settings (garage order and shortcuts)
  initializeSettings();

  // Keyboard navigation for garages
  setupKeyboardNavigation();

  // Setup settings modal
  setupSettingsModal();

  // Initialize minimap
  const currentMode = getStorageMode();
  const userId = isOnlineMode() ? null : null; // Will be set properly in auth callback
  initializeMinimap(userId);

  // Initialize markdown renderer
  initMarkdownRenderer();
});
