// Native text entry only. This window never asks for microphone permission.
const id = location.hash.slice(1);
const editor = window.opener as Window | null;
const draft = document.querySelector<HTMLTextAreaElement>("#draft")!;
const use = document.querySelector<HTMLButtonElement>("#use")!;
const cancel = document.querySelector<HTMLButtonElement>("#cancel")!;
cancel.onclick = () => window.close();
if (editor && /^[0-9a-f-]{36}$/.test(id)) {
  const send = (action: string, text?: string) => editor.postMessage({ id, action, text }, location.origin);
  function receive(e: MessageEvent) {
    if (
      e.origin !== location.origin ||
      e.source !== editor ||
      e.data?.id !== id ||
      e.data.action !== "edit" ||
      typeof e.data.text !== "string" ||
      e.data.text.length > 500
    )
      return;
    window.removeEventListener("message", receive);
    draft.disabled = false;
    draft.value = e.data.text;
    draft.focus();
    draft.setSelectionRange(draft.value.length, draft.value.length);
    const update = () => {
      use.disabled = !draft.value.trim();
    };
    draft.oninput = update;
    update();
    use.onclick = () => send("use", draft.value);
    cancel.onclick = () => send("cancel");
  }
  window.addEventListener("message", receive);
  send("ready");
} else document.querySelector("#hint")!.textContent = "Open this panel from a Forge comment.";
export {};
