import { useEffect, useId, useRef } from "react";

// A small modal dialog. It may sit inside the photo viewer, itself a dialog, which must not see its typing (← → keys)
// or its closing: React passes a dialog's close event on to the parents, the browser doesn't.
export default function ModerationDialog({ title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();

  // No close() on unmount, as in PhotoViewer: it would fire onClose. showModal() focuses the first control, whatever
  // React's autoFocus says, so a safer first choice is marked with data-initial-focus.
  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
    ref.current.querySelector("[data-initial-focus]")?.focus();
  }, []);

  function handleClose(event) {
    event.stopPropagation();
    onClose();
  }

  return (
    <dialog
      ref={ref}
      className="moderation-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <h2 id={titleId} className="ui-card-title">{title}</h2>
      {children}
    </dialog>
  );
}
