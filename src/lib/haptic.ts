/** A light tick where the phone has one: Android's vibration; on an iPhone (iOS 18 and up) flipping a hidden switch.
 *  The Home button's hold and swipes, and holding a chat message. */
export function haptic() {
  if (navigator.vibrate) { navigator.vibrate(10); return; }
  try {
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.style.display = 'none';
    label.append(input);
    document.body.append(label);
    label.click();
    label.remove();
  } catch { /* no tick */ }
}
