/**
 * `nswp-sdk/comments`: the parts of "Comment to an agent" for a page with a card of its own. In a world of the kit the
 * rows and the card are there without it (`addViewControls`), and come after the first picture: what is imported from
 * here is in the page's first files instead.
 */
export { addCommentTool, type CommentTool, type CommentToolOptions, type CommentToolWorld } from "./comment-tool.js";
export { COMMENT_CHOICE_SAYS, commentNotYes, commentSpent, commentStandingSaid, commentWent, createCommentChoice, type CommentBuilders, type CommentChoice, type CommentNoStart, type CommentResult, type CommentTarget, type CommentWent } from "./comment-choice.js";
// A comment made in this world, laid ready in the visitor's BitAgents at their press (protocol/19-spatial-comments.md).
export { COMMENT_SAID, sendCommentToAgents, type CommentSent, type CommentToSend } from "./spatial-comment.js";
