/**
 * Mandara List View Module
 * Handles list view rendering and interactions
 */

import {
  setupMandaraListDragAndDrop,
  disableMandaraListDragAndDrop,
} from "./mandara-list-drag.js";

/**
 * Render mandara list with filtering and sorting
 * @param {Object} context - Context object with state and callbacks
 * @param {Array} context.allMandaras - All mandara items
 * @param {Array} context.mandaraOrder - Custom order array
 * @param {Function} context.formatDate - Date formatting function
 * @param {Function} context.loadMandaraIntoUI - Load mandara callback
 * @param {Function} context.closeListView - Close list view callback
 * @param {Function} context.deleteMandara - Delete mandara callback
 * @param {Function} context.reorderMandara - Reorder mandara callback
 * @param {Function} context.showToast - Show toast callback
 * @param {string} filter - Filter text
 * @param {string} sortBy - Sort mode
 */
function toTimestamp(value) {
  if (!value) return 0;
  if (typeof value?.toDate === "function") return value.toDate().getTime();
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

function buildMandaraCardElement(mandara, { isDraggable, formatDate }) {
  const card = document.createElement("div");
  card.className = "mandara-card";
  card.dataset.id = mandara.id;

  const titleText = mandara.title || "無題";
  const centerText =
    mandara.cells && mandara.cells[5] ? mandara.cells[5] : "中心未設定";

  const header = document.createElement("div");
  header.className = "card-header";

  if (isDraggable) {
    const dragHandle = document.createElement("span");
    dragHandle.className = "card-drag-handle";
    dragHandle.title = "ドラッグして並び替え";
    dragHandle.textContent = "☰";
    header.appendChild(dragHandle);
  }

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "card-checkbox";
  checkbox.dataset.id = mandara.id;
  checkbox.setAttribute("aria-label", `Select ${titleText}`);

  const titleEl = document.createElement("h3");
  titleEl.className = "card-title";
  titleEl.textContent = titleText;

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "card-delete-btn";
  deleteBtn.dataset.id = mandara.id;
  deleteBtn.setAttribute("aria-label", `Delete ${titleText}`);
  deleteBtn.textContent = "×";

  header.append(checkbox, titleEl, deleteBtn);

  const centerEl = document.createElement("p");
  centerEl.className = "card-center";
  centerEl.textContent = `中心: ${centerText}`;

  const tagsEl = document.createElement("div");
  tagsEl.className = "card-tags";
  for (const tag of mandara.tags || []) {
    const tagSpan = document.createElement("span");
    tagSpan.className = "tag";
    tagSpan.textContent = tag;
    tagsEl.appendChild(tagSpan);
  }

  const metaEl = document.createElement("div");
  metaEl.className = "card-meta";
  const createdSpan = document.createElement("span");
  createdSpan.textContent = `作成: ${formatDate(mandara.createdAt)}`;
  const updatedSpan = document.createElement("span");
  updatedSpan.textContent = `更新: ${formatDate(mandara.updatedAt)}`;
  metaEl.append(createdSpan, updatedSpan);

  card.append(header, centerEl, tagsEl, metaEl);
  return { card, deleteBtn };
}

export function renderMandaraList(context, filter = "", sortBy = "custom") {
  const {
    allMandaras,
    mandaraOrder,
    formatDate,
    loadMandaraIntoUI,
    closeListView,
    deleteMandara,
    reorderMandara,
    showToast,
  } = context;

  const listContainer = document.getElementById("mandara-list");
  if (!listContainer) return;

  const isCustomSort = sortBy === "custom";
  const hasFilter = filter && filter.trim().length > 0;
  const isDraggable = isCustomSort && !hasFilter;

  // Filter
  let filtered = allMandaras;
  if (hasFilter) {
    const lowerFilter = filter.toLowerCase();
    filtered = allMandaras.filter((m) => {
      const title = (m.title || "").toLowerCase();
      const memo = (m.memo || "").toLowerCase();
      const cells = Object.values(m.cells || {})
        .join(" ")
        .toLowerCase();
      const tags = (m.tags || []).join(" ").toLowerCase();
      return (
        title.includes(lowerFilter) ||
        memo.includes(lowerFilter) ||
        cells.includes(lowerFilter) ||
        tags.includes(lowerFilter)
      );
    });
  } else {
    filtered = [...allMandaras];
  }

  // Sort
  if (isDraggable) {
    // Use custom order
    const orderMap = new Map(mandaraOrder.map((id, index) => [id, index]));
    filtered.sort((a, b) => {
      const indexA = orderMap.has(a.id) ? orderMap.get(a.id) : Infinity;
      const indexB = orderMap.has(b.id) ? orderMap.get(b.id) : Infinity;
      return indexA - indexB;
    });
  } else {
    const timeCache = new Map();
    const getTime = (m, field) => {
      const key = `${m.id}:${field}`;
      if (!timeCache.has(key)) {
        timeCache.set(key, toTimestamp(m[field]));
      }
      return timeCache.get(key);
    };

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "updated-desc":
        case "custom":
          return getTime(b, "updatedAt") - getTime(a, "updatedAt");
        case "updated-asc":
          return getTime(a, "updatedAt") - getTime(b, "updatedAt");
        case "created-desc":
          return getTime(b, "createdAt") - getTime(a, "createdAt");
        case "created-asc":
          return getTime(a, "createdAt") - getTime(b, "createdAt");
        case "title-asc":
          return (a.title || "").localeCompare(b.title || "");
        case "title-desc":
          return (b.title || "").localeCompare(a.title || "");
        default:
          return 0;
      }
    });
  }

  // Render
  listContainer.textContent = "";
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    empty.textContent = "マンダラが見つかりません";
    listContainer.appendChild(empty);
    return;
  }

  listContainer.classList.toggle("draggable-list", isDraggable);

  const fragment = document.createDocumentFragment();
  filtered.forEach((mandara) => {
    const { card, deleteBtn } = buildMandaraCardElement(mandara, {
      isDraggable,
      formatDate,
    });

    // Click on card (but not checkbox, delete button, or drag handle) to open
    card.addEventListener("click", (e) => {
      if (
        !e.target.classList.contains("card-checkbox") &&
        !e.target.classList.contains("card-delete-btn") &&
        !e.target.classList.contains("card-drag-handle")
      ) {
        loadMandaraIntoUI(mandara);
        closeListView();
      }
    });

    // Delete button handler
    deleteBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      await deleteMandara(mandara.id);
    });

    fragment.appendChild(card);
  });
  listContainer.appendChild(fragment);

  // Setup or disable drag and drop based on sort mode
  if (isDraggable) {
    setupMandaraListDragAndDrop(listContainer, {
      onReorder: (fromIndex, toIndex) => {
        reorderMandara(fromIndex, toIndex);
        // Re-render to update visual state
        const sortSelect = document.getElementById("sort-select");
        const filterInput = document.getElementById("filter-input");
        renderMandaraList(
          context,
          filterInput ? filterInput.value : "",
          sortSelect ? sortSelect.value : "custom"
        );
        showToast("並び順を保存しました");
      },
    });
  } else {
    disableMandaraListDragAndDrop(listContainer);
  }
}

/**
 * Show list view
 * @param {Function} renderCallback - Callback to render the list
 */
export function showListView(renderCallback) {
  document.getElementById("list-view").classList.remove("is-hidden");
  document.getElementById("mandara-editor").style.display = "none";
  renderCallback();
}

/**
 * Close list view
 */
export function closeListView() {
  document.getElementById("list-view").classList.add("is-hidden");
  document.getElementById("mandara-editor").style.display = "block";
}
