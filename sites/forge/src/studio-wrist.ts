import type { UiAction } from "nswp-sdk/ui";
import { sliderText } from "./slider-steps.js";
import type { Draft } from "./studio-model.js";

// The shared wrist sends a zero-based track position every 60 ms, with
// a final sample on selectend. Stage only model edits until that frame's
// actions have run. Step buttons still work without a captured slider.
export class StudioWrist {
  private session?: XRSession;
  private source?: XRInputSource;
  private released = false;
  private pending?: { row: UiAction; value: number; apply(): void };

  constructor(private draft: Draft, private refresh: () => void) {}

  private start = (event: XRInputSourceEvent) => {
    if (this.released) this.finish();
    this.source ??= event.inputSource;
  };
  private end = (event: XRInputSourceEvent) => {
    if (this.source === event.inputSource) this.released = true;
  };
  private finish() {
    const edit = this.pending;
    this.source = this.pending = undefined;
    this.released = false;
    if (edit) {
      edit.apply();
      this.refresh();
    }
  }
  frame(session?: XRSession | null) {
    if (this.session !== (session ?? undefined)) {
      this.session?.removeEventListener("selectstart", this.start, true);
      this.session?.removeEventListener("selectend", this.end);
      this.session = session ?? undefined;
      this.source = this.pending = undefined;
      this.released = false;
      session?.addEventListener("selectstart", this.start, true);
      session?.addEventListener("selectend", this.end);
    }
    if (this.released) this.finish();
  }
  wrap(row: UiAction): UiAction {
    const slider = row.slider;
    if (!slider || !/^fg-studio-(adjust-|surface-)/.test(row.id)) return row;
    const value = () => this.pending?.row === row ? this.pending.value : slider.value();
    return {
      ...row,
      slider: {
        ...slider, value,
        text: () => {
          const format = sliderText.get(row.id);
          if (format && this.pending?.row === row) return format(value());
          const text = slider.text?.() ?? "";
          return this.pending?.row === row
            ? text.replace(/^-?\d+/, n => String(Number(n) + value() - slider.value()))
            : text;
        },
      },
      act: raw => {
        if (!this.source) return row.act(raw);
        const next = Number(raw);
        if (!raw?.trim() || !Number.isSafeInteger(next) || next < 0 || next > slider.max()) return;
        if (!this.pending) {
          const part = this.draft.part, depth = this.draft.selection.depth;
          const edit = {
            row, value: next,
            apply: () => {
              if (part === this.draft.part && depth === this.draft.selection.depth && !row.hidden?.() &&
                  edit.value !== slider.value()) void row.act(String(edit.value));
            },
          };
          this.pending = edit;
        } else if (this.pending.row === row) this.pending.value = next;
      },
    };
  }
}
