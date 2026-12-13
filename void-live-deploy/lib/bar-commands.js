// Typed commands for the ask bar. The whole line has to match, so a longer question is left alone. Pure.

const tidy = (text) => String(text || '').trim().toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');

/** 'on' keeps the screen awake, 'off' lets it sleep, or null. Pure. */
export function awakeCommand(text) {
  const t = tidy(text);
  if (t === 'keep screen awake' || t === 'keep the screen awake' || t === 'screen awake' || t === 'screen awake on') return 'on';
  if (t === 'screen awake off' || t === 'let the screen sleep') return 'off';
  return null;
}

/** 'on' answers with the on-device model, 'off' answers through a-to-mind.com, or null. Pure. */
export function deviceCommand(text) {
  const t = tidy(text);
  if (t === 'on device' || t === 'use on-device' || t === 'use on device' || t === 'answer on this device') return 'on';
  if (t === 'on device off' || t === 'use the cloud' || t === 'cloud' || t === 'answer through a-to-mind.com') return 'off';
  return null;
}
