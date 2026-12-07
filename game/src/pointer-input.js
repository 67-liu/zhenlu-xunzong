/**
 * pointer-input.js
 * 桌面与移动端指针安全点击处理工具
 */

export function bindDialogTaps(dialog) {
  let pressed = null;
  let handled = null;

  dialog.addEventListener('pointerdown', e => {
    const button = e.target.closest('button');
    if (e.pointerType !== 'touch') handled = null;
    pressed = e.pointerType === 'touch' && e.isPrimary && button && !button.disabled
      ? { button, id: e.pointerId, x: e.clientX, y: e.clientY }
      : null;
  });

  dialog.addEventListener('pointermove', e => {
    if (pressed && pressed.id === e.pointerId && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 10) {
      pressed = null;
    }
  });

  dialog.addEventListener('pointercancel', () => { pressed = null; });

  dialog.addEventListener('pointerup', e => {
    const tap = pressed;
    pressed = null;
    if (!tap || tap.id !== e.pointerId || tap.button !== e.target.closest('button') || tap.button.disabled) return;
    handled = { button: tap.button, time: e.timeStamp };
    tap.button.click();
  });

  dialog.addEventListener('click', e => {
    if (e.isTrusted && e.detail > 0 && handled && handled.button === e.target.closest('button') && e.timeStamp - handled.time < 650) {
      e.preventDefault();
      e.stopImmediatePropagation();
      handled = null;
    }
  }, true);
}
