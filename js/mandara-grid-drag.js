/**
 * Mandara 9-Grid Cell Drag & Drop Module
 * マスのドラッグハンドル(.cell-drag-handle)を使って、同一Grid内の周辺マス同士を
 * マウス・タッチ双方で入れ替える。コンテナへのイベント委譲により再描画時も再登録不要。
 */

export function setupMandaraGridDrag(container, { onSwap }) {
  if (!container || typeof onSwap !== "function") return;

  let draggedWrap = null;
  let draggedCellId = null;
  let currentDragOverWrap = null;

  function setDragOver(targetWrap) {
    if (currentDragOverWrap === targetWrap) return;
    if (currentDragOverWrap) {
      currentDragOverWrap.classList.remove("drag-over");
    }
    currentDragOverWrap = targetWrap;
    if (targetWrap) {
      targetWrap.classList.add("drag-over");
    }
  }

  function resetDragState() {
    if (draggedWrap) {
      draggedWrap.classList.remove("dragging");
    }
    setDragOver(null);
    draggedWrap = null;
    draggedCellId = null;
  }

  function commitSwap(targetWrap) {
    const fromCellId = draggedCellId;
    const toCellId = targetWrap?.querySelector(".mandara-cell")?.dataset.cellId;
    resetDragState();
    if (fromCellId && toCellId && fromCellId !== toCellId) {
      onSwap(fromCellId, toCellId);
    }
  }

  // Mouse Drag & Drop (delegated)
  container.addEventListener("dragstart", (e) => {
    const handle = e.target.closest(".cell-drag-handle");
    if (!handle) {
      e.preventDefault();
      return;
    }
    const wrap = handle.closest(".mandara-cell-wrap");
    if (!wrap || wrap.classList.contains("is-center")) {
      e.preventDefault();
      return;
    }
    draggedWrap = wrap;
    draggedCellId = handle.dataset.cellId || null;
    wrap.classList.add("dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", draggedCellId || "");
    }
  });

  container.addEventListener("dragend", resetDragState);

  container.addEventListener("dragover", (e) => {
    if (!draggedCellId) return;
    const targetWrap = e.target.closest(".mandara-cell-wrap");
    if (!targetWrap || targetWrap.classList.contains("is-center")) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setDragOver(targetWrap !== draggedWrap ? targetWrap : null);
  });

  container.addEventListener("dragleave", (e) => {
    if (!currentDragOverWrap) return;
    if (!currentDragOverWrap.contains(e.relatedTarget)) {
      setDragOver(null);
    }
  });

  container.addEventListener("drop", (e) => {
    if (!draggedCellId) return;
    const targetWrap = e.target.closest(".mandara-cell-wrap");
    if (!targetWrap || targetWrap.classList.contains("is-center")) {
      resetDragState();
      return;
    }
    e.preventDefault();
    commitSwap(targetWrap);
  });

  // Touch Drag & Drop (mobile)
  container.addEventListener(
    "touchstart",
    (e) => {
      const handle = e.target.closest(".cell-drag-handle");
      if (!handle) return;
      const wrap = handle.closest(".mandara-cell-wrap");
      if (!wrap || wrap.classList.contains("is-center")) return;
      draggedWrap = wrap;
      draggedCellId = handle.dataset.cellId || null;
      wrap.classList.add("dragging");
    },
    { passive: true }
  );

  container.addEventListener(
    "touchmove",
    (e) => {
      if (!draggedCellId) return;
      const touch = e.touches[0];
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      const targetWrap = el?.closest(".mandara-cell-wrap");
      if (
        targetWrap &&
        targetWrap !== draggedWrap &&
        !targetWrap.classList.contains("is-center")
      ) {
        setDragOver(targetWrap);
      } else {
        setDragOver(null);
      }
      e.preventDefault();
    },
    { passive: false }
  );

  container.addEventListener("touchend", (e) => {
    if (!draggedCellId) return;
    const touch = e.changedTouches[0];
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    const targetWrap = el?.closest(".mandara-cell-wrap");
    if (
      targetWrap &&
      targetWrap !== draggedWrap &&
      !targetWrap.classList.contains("is-center")
    ) {
      commitSwap(targetWrap);
    } else {
      resetDragState();
    }
  });
}
