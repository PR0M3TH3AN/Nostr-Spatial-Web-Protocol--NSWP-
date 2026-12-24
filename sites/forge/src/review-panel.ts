import { worldSigner } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import { account } from "./cloud.js";
import { catalog } from "./doors.js";
import { localPrefix } from "./library.js";
import { RunnerPermission } from "./review-runner.js";
import { ReviewSync, type ReviewEntry } from "./review-sync.js";
import { reviewer, clearProposal, chooseReviewer, restoreReviewer, sendReview } from "./review-send.js";
import type { Notebook } from "./comment-book.js";
import type { Comment } from "./comments.js";

type Scope = { book: Notebook; selected?: Comment; prefix: string };
const shortKey = (key: string) => key.slice(0, 8) + "…" + key.slice(-8);
const worldName = (e: ReviewEntry) =>
  catalog.find((d) => d.world === e.world)?.name ?? (e.world?.slice(0, 10) || "Local world");

// Only the destination is restored at sign-in. The notebook is never sent automatically.
export class ReviewPanel {
  private scope?: Scope;
  private owner?: string;
  private entries: ReviewEntry[] = [];
  private index = 0;
  private status = "";
  private inbox: ReturnType<typeof reviewer> = null;
  private confirmation = 0;
  private busy = false;
  private restoring?: { owner: string; read: Promise<void>; allowed: boolean };
  private needsMessages?: string;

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

  restore(signer: ReturnType<typeof worldSigner>) {
    const owner = account(signer);
    if (!owner) {
      this.needsMessages = undefined;
      this.restoring = undefined;
      return;
    }
    const allowed = signer.more.includes("messages");
    if (this.restoring?.owner === owner) return;
    const task = (this.restoring = { owner, read: restoreReviewer(signer), allowed });
    void task.read
      .then(() => {
        if (this.restoring !== task || account(signer) !== owner) return;
        this.needsMessages = undefined;
        if (!this.same() || (this.busy && this.inbox)) return;
        const next = reviewer(signer);
        if (this.inbox?.pubkey !== next?.pubkey || this.inbox?.paired !== next?.paired) {
          this.confirmation = 0;
          this.inbox = next;
          this.refresh();
        }
      })
      .catch((error) => {
        if (this.restoring !== task || account(signer) !== owner) return;
        this.needsMessages = error instanceof RunnerPermission ? owner : undefined;
        if (!this.same() || this.busy) return;
        this.status = this.needsMessages ? "" : "Could not check account inbox. Reopen to retry.";
        this.refresh();
      })
      .finally(() => {
        if (this.restoring !== task) return;
        this.restoring = undefined;
        if (!task.allowed && account(signer) === owner && signer.more.includes("messages")) this.restore(signer);
        else if (this.same()) this.refresh();
      });
  }

  actions(
    add: (row: UiAction) => void,
    login: () => void,
    requestMessages: () => boolean,
    setup: () => UiAction["label"] | undefined,
    publish: () => boolean,
  ) {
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
    // The world counts, whatever version of it is open.
    const matches = (e: ReviewEntry) => !!this.scope?.book.takes(e);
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
      "Sign in first · Comments stay with the account you make them in",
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
          this.restore(signer);
        } catch {
          this.status = "Cannot verify this inbox. Reopen the agent’s invitation.";
        }
        this.refresh();
      },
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
      () => "Open " + worldName(entry()) + " to see this one",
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

    const missing = () => browse() && !this.inbox;
    const permission = () => missing() && this.needsMessages === this.owner && !signer.more.includes("messages");
    row("runner-access", "Allow Messages to connect desktop inbox", permission, () => {
      if (!requestMessages()) this.status = "Open the Arch and allow Messages.";
      this.refresh();
    }, "primary");
    row("runner-notice", "Forge can read and send DMs. No feedback is sent on sign-in.", permission);
    row("checking", "Checking account inbox…", () => missing() && !!this.restoring && !permission());
    row("invite", "To pair an agent, open their inbox link while signed in.", () => missing() && !permission() && !this.restoring);
    const addressed = () => ready() && !!this.inbox;
    row(
      "recipient",
      () => (this.inbox!.paired ? "Private agent inbox" : "Check this key with your agent before pairing"),
      addressed,
    );
    for (const offset of [0, 32]) row("key-" + offset, () => this.inbox!.pubkey.slice(offset, offset + 32), addressed);
    row(
      "pair",
      () => "Trust inbox on my account · " + shortKey(this.inbox!.pubkey),
      () => browse() && this.inbox?.paired === false,
      () =>
        operation("Saving private inbox…", async (scope) => {
          await chooseReviewer(signer, this.inbox!.pubkey, false);
          if (!this.same(scope)) return;
          this.inbox = reviewer(signer);
          this.status = "Paired with BitLogin. No comment sent.";
        }),
    );
    row(
      "dismiss",
      "Dismiss invitation",
      () => browse() && !this.inbox?.paired && new URLSearchParams(location.hash.slice(1)).has("forge-inbox"),
      () => {
        clearProposal();
        this.inbox = reviewer(signer);
        this.status = "";
        this.refresh();
      },
    );
    row(
      "forget",
      "Forget agent inbox",
      () => browse() && !!this.inbox?.paired,
      () =>
        operation("Removing inbox…", async (scope) => {
          await chooseReviewer(signer, this.inbox!.pubkey, true);
          if (!this.same(scope)) return;
          this.inbox = reviewer(signer);
          this.status = "Inbox forgotten.";
        }),
    );
    let offer: UiAction["label"] | undefined;
    const canSend = () => ready() && !!this.inbox?.paired && !!this.scope?.selected;
    row(
      "send",
      "Send selected to agent…",
      () => canSend() && !this.confirmation,
      () => {
        offer = signer.more.includes("messages") ? setup() : undefined;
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
    row(
      "setup-public",
      "Your inbox relay list will be public. Your comment stays private.",
      () => confirm() && !!offer,
    );
    row(
      "setup",
      () => (typeof offer === "string" ? offer : "Set up my inbox"),
      () => confirm() && !!offer,
      () => {
        const current = setup();
        const matches = current && current === offer && !document.hidden && performance.now() <= this.confirmation;
        this.cancelSend();
        this.status =
          matches && publish()
            ? "Check the inbox setup result, then select Send again."
            : "Inbox settings changed. Check again.";
        this.refresh();
      },
    );
    row("cancel", "Cancel", confirm, () => this.cancelSend());
    row(
      "confirm",
      () =>
        signer.more.includes("messages")
          ? "Send privately to " + shortKey(this.inbox!.pubkey)
          : "Ask BitLogin to allow Messages",
      () => confirm() && !offer,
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
          const to = this.inbox!.pubkey;
          await restoreReviewer(signer);
          if (!this.same(scope)) return;
          this.inbox = reviewer(signer);
          if (!this.inbox?.paired || this.inbox.pubkey !== to) throw Error("Inbox changed. Check the destination.");
          await sendReview(signer, scope.selected!, to);
          if (this.same(scope)) this.status = "Inbox relay accepted the encrypted review. No read receipt.";
        });
      },
      "primary",
    );
  }
}
