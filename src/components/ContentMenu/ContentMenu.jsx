import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import Icon from "../Icon/Icon";
import BlockDialog from "./BlockDialog";
import ReportDialog from "./ReportDialog";
import "./ContentMenu.css";

/**
 * The ⋮ menu for reporting something and blocking who it's from; nothing when neither is offered.
 * A visitor who picks an action is sent to log in and comes back to this page.
 *
 * actions: contentActions() or photoActions(); target: { type, id } for the report,
 * with lenses (lensChoices()) on a phone;
 * author: { id, name }, or null on a gallery photo, whose uploader isn't public and is blocked through the photo.
 * onBlocked() is called once the block is saved.
 */
export default function ContentMenu({ actions, target, author = null, onBlocked, buttonClass = "ui-btn ui-btn-small" }) {
  const { signedIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const listId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState(null); // "report" | "reportUser" | "block"

  useEffect(() => {
    if (!open) return undefined;

    function closeOutside(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);

  // Focus goes back once the dialog has left the page: until then everything behind it is inert.
  useEffect(() => {
    if (!dialog) return undefined;
    const button = buttonRef.current;
    return () => button.focus();
  }, [dialog]);

  if (!actions.report && !actions.reportUser && !actions.block) return null;

  function pick(action) {
    setOpen(false);
    if (signedIn) setDialog(action);
    else navigate("/login", { state: { from: location.pathname + location.search } });
  }

  function handleKeyDown(event) {
    if (event.key !== "Escape" || !open) return;
    // only the menu: not the photo viewer it may be in
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div className="content-menu" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        className={`${buttonClass} content-menu-button`}
        aria-label={`More options for this ${target.type}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>

      {open && (
        <ul id={listId} className="content-menu-list">
          {actions.report && (
            <li><button type="button" onClick={() => pick("report")}><Icon name="flag" /> Report {target.type}</button></li>
          )}
          {actions.reportUser && (
            <li><button type="button" onClick={() => pick("reportUser")}><Icon name="flag" /> Report user</button></li>
          )}
          {actions.block && (
            <li><button type="button" onClick={() => pick("block")}><Icon name="ban" /> {author ? "Block user" : "Block uploader"}</button></li>
          )}
        </ul>
      )}

      {dialog === "report" && <ReportDialog target={target} onClose={() => setDialog(null)} />}
      {dialog === "reportUser" && <ReportDialog target={{ type: "user", ...author }} onClose={() => setDialog(null)} />}
      {dialog === "block" && (
        <BlockDialog
          author={author}
          photoId={target.id}
          onClose={() => setDialog(null)}
          onBlocked={() => {
            setDialog(null);
            onBlocked();
          }}
        />
      )}
    </div>
  );
}
