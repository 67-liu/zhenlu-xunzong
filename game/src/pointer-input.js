/**
 * Keep rotated WebView button taps reliable. A dialog can disappear on pointerup,
 * so its subsequent compatibility click may be delivered to a control on the deck.
 */
export function bindDialogTaps(shell) {
  let pressed = null;
  let handledAt = null;

  shell.addEventListener(
    'pointerdown',
    (event) => {
      handledAt = null;
      const button = event.target.closest('dialog[open] button');
      pressed =
        event.pointerType === 'touch' && event.isPrimary && button && !button.disabled
          ? { button, id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    },
    true
  );

  shell.addEventListener(
    'pointermove',
    (event) => {
      if (
        pressed &&
        event.pointerId === pressed.id &&
        Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 10
      )
        pressed = null;
    },
    true
  );
  shell.addEventListener(
    'pointercancel',
    () => {
      pressed = null;
    },
    true
  );

  shell.addEventListener('pointerup', (event) => {
    const tap = pressed;
    pressed = null;
    if (
      !tap ||
      tap.id !== event.pointerId ||
      tap.button !== event.target.closest('button') ||
      tap.button.disabled
    )
      return;
    handledAt = event.timeStamp;
    tap.button.click();
  });

  shell.addEventListener(
    'click',
    (event) => {
      if (handledAt === null || !event.isTrusted || event.detail === 0) return;
      const elapsed = event.timeStamp - handledAt;
      handledAt = null;
      if (elapsed >= 0 && elapsed < 650) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}
