import { worldSigner } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import { account } from "./cloud.js";
import { catalog } from "./doors.js";
import { localPrefix } from "./library.js";
import { ReviewSync, type ReviewEntry } from "./review-sync.js";
import { reviewer, pairReviewer, forgetReviewer, sendReview } from "./review-send.js";
import type { Comment, Notebook } from "./comments.js";

type Scope = { book: Notebook; selected?: Comment; prefix: string };
const shortKey = (key: string) => key.slice(0, 8) + "…" + key.slice(-8);
const worldName = (e: ReviewEntry) =>
  catalog.find((d) => d.world === e.world)?.name ?? (e.world?.slice(0, 10) || "Local world");

// The inspector and the wrist share these actions. No reads, writes, signing or
// per-frame work until someone explicitly opens Private reviews.
export class ReviewPanel {
  private scope?: Scope;
  private owner?: string;
  private entries: ReviewEntry[] = [];
  private index = 0;
  private status = "";
  private inbox: ReturnType<typeof reviewer> = null;
  private confirmation = 0;
  private busy = false;

  constructor(
    private current: () => Scope | undefined,
    private select: (comment: Comment) => void,
    private refresh: () => void,
  ) {}

  get open() {
    return !!this.scope;
  }
  get page() {
    return this.confirmation ? "send" : this.open ? "reviews" : "pen";
  }

  cancelSend() {
    if (!this.confirmation) return;
    this.confirmation = 0;
    this.refresh();
  }

  close() {
    this.scope = undefined;
    this.entries = [];
    this.index = 0;
    this.inbox = null;
    this.owner = undefined;
    this.confirmation = 0;
    this.status = "";
  }

  private same(scope = this.scope) {
    if (!scope || scope !== this.scope) return false;
    const now = this.current();
    return (
      scope.book === now?.book &&
      scope.selected === now.selected &&
      this.owner === account(worldSigner()) &&
      scope.prefix === localPrefix(this.owner ?? null)
    );
  }

  actions(add: (row: UiAction) => void, login: () => void, requestMessages: () => boolean) {
    const signer = worldSigner();
    const signed = () => !!account(signer);
    const open = () => this.open && !!this.current();
    const row = (
      id: string,
      label: UiAction["label"],
      show: () => boolean,
      act?: () => void,
      tone?: UiAction["tone"],
    ) =>
      add({
        id: "fg-comment-" + id,
        label,
        tone,
        kind: act ? "button" : "line",
        hidden: () => !show(),
        act: () => {
          if (show()) act?.();
        },
      });
    const ready = () => open() && !this.busy && this.same();
    const browse = () => ready() && !this.confirmation;
    const entry = () => this.entries[this.index];
    const matches = (e: ReviewEntry) => e.world === this.scope?.book.world && e.root === this.scope.book.root;
    const operation = async (message: string, task: (scope: Scope) => Promise<void> | void) => {
      if (!ready()) return;
      const scope = this.scope!;
      this.confirmation = 0;
      this.busy = true;
      this.status = message;
      this.refresh();
      try {
        await task(scope);
      } catch (error) {
        if (this.same(scope)) this.status = error instanceof Error ? error.message : "Try again.";
      } finally {
        this.busy = false;
        this.refresh();
      }
    };

    row(
      "login",
      "Sign in with BitLogin before drawing to sync",
      () => !!this.current() && !this.open && !this.current()?.book.draft && !signed() && !signer.device,
      login,
    );
    row(
      "reviews",
      "Private reviews",
      () => {
        const now = this.current();
        return (
          !!now &&
          (!now.book.draft || !!now.selected) &&
          !this.open &&
          signed() &&
          now.prefix === localPrefix(account(signer))
        );
      },
      () => {
        this.scope = this.current();
        this.owner = account(signer)!;
        this.index = 0;
        try {
          this.inbox = reviewer(signer);
        } catch {
          this.status = "Cannot verify this inbox. Reopen the agent’s invitation.";
        }
        this.refresh();
      },
      "primary",
    );

    row(
      "back",
      "Back to Comments",
      () => open() && !this.confirmation,
      () => {
        this.close();
        this.refresh();
      },
    );
    row(
      "progress",
      () => this.status,
      () => open() && !!this.status,
    );
    row(
      "selection",
      () => (this.scope?.selected ? "Selected · " + this.scope.selected.text : "No saved comment selected"),
      open,
    );
    row(
      "sync",
      "Sync selected to BitLogin",
      () => browse() && !!this.scope?.selected,
      () =>
        operation("Syncing privately…", async (scope) => {
          await new ReviewSync(signer).put(scope.selected!);
          if (!this.same(scope)) return;
          this.entries = [];
          this.status = "Synced privately. Refresh to see all reviews.";
        }),
    );

    row("refresh", "Refresh my reviews", browse, () =>
      operation("Reading encrypted reviews…", async (scope) => {
        const entries = await new ReviewSync(signer).list();
        if (!this.same(scope)) return;
        this.entries = [...entries].sort(
          (a, b) =>
            Number(matches(b)) - Number(matches(a)) || Number(a.resolved) - Number(b.resolved) || b.created - a.created,
        );
        this.index = Math.max(
          0,
          this.entries.findIndex((e) => e.id === scope.selected?.id),
        );
        this.status = this.entries.length ? "" : "No synced reviews yet.";
      }),
    );
    const listed = () => browse() && !!entry();
    row(
      "entry",
      () => {
        const e = entry();
        return (
          this.index +
          1 +
          "/" +
          this.entries.length +
          " · " +
          (e.resolved ? "Resolved" : "Open") +
          " · " +
          worldName(e) +
          " · " +
          new Date(e.created).toLocaleString() +
          " · " +
          e.id.slice(0, 8)
        );
      },
      listed,
    );
    row(
      "mismatch",
      () => "Open the matching world revision · " + entry().root.slice(0, 12),
      () => listed() && !matches(entry()),
    );
    row(
      "cycle",
      "Next synced review",
      () => listed() && this.entries.length > 1,
      () => {
        this.index = (this.index + 1) % this.entries.length;
        this.status = "";
        this.refresh();
      },
    );
    row(
      "load",
      "Load a local copy and show marks",
      () => listed() && matches(entry()),
      () =>
        operation("Checking review…", async (scope) => {
          const comment = await new ReviewSync(signer).get(entry());
          if (!this.same(scope)) return;
          scope.book.import(comment);
          this.close();
          this.select(comment);
        }),
    );
    row(
      "resolve",
      () => (entry().resolved ? "Reopen review" : "Mark review resolved"),
      () => listed() && matches(entry()) && entry().id === this.scope?.selected?.id,
      () =>
        operation("Updating review…", async (scope) => {
          const e = entry();
          await new ReviewSync(signer).resolve(e, !e.resolved);
          if (!this.same(scope)) return;
          this.entries[this.index] = { ...e, resolved: !e.resolved };
          this.status = e.resolved ? "Review reopened." : "Review resolved.";
        }),
    );

    row("invite", "To pair an agent, open their inbox link while signed in.", () => browse() && !this.inbox);
    const addressed = () => ready() && !!this.inbox;
    row(
      "recipient",
      () => (this.inbox!.paired ? "Private agent inbox" : "Check this key with your agent before pairing"),
      addressed,
    );
    for (const offset of [0, 32]) row("key-" + offset, () => this.inbox!.pubkey.slice(offset, offset + 32), addressed);
    row(
      "pair",
      () => "Trust inbox " + shortKey(this.inbox!.pubkey),
      () => browse() && this.inbox?.paired === false,
      () =>
        operation("", () => {
          pairReviewer(signer, this.inbox!.pubkey);
          this.inbox = reviewer(signer);
          this.status = "Paired on this device. Nothing sent.";
        }),
    );
    row(
      "forget",
      "Forget agent inbox",
      () => browse() && !!this.inbox?.paired,
      () =>
        operation("", () => {
          forgetReviewer(signer, this.inbox!.pubkey);
          this.inbox = reviewer(signer);
          this.status = "Inbox forgotten.";
        }),
    );
    const canSend = () => ready() && !!this.inbox?.paired && !!this.scope?.selected;
    row(
      "send",
      "Send selected to agent…",
      () => canSend() && !this.confirmation,
      () => {
        this.confirmation = performance.now() + 90_000;
        this.status = "";
        this.refresh();
      },
    );
    const confirm = () => canSend() && !!this.confirmation;
    row(
      "scope",
      "The agent gets this comment, marks, camera pose, world ID and revision, and your public key.",
      confirm,
    );
    row("permission", "Messages lets Forge read and send DMs. A copy goes to your own inbox.", confirm);
    row("cancel", "Cancel", confirm, () => this.cancelSend());
    row(
      "confirm",
      () =>
        signer.more.includes("messages")
          ? "Send privately to " + shortKey(this.inbox!.pubkey)
          : "Ask BitLogin to allow Messages",
      confirm,
      () => {
        if (document.hidden || performance.now() > this.confirmation) {
          this.status = "Confirmation expired. Review before sending again.";
          return this.cancelSend();
        }
        if (!signer.more.includes("messages")) {
          // Let the kit handle the BitLogin prompt, including its in-headset Allow flow.
          // A permission grant alone must never dispatch a pending comment.
          this.cancelSend();
          this.status = requestMessages()
            ? "After allowing Messages, select Send again."
            : "Open the Arch and enable Messages, then retry.";
          this.refresh();
          return;
        }
        return operation("Sending privately…", async (scope) => {
          await sendReview(signer, scope.selected!, this.inbox!.pubkey);
          if (this.same(scope)) this.status = "Inbox relay accepted the encrypted review. No read receipt.";
        });
      },
      "primary",
    );
  }
}
