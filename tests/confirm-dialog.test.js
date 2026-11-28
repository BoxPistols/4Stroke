import { describe, it, expect, beforeEach, vi } from "vitest";
import { confirmDialog } from "../js/utils/confirm-dialog.js";
import {
  createDataActions,
  wireDataActionButtons,
} from "../js/mandara-data-actions.js";
import { Storage, LocalStorage, setStorageMode } from "../js/storage-service.js";

describe("confirmDialog DOM events", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("resolves true when clicking OK button", async () => {
    const promise = confirmDialog("削除しますか？", {
      title: "削除の確認",
      confirmLabel: "削除",
      danger: true,
    });

    const modal = document.getElementById("app-confirm-modal");
    expect(modal.classList.contains("active")).toBe(true);
    expect(modal.querySelector(".confirm-modal-title").textContent).toBe(
      "削除の確認"
    );
    expect(modal.querySelector(".confirm-modal-message").textContent).toBe(
      "削除しますか？"
    );

    const okBtn = modal.querySelector(".confirm-modal-ok");
    expect(okBtn.classList.contains("btn-danger")).toBe(true);
    okBtn.click();

    await expect(promise).resolves.toBe(true);
    expect(modal.classList.contains("active")).toBe(false);
  });

  it("resolves false when clicking Cancel, backdrop, or pressing Escape", async () => {
    const p1 = confirmDialog("Cancel test");
    document.querySelector(".confirm-modal-cancel").click();
    await expect(p1).resolves.toBe(false);

    const p2 = confirmDialog("Backdrop test");
    const modal = document.getElementById("app-confirm-modal");
    modal.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await expect(p2).resolves.toBe(false);

    const p3 = confirmDialog("Escape test");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await expect(p3).resolves.toBe(false);
  });
});

describe("mandara-data-actions delete DOM events", () => {
  let mandaras;
  let clearPendingSave;
  let showToast;
  let loadAllMandaras;
  let loadMandaraOrder;
  let loadFirstOrCreateNew;
  let rerenderList;

  beforeEach(() => {
    localStorage.clear();
    setStorageMode("local");
    document.body.innerHTML = `
      <button id="delete-mandara-btn" type="button">削除</button>
      <button id="delete-selected-btn" type="button">選択を削除</button>
      <button id="delete-all-btn" type="button">全件削除</button>
      <input type="checkbox" class="card-checkbox" data-id="m1" checked />
      <input type="checkbox" class="card-checkbox" data-id="m2" />
    `;

    mandaras = [
      { id: "m1", title: "Mandara 1" },
      { id: "m2", title: "Mandara 2" },
    ];
    localStorage.setItem("mandaras", JSON.stringify(mandaras));
    localStorage.setItem("mandaraOrder", JSON.stringify(["m1", "m2"]));

    clearPendingSave = vi.fn();
    showToast = vi.fn();
    loadAllMandaras = vi.fn(async () => {
      mandaras = await LocalStorage.loadAllMandaras();
    });
    loadMandaraOrder = vi.fn(async () => {});
    loadFirstOrCreateNew = vi.fn(async () => {});
    rerenderList = vi.fn();
  });

  function setupActions(currentMandara = mandaras[0]) {
    const actions = createDataActions({
      getCurrentMandara: () => currentMandara,
      getCurrentUserId: () => null,
      getAllMandaras: () => mandaras,
      getMandaraOrder: () => mandaras.map((m) => m.id),
      clearPendingSave,
      captureUiIntoBoard: vi.fn(),
      persistBoard: vi.fn(async () => {}),
      loadAllMandaras,
      loadMandaraOrder,
      loadFirstOrCreateNew,
      loadMandaraIntoUI: vi.fn(),
      rerenderList,
      showToast,
    });
    wireDataActionButtons(actions);
    return actions;
  }

  it("deletes current mandara when #delete-mandara-btn is clicked and confirmed", async () => {
    const deleteSpy = vi.spyOn(Storage, "deleteMandara");
    setupActions(mandaras[0]);

    document.getElementById("delete-mandara-btn").click();
    const okBtn = document.querySelector("#app-confirm-modal .confirm-modal-ok");
    expect(okBtn).not.toBeNull();
    okBtn.click();

    await vi.waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(null, "m1");
      expect(clearPendingSave).toHaveBeenCalled();
      expect(loadFirstOrCreateNew).toHaveBeenCalled();
    });
    expect(mandaras.map((m) => m.id)).toEqual(["m2"]);
    deleteSpy.mockRestore();
  });

  it("does not delete when confirmation is cancelled", async () => {
    const deleteSpy = vi.spyOn(Storage, "deleteMandara");
    setupActions(mandaras[0]);

    document.getElementById("delete-mandara-btn").click();
    document
      .querySelector("#app-confirm-modal .confirm-modal-cancel")
      .click();

    await new Promise((r) => setTimeout(r, 0));
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(mandaras.map((m) => m.id)).toEqual(["m1", "m2"]);
    deleteSpy.mockRestore();
  });

  it("deletes checked mandaras when #delete-selected-btn is clicked and confirmed", async () => {
    const deleteManySpy = vi.spyOn(Storage, "deleteMandaras");
    setupActions(mandaras[1]);

    document.getElementById("delete-selected-btn").click();
    document.querySelector("#app-confirm-modal .confirm-modal-ok").click();

    await vi.waitFor(() => {
      expect(deleteManySpy).toHaveBeenCalledWith(null, ["m1"]);
      expect(rerenderList).toHaveBeenCalled();
    });
    expect(mandaras.map((m) => m.id)).toEqual(["m2"]);
    deleteManySpy.mockRestore();
  });

  it("deletes all mandaras when #delete-all-btn is clicked and confirmed", async () => {
    const deleteManySpy = vi.spyOn(Storage, "deleteMandaras");
    setupActions(mandaras[0]);

    document.getElementById("delete-all-btn").click();
    document.querySelector("#app-confirm-modal .confirm-modal-ok").click();

    await vi.waitFor(() => {
      expect(deleteManySpy).toHaveBeenCalledWith(null, ["m1", "m2"]);
      expect(loadFirstOrCreateNew).toHaveBeenCalled();
      expect(rerenderList).toHaveBeenCalled();
    });
    expect(mandaras).toEqual([]);
    deleteManySpy.mockRestore();
  });
});
