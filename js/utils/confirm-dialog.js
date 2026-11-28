/**
 * In-app confirmation dialog helper.
 * Embedded WebViews / sandboxed iframes block window.confirm(), causing it to
 * silently return false. Using an in-DOM modal ensures delete/destructive
 * confirmations work reliably everywhere.
 */
export function confirmDialog(
  message,
  { title = "確認", confirmLabel = "OK", cancelLabel = "キャンセル", danger = false } = {}
) {
  return new Promise((resolve) => {
    let modal = document.getElementById("app-confirm-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "app-confirm-modal";
      modal.className = "modal confirm-modal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.innerHTML = `
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="confirm-modal-title"></h2>
            <button type="button" class="modal-close" aria-label="閉じる">&times;</button>
          </div>
          <div class="modal-body">
            <p class="confirm-modal-message"></p>
            <div class="modal-actions">
              <button type="button" class="btn btn-primary confirm-modal-ok">OK</button>
              <button type="button" class="btn btn-tertiary confirm-modal-cancel">キャンセル</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const titleEl = modal.querySelector(".confirm-modal-title");
    const msgEl = modal.querySelector(".confirm-modal-message");
    const okBtn = modal.querySelector(".confirm-modal-ok");
    const cancelBtn = modal.querySelector(".confirm-modal-cancel");
    const closeBtn = modal.querySelector(".modal-close");

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmLabel;
    cancelBtn.textContent = cancelLabel;
    okBtn.className = `btn ${danger ? "btn-danger" : "btn-primary"} confirm-modal-ok`;

    const cleanup = (result) => {
      modal.classList.remove("active");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      closeBtn.removeEventListener("click", onCancel);
      modal.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onKeydown);
      resolve(result);
    };

    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = (e) => {
      if (e.target === modal) cleanup(false);
    };
    const onKeydown = (e) => {
      if (e.key === "Escape") cleanup(false);
    };

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    closeBtn.addEventListener("click", onCancel);
    modal.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onKeydown);

    modal.classList.add("active");
    okBtn.focus();
  });
}
