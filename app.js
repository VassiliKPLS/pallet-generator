'use strict';

const colorInput = document.getElementById('colorInput');
const hexInput = document.getElementById('hexInput');
const countInput = document.getElementById('countInput');
const countValue = document.getElementById('countValue');
const generateBtn = document.getElementById('generateBtn');
const randomBtn = document.getElementById('randomBtn');
const copyAllBtn = document.getElementById('copyAllBtn');
const palette = document.getElementById('palette');
const paletteMeta = document.getElementById('paletteMeta');
const harmonyHint = document.getElementById('harmonyHint');
const harmonyInputs = Array.from(document.querySelectorAll('input[name="harmony"]'));
const srStatus = document.getElementById('srStatus');
const toast = document.getElementById('toast');

const MIN_COUNT = 2;
const MAX_COUNT = 24;
const COMPACT_FROM = 11;
const narrowQuery = window.matchMedia('(max-width: 680px)');

const HARMONIES = {
  mono: {
    label: 'Моно',
    hint: 'Один цвет и его оттенки',
    meta: 'моно',
    hues: (hue) => [hue]
  },
  analogous: {
    label: 'Аналог',
    hint: 'Соседние цвета на круге',
    meta: 'аналоговая',
    hues: (hue) => [hue - 32, hue, hue + 32]
  },
  complementary: {
    label: 'Комплемент',
    hint: 'Пара противоположных цветов',
    meta: 'комплементарная',
    hues: (hue) => [hue, hue + 180]
  },
  split: {
    label: 'Сплит',
    hint: 'Контраст с двух сторон',
    meta: 'сплит',
    hues: (hue) => [hue, hue + 150, hue + 210]
  },
  triadic: {
    label: 'Триада',
    hint: 'Три цвета через 120°',
    meta: 'триада',
    hues: (hue) => [hue, hue + 120, hue + 240]
  },
  tetradic: {
    label: 'Тетрада',
    hint: 'Четыре цвета по кругу',
    meta: 'тетрада',
    hues: (hue) => [hue, hue + 90, hue + 180, hue + 270]
  }
};

const state = {
  color: '#7C5CFF',
  count: 5,
  harmony: 'analogous'
};

let toastTimer = 0;

/* ---------- Цветовые утилиты ---------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeHex(raw) {
  let value = String(raw).trim().replace(/^#/, '').replace(/[^0-9a-f]/gi, '');
  if (value.length === 3) {
    value = value.split('').map((char) => char + char).join('');
  }
  return value.length === 6 ? '#' + value.toUpperCase() : null;
}

function hexToHsl(hex) {
  const norm = normalizeHex(hex) || '#000000';
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    if (max === r) {
      hue = (g - b) / delta + (g < b ? 6 : 0);
    } else if (max === g) {
      hue = (b - r) / delta + 2;
    } else {
      hue = (r - g) / delta + 4;
    }

    hue *= 60;
  }

  return { h: hue, s: saturation * 100, l: lightness * 100 };
}

function hslToHex(hue, saturation, lightness) {
  const h = ((hue % 360) + 360) % 360;
  const s = clamp(saturation, 0, 100) / 100;
  const l = clamp(lightness, 0, 100) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    [r, g, b] = [c, x, 0];
  } else if (h < 120) {
    [r, g, b] = [x, c, 0];
  } else if (h < 180) {
    [r, g, b] = [0, c, x];
  } else if (h < 240) {
    [r, g, b] = [0, x, c];
  } else if (h < 300) {
    [r, g, b] = [x, 0, c];
  } else {
    [r, g, b] = [c, 0, x];
  }

  const toHex = (value) => {
    return Math.round((value + m) * 255).toString(16).padStart(2, '0');
  };

  return ('#' + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
}

function relativeLuminance(hex) {
  const norm = normalizeHex(hex) || '#000000';
  const channels = [1, 3, 5].map((start) => {
    const value = parseInt(norm.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function inkFor(hex) {
  const luminance = relativeLuminance(hex);
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  return contrastWithBlack >= contrastWithWhite ? '#000000' : '#FFFFFF';
}

function buildShades(hex, count, harmonyKey) {
  const harmony = HARMONIES[harmonyKey] || HARMONIES.mono;
  const { h, s, l } = hexToHsl(hex);
  const hues = harmony.hues(h).map((hue) => ((hue % 360) + 360) % 360);
  const highL = clamp(l + 35, 68, 97);
  const lowL = clamp(l - 42, 4, 26);

  const shades = [];
  let baseIndex = 0;
  let bestScore = Infinity;

  for (let index = 0; index < count; index += 1) {
    const t = count === 1 ? 0.5 : index / (count - 1);
    const lightness = highL + (lowL - highL) * t;
    const saturation = s > 4 ? clamp(s + 9 * Math.sin(Math.PI * t), 0, 100) : s;
    const hue = hues[index % hues.length];
    const hueShift = harmonyKey === 'mono' ? (t - 0.5) * 12 : (t - 0.5) * 4;

    shades.push(hslToHex(hue + hueShift, saturation, lightness));

    const rawHueDistance = Math.abs(hue - h);
    const hueDistance = Math.min(rawHueDistance, 360 - rawHueDistance);
    const score = hueDistance * 3 + Math.abs(lightness - l);

    if (score < bestScore) {
      bestScore = score;
      baseIndex = index;
    }
  }

  // Выбранный цвет всегда присутствует в палитре.
  const baseHex = normalizeHex(hex) || shades[baseIndex];
  const existingIndex = shades.indexOf(baseHex);

  if (existingIndex !== -1) {
    // Оттенок уже совпал с выбранным цветом — просто помечаем его.
    baseIndex = existingIndex;
  } else {
    shades[baseIndex] = baseHex;
  }

  return { shades, baseIndex };
}

function pluralize(number, forms) {
  const mod10 = number % 10;
  const mod100 = number % 100;

  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

/* ---------- Интерфейс ---------- */

function setColor(hex, syncHexField = true) {
  const normalized = normalizeHex(hex);
  if (!normalized) return false;

  state.color = normalized;
  colorInput.value = normalized.toLowerCase();
  if (syncHexField) hexInput.value = normalized.slice(1);
  return true;
}

function updateCountUi() {
  countValue.textContent = state.count;
  const percent = ((state.count - MIN_COUNT) / (MAX_COUNT - MIN_COUNT)) * 100;
  countInput.style.setProperty('--pct', percent + '%');
}

function selectedHarmonyKey() {
  const checked = harmonyInputs.find((input) => input.checked);
  return checked && HARMONIES[checked.value] ? checked.value : state.harmony;
}

function updateHarmonyHint() {
  const harmony = HARMONIES[state.harmony] || HARMONIES.mono;
  harmonyHint.textContent = harmony.hint;
}

function markDirty() {
  generateBtn.classList.add('is-dirty');
}

function desktopColumns(count) {
  if (count <= 6) return count;

  // Для 7–24 цветов выбираем 5 или 6 колонок так, чтобы в последнем ряду
  // оставалось меньше всего пустых мест.
  const emptyInFive = (5 - (count % 5)) % 5;
  const emptyInSix = (6 - (count % 6)) % 6;
  return emptyInSix <= emptyInFive ? 6 : 5;
}

function layoutPalette() {
  const isNarrow = narrowQuery.matches;
  const columns = isNarrow ? 3 : desktopColumns(state.count);

  palette.style.setProperty('--cols', columns);
  palette.classList.toggle('is-many', state.count >= COMPACT_FROM);
}

function renderPalette(shades, baseIndex) {
  palette.textContent = '';

  const fragment = document.createDocumentFragment();

  shades.forEach((hex, index) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    const isBase = index === baseIndex;
    const numberText = String(index + 1).padStart(2, '0');
    const swatchTitle = 'Скопировать ' + hex + (isBase ? ' (твой цвет)' : '');

    swatch.className = 'swatch';
    swatch.dataset.hex = hex;
    swatch.style.setProperty('--c', hex);
    swatch.style.setProperty('--ink', inkFor(hex));
    swatch.style.setProperty('--i', index);
    swatch.title = swatchTitle;

    const actionHint = document.createElement('span');
    actionHint.className = 'sr-only';
    actionHint.textContent = 'Скопировать оттенок';
    swatch.append(actionHint);

    const number = document.createElement('span');
    number.className = 'swatch__num';
    number.textContent = numberText;
    swatch.append(number);

    if (isBase) {
      const baseBadge = document.createElement('span');
      baseBadge.className = 'swatch__base';
      baseBadge.title = 'Твой выбранный цвет';
      baseBadge.textContent = 'твой';
      swatch.append(baseBadge);
    }

    const hexLabel = document.createElement('span');
    hexLabel.className = 'swatch__hex';
    hexLabel.textContent = hex;
    swatch.append(hexLabel);

    swatch.addEventListener('click', () => {
      copyText(hex, 'Скопировано ' + hex + ' ✓', 'Не вышло скопировать ' + hex + ' — попробуй ещё раз');
    });

    fragment.append(swatch);
  });

  palette.append(fragment);
  layoutPalette();
}

function updateMeta(count) {
  const word = pluralize(count, ['оттенок', 'оттенка', 'оттенков']);
  const harmony = HARMONIES[state.harmony] || HARMONIES.mono;
  paletteMeta.textContent = count + ' ' + word + ' · ' + harmony.meta;
}

function generatePalette() {
  const normalized = normalizeHex(hexInput.value);

  if (!normalized) {
    showToast('Нужен HEX-код из 6 символов, например #7C5CFF');
    hexInput.focus();
    hexInput.select();
    return;
  }

  state.count = clamp(Number(countInput.value) || state.count, MIN_COUNT, MAX_COUNT);
  state.harmony = selectedHarmonyKey();
  updateCountUi();
  updateHarmonyHint();
  setColor(normalized);

  const { shades, baseIndex } = buildShades(state.color, state.count, state.harmony);
  renderPalette(shades, baseIndex);
  updateMeta(shades.length);

  generateBtn.classList.remove('is-dirty');
  srStatus.textContent =
    'Палитра обновлена: ' +
    shades.length +
    ' ' +
    pluralize(shades.length, ['оттенок', 'оттенка', 'оттенков']) +
    ', гармония «' +
    HARMONIES[state.harmony].label +
    '»';
}

function randomColor() {
  const hue = Math.random() * 360;
  const saturation = 58 + Math.random() * 34;
  const lightness = 40 + Math.random() * 24;

  setColor(hslToHex(hue, saturation, lightness));
  generatePalette();
}

/* ---------- Копирование ---------- */

async function copyText(text, successMessage, failureMessage) {
  let copied = false;

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch (error) {
      copied = false;
    }
  }

  if (!copied) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);

    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }

    area.remove();
  }

  showToast(copied ? successMessage : failureMessage);
}

function copyAll() {
  const swatches = palette.querySelectorAll('.swatch');
  if (!swatches.length) return;

  const codes = Array.from(swatches, (swatch) => swatch.dataset.hex);
  copyText(codes.join('\n'), 'Все HEX-коды скопированы ✨', 'Не вышло скопировать все коды — попробуй ещё раз');
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2200);
}

/* ---------- События ---------- */

colorInput.addEventListener('input', () => {
  setColor(colorInput.value);
  markDirty();
});

countInput.addEventListener('input', () => {
  state.count = clamp(Number(countInput.value) || state.count, MIN_COUNT, MAX_COUNT);
  updateCountUi();
  markDirty();
});

harmonyInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (!input.checked) return;

    state.harmony = input.value;
    updateHarmonyHint();
    markDirty();
  });
});

hexInput.addEventListener('input', () => {
  const cleaned = hexInput.value.replace(/[^0-9a-f]/gi, '').toUpperCase().slice(0, 6);
  if (hexInput.value !== cleaned) {
    hexInput.value = cleaned;
  }

  if (cleaned.length === 6) {
    setColor(cleaned, false);
    markDirty();
  }
});

hexInput.addEventListener('blur', () => {
  const normalized = normalizeHex(hexInput.value);

  if (normalized) {
    if (normalized !== state.color) {
      setColor(normalized);
      markDirty();
    } else {
      hexInput.value = normalized.slice(1);
    }
  } else {
    hexInput.value = state.color.slice(1);
  }
});

hexInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    generatePalette();
  }

  if (event.key === 'Escape') {
    hexInput.value = state.color.slice(1);
    hexInput.blur();
  }
});

generateBtn.addEventListener('click', generatePalette);
randomBtn.addEventListener('click', randomColor);
copyAllBtn.addEventListener('click', copyAll);

if (typeof narrowQuery.addEventListener === 'function') {
  narrowQuery.addEventListener('change', layoutPalette);
} else if (typeof narrowQuery.addListener === 'function') {
  narrowQuery.addListener(layoutPalette);
}

/* ---------- Старт ---------- */

state.count = clamp(Number(countInput.value) || 5, MIN_COUNT, MAX_COUNT);
state.harmony = selectedHarmonyKey();
updateCountUi();
updateHarmonyHint();
setColor(state.color);
generatePalette();
