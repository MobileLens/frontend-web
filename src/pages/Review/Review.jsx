import { useEffect, useState } from "react";
import Markdown from "react-markdown";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import {
  addComment,
  deleteComment,
  deleteReview,
  getReviewById,
  getReviewComments,
  likeReview,
  setReviewStatus,
  unlikeReview,
} from "../../api/reviews";
import ContentMenu from "../../components/ContentMenu/ContentMenu";
import Icon from "../../components/Icon/Icon";
import ReasonForm from "../../components/ReasonForm/ReasonForm";
import PhotoViewer from "../../components/PhotoViewer/PhotoViewer";
import { openInViewer } from "../../components/PhotoViewer/openInViewer";
import { PageSkeleton } from "../../components/PhoneCard/PhoneCard";
import { useAuth } from "../../context/useAuth";
import { notFoundMeta, reviewMeta } from "../../seo/meta";
import { useDocumentMeta } from "../../seo/useDocumentMeta";
import { formatDateTime } from "../../utils/format";
import { contentActions, withoutAuthor } from "../../utils/moderation";
import { loadError } from "../../utils/requestErrors";
import { decisionReason, splitCaptions } from "../../utils/reviewCaptions";
import { canPublishReviews } from "../ReviewEditor/reviewDraft";
import { errorText } from "../../api/client";
import "../../styles/reviews.css";

// The badge above the title marks a review that isn't public; a published one needs none.
const STATUS_LABELS = {
  draft: "Draft",
  pending: "Waiting for verification",
  hidden: "Hidden by an administrator",
};

// What the author is told about their review in each status.
const AUTHOR_NOTES = {
  draft: "This draft is only visible to you.",
  pending: "A moderator will check the review before it's published. Until then only you and the moderators can see it.",
  published: "Your review is public.",
  hidden: "An administrator hid this review. Edit it if needed, then ask for it to be published again.",
};

const BLOCKED_NOTICE = "User blocked. You won't see their reviews and comments.";

const COMMENT_MAX = 2000;
const COMMENTS_PER_PAGE = 50; // the same as the first page in getReviewById

function phoneLabel(phone) {
  return [phone.brandName, phone.modelName].filter(Boolean).join(" ");
}

// The file name identifies a media item whichever URL (original or thumbnail) points at it.
function mediaKey(url) {
  return url?.split("/").pop().split(".")[0];
}

function Review() {
  const { reviewId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, signedIn, isStaff, isAdmin } = useAuth();
  // Set by the editor after saving.
  const [notice, setNotice] = useState(location.state?.notice || "");
  // The editor's message is shown once: a reload doesn't bring it back.
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);

  const [review, setReview] = useState(null);
  const [moderating, setModerating] = useState(false);
  const [moderationError, setModerationError] = useState("");
  // The status a moderator is about to set, while they are asked for a reason: "draft" | "hidden".
  const [deciding, setDeciding] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [liking, setLiking] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [posting, setPosting] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [viewerIndex, setViewerIndex] = useState(null);

  useEffect(() => {
    let ignore = false;

    async function loadReview() {
      setLoading(true);
      setError("");

      try {
        const data = await getReviewById(reviewId);
        if (!ignore) setReview(data);
      } catch (reviewError) {
        console.error("Could not load review:", reviewError);
        if (!ignore) setError(reviewError.status === 404 ? "Review not found." : loadError(reviewError, "Could not load review."));
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadReview();
    return () => {
      ignore = true;
    };
  }, [reviewId]);

  async function changeStatus(status, reason) {
    setModerating(true);
    setModerationError("");
    setNotice("");

    try {
      const result = await setReviewStatus(review.id, status, reason);
      setDeciding(null);
      // The response has no comments; keep the ones already shown.
      setReview((prev) => ({ ...result.review, comments: prev.comments }));
    } catch (err) {
      setModerationError(errorText(err, "Could not change the review status."));
    } finally {
      setModerating(false);
    }
  }

  // The backend keeps no reason for an admin's decision about their own review, so none is asked for.
  function decide(status) {
    if (review.authorId === currentUser?.id) changeStatus(status);
    else setDeciding(status);
  }

  async function handleDeleteReview() {
    if (!window.confirm("Delete this review with its comments and media? This cannot be undone.")) return;

    setModerating(true);
    setModerationError("");

    try {
      await deleteReview(review.id);
      if (review.authorId === currentUser?.id) {
        navigate("/reviews/mine", { replace: true, state: { notice: "Review deleted." } });
      } else {
        navigate(`/phone/${review.smartphoneId}/reviews`, { replace: true });
      }
    } catch (err) {
      setModerationError(errorText(err, "Could not delete the review."));
      setModerating(false);
    }
  }

  async function toggleLike() {
    const liked = review.likedByMe;
    setLiking(true);
    setModerationError("");

    try {
      const result = await (liked ? unlikeReview(review.id) : likeReview(review.id));
      setReview((prev) => ({
        ...prev,
        likedByMe: !liked,
        likeCount: result.likeCount ?? prev.likeCount + (liked ? -1 : 1),
      }));
    } catch (err) {
      setModerationError(errorText(err, "Could not update your like."));
    } finally {
      setLiking(false);
    }
  }

  async function handleAddComment(event) {
    event.preventDefault();

    const content = commentText.trim();
    if (!content) return;

    setPosting(true);
    setCommentError("");

    try {
      const comment = await addComment(review.id, content);
      setCommentText("");
      setReview((prev) => ({
        ...prev,
        comments: {
          ...prev.comments,
          // Comments run oldest first, so with more pages to load the new one isn't next in line.
          data: prev.comments.data.length >= prev.comments.total ? [...prev.comments.data, comment] : prev.comments.data,
          total: prev.comments.total + 1,
        },
      }));
    } catch (err) {
      setCommentError(errorText(err, "Could not post the comment."));
    } finally {
      setPosting(false);
    }
  }

  async function loadMoreComments() {
    setLoadingMore(true);
    setMoreError("");

    try {
      const page = Math.floor(review.comments.data.length / COMMENTS_PER_PAGE) + 1;
      const result = await getReviewComments(review.id, page, COMMENTS_PER_PAGE);

      setReview((prev) => {
        const known = new Set(prev.comments.data.map((item) => item.id));
        return {
          ...prev,
          comments: { ...prev.comments, data: [...prev.comments.data, ...result.data.filter((item) => !known.has(item.id))], total: result.total },
        };
      });
    } catch (err) {
      setMoreError(errorText(err, "Could not load more comments."));
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleDeleteComment(comment) {
    if (!window.confirm("Delete this comment?")) return;

    try {
      await deleteComment(comment.id);
      setReview((prev) => ({
        ...prev,
        comments: {
          ...prev.comments,
          data: prev.comments.data.filter((item) => item.id !== comment.id),
          total: prev.comments.total - 1,
        },
      }));
    } catch (err) {
      setModerationError(errorText(err, "Could not delete the comment."));
    }
  }

  // The blocked person's content goes at once: their review closes, their comments leave the list.
  function handleBlocked(authorId) {
    if (authorId === review.authorId) {
      navigate(`/phone/${review.smartphoneId}/reviews`, { replace: true, state: { notice: BLOCKED_NOTICE } });
      return;
    }

    setNotice(BLOCKED_NOTICE);
    setReview((prev) => ({ ...prev, comments: withoutAuthor(prev.comments, authorId) }));
    // From the start again: theirs further on count in the total too, and how many there are isn't known here.
    getReviewComments(review.id, 1, COMMENTS_PER_PAGE).then(
      (comments) => setReview((prev) => ({ ...prev, comments })),
      (err) => console.error("Could not load comments:", err),
    );
  }

  useDocumentMeta(
    error === "Review not found." ? notFoundMeta(`/review/${reviewId}`, "Review not found") : review && reviewMeta(review),
  );

  if (loading) {
    return <PageSkeleton />;
  }

  if (error || !review) {
    return <p className="page-status page-status-error">{error || "Review not found."}</p>;
  }

  const comments = review.comments?.data || [];
  const updatedAt = formatDateTime(review.updatedAt);
  // Logging in comes back to this review.
  const loginState = { from: location.pathname + location.search };
  const viewer = { userId: currentUser?.id, signedIn };
  const isAuthor = Boolean(currentUser) && review.authorId === currentUser.id;
  const canPublish = canPublishReviews(currentUser?.role);
  // The automatic captions at the end of the text ("*Photo 1: Shot on …*") go under the photos.
  const { body, captions } = splitCaptions(review.contentMarkdown);
  const media = (review.media || []).map((item, index) => ({ ...item, caption: captions.get(index + 1) || null }));
  const mediumByKey = new Map(media.map((item) => [mediaKey(item.url), item.mediumUrl || item.url]));
  // Photos already placed in the text are not repeated below it.
  const inline = new Set(
    [...body.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map((match) => mediaKey(match[1]))
  );
  const gallery = media.filter((item) => !inline.has(mediaKey(item.url)));
  // The viewer goes through all the photos, in the review's order.
  const photoIndexByKey = new Map(media.map((item, index) => [mediaKey(item.url), index]));

  function viewerLink(url, image) {
    const index = photoIndexByKey.get(mediaKey(url));
    if (index === undefined) return image;

    return (
      <a href={media[index].url} target="_blank" rel="noreferrer" onClick={(event) => openInViewer(event, () => setViewerIndex(index))}>
        {image}
      </a>
    );
  }

  const markdownComponents = {
    img: ({ src, alt }) => viewerLink(src, <img src={mediumByKey.get(mediaKey(src)) || src} alt={alt || ""} loading="lazy" />),
    a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>,
  };

  return (
    <main className="page">
      {viewerIndex !== null && (
        <PhotoViewer photos={media} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}

      <article className="page-narrow">
        <Link to={`/phone/${review.smartphoneId}/reviews`} className="text-link review-back"><Icon name="arrowLeft" /> All reviews</Link>

        {notice && <p className="ui-alert ui-alert-success review-notice" role="status">{notice}</p>}

        {isAuthor && (
          <div className="review-moderation review-author" role="group" aria-label="Your review">
            <p className="review-author-note">{AUTHOR_NOTES[review.status]}</p>
            {decisionReason(review) && <p className="review-author-note"><strong>Moderator&apos;s reason:</strong> {decisionReason(review)}</p>}
            <div className="ui-actions">
              <Link to={`/review/${review.id}/edit`} className="ui-btn ui-btn-small ui-btn-primary">
                <Icon name="edit" /> Edit
              </Link>
              {review.status === "draft" && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => changeStatus(canPublish ? "published" : "pending")}>
                  <Icon name="check" /> {canPublish ? "Publish" : "Submit for verification"}
                </button>
              )}
              {review.status === "pending" && canPublish && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => changeStatus("published")}>
                  <Icon name="check" /> Publish
                </button>
              )}
              {(review.status === "pending" || (review.status === "published" && canPublish)) && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => changeStatus("draft")}>
                  <Icon name="arrowLeft" /> {review.status === "pending" ? "Withdraw to drafts" : "Unpublish"}
                </button>
              )}
              {review.status === "hidden" && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => changeStatus("pending")}>
                  <Icon name="refresh" /> Ask to publish again
                </button>
              )}
              <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={moderating} onClick={handleDeleteReview}>
                <Icon name="trash" /> Delete
              </button>
            </div>
          </div>
        )}

        {isStaff && (!isAuthor || isAdmin) && (
          <div className="review-moderation" role="group" aria-label="Moderation">
            <span className="ui-label">Moderation</span>
            <div className="ui-actions">
              {review.status === "pending" && (
                <>
                  <button type="button" className="ui-btn ui-btn-small ui-btn-primary" disabled={moderating} onClick={() => changeStatus("published")}>
                    <Icon name="check" /> Publish
                  </button>
                  <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => decide("draft")}>
                    <Icon name="arrowLeft" /> Return to author
                  </button>
                </>
              )}
              {isAdmin && review.status === "published" && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => decide("hidden")}>
                  <Icon name="eyeOff" /> Hide review
                </button>
              )}
              {isAdmin && review.status === "hidden" && (
                <button type="button" className="ui-btn ui-btn-small" disabled={moderating} onClick={() => changeStatus("published")}>
                  <Icon name="check" /> Publish again
                </button>
              )}
              {isAdmin && !isAuthor && (
                <button type="button" className="ui-btn ui-btn-small ui-btn-danger" disabled={moderating} onClick={handleDeleteReview}>
                  <Icon name="trash" /> Delete review
                </button>
              )}
            </div>
            {deciding && (
              <ReasonForm
                key={deciding}
                title={deciding === "hidden" ? "Hide this review" : "Return this review to its author"}
                confirmLabel={deciding === "hidden" ? "Hide review" : "Return to author"}
                confirmIcon={deciding === "hidden" ? "eyeOff" : "arrowLeft"}
                busy={moderating}
                onConfirm={(reason) => changeStatus(deciding, reason)}
                onCancel={() => setDeciding(null)}
              />
            )}
          </div>
        )}

        {moderationError && <p className="ui-alert ui-alert-error" role="alert">{moderationError}</p>}

        <header className="review-header">
          {STATUS_LABELS[review.status] && <span className="ui-badge">{STATUS_LABELS[review.status]}</span>}
          <h1 className="page-title">{review.title}</h1>
          <p className="review-meta">
            {review.isComparison && "Comparison of "}
            {(review.phones || []).map((phone, index) => (
              <span key={phone.id}>
                {index > 0 && " vs "}
                <Link to={`/phone/${phone.id}`} className="review-phone-link">{phoneLabel(phone)}</Link>
              </span>
            ))}
          </p>
          <div className="review-byline">
            <p className="review-meta">
              By {review.authorName || "a deleted user"}{updatedAt && ` · ${updatedAt}`}
            </p>
            {/* only published content can be reported */}
            {review.status === "published" && (
              <ContentMenu
                actions={contentActions(review, viewer)}
                target={{ type: "review", id: review.id }}
                author={{ id: review.authorId, name: review.authorName }}
                onBlocked={() => handleBlocked(review.authorId)}
              />
            )}
          </div>
        </header>

        <div className="review-body">
          <Markdown components={markdownComponents}>{body}</Markdown>
        </div>

        {review.status === "published" && (
          <div className="review-reactions">
            {currentUser ? (
              <button
                type="button"
                className={`ui-btn ${review.likedByMe ? "ui-btn-primary" : ""}`}
                aria-pressed={review.likedByMe}
                disabled={liking}
                onClick={toggleLike}
              >
                <Icon name="thumbUp" /> {review.likedByMe ? "Liked" : "Like"} · {review.likeCount}
              </button>
            ) : (
              <Link to="/login" state={loginState} className="ui-btn" title="Log in to like this review">
                <Icon name="thumbUp" /> Like · {review.likeCount}
              </Link>
            )}
          </div>
        )}

        {gallery.length > 0 && (
          <section className="review-section" aria-labelledby="review-media">
            <h2 id="review-media" className="review-section-title">Photos</h2>
            <ul className="review-gallery">
              {gallery.map((item) => (
                <li key={item.id}>
                  {viewerLink(item.url, <img src={item.thumbUrl || item.url} alt={item.caption || ""} loading="lazy" />)}
                  {item.caption && <span className="review-gallery-caption">{item.caption}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {review.comments && (
          <section className="review-section" aria-labelledby="review-comments">
            <h2 id="review-comments" className="review-section-title">
              Comments <span className="review-count">{review.comments.total}</span>
            </h2>

            {currentUser ? (
              <form className="review-comment-form" onSubmit={handleAddComment}>
                <label className="ui-field">
                  <span className="ui-label">Add a comment</span>
                  <textarea
                    className="ui-input"
                    rows={3}
                    maxLength={COMMENT_MAX}
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                  />
                </label>

                {commentError && <p className="ui-alert ui-alert-error" role="alert">{commentError}</p>}

                <div className="review-comment-submit">
                  <span className="page-subtitle">{commentText.length} / {COMMENT_MAX}</span>
                  <button type="submit" className="ui-btn ui-btn-primary" disabled={posting || !commentText.trim()}>
                    <Icon name="comment" /> {posting ? "Posting…" : "Post comment"}
                  </button>
                </div>
              </form>
            ) : (
              <p className="page-subtitle review-comment-login">
                <Link to="/login" state={loginState} className="text-link">Log in</Link> to join the discussion.
              </p>
            )}

            {comments.length === 0 ? (
              <p className="page-subtitle">No comments yet.</p>
            ) : (
              <ul className="review-comments">
                {comments.map((comment) => (
                  <li key={comment.id} className="review-comment">
                    <div className="review-comment-head">
                      <strong>{comment.authorName}</strong>
                      {formatDateTime(comment.createdAt) && (
                        <time dateTime={comment.createdAt}>{formatDateTime(comment.createdAt)}</time>
                      )}
                      {(isStaff || comment.authorId === currentUser?.id) && (
                        <button type="button" className="ui-btn ui-btn-small review-comment-delete" onClick={() => handleDeleteComment(comment)}>
                          <Icon name="trash" /> Delete
                        </button>
                      )}
                      {review.status === "published" && (
                        <ContentMenu
                          actions={contentActions(comment, viewer)}
                          target={{ type: "comment", id: comment.id }}
                          author={{ id: comment.authorId, name: comment.authorName }}
                          onBlocked={() => handleBlocked(comment.authorId)}
                        />
                      )}
                    </div>
                    <p>{comment.content}</p>
                  </li>
                ))}
              </ul>
            )}

            {comments.length < review.comments.total && (
              <button type="button" className="ui-btn ui-btn-small review-comments-more" disabled={loadingMore} onClick={loadMoreComments}>
                <Icon name="comment" /> {loadingMore ? "Loading…" : "Show more comments"}
              </button>
            )}

            {/* Here, not in the comment form, so visitors who aren't logged in see it too. */}
            {moreError && <p className="ui-alert ui-alert-error" role="alert">{moreError}</p>}
          </section>
        )}
      </article>
    </main>
  );
}

export default Review;
