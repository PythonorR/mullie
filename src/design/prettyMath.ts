/**
 * Turns plain-text math from the engine into something readable on a phone:
 *   e^{-3}  → e⁻³      λ^k → λᵏ      3^2 → 3²
 * Only rewrites when every character has a Unicode superscript; otherwise the
 * text is left as-is (a proper math renderer can replace this later).
 */
const SUP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ',
  n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
};

function sup(s: string): string | null {
  let out = '';
  for (const ch of s) {
    if (!(ch in SUP)) return null;
    out += SUP[ch];
  }
  return out;
}

export function prettyMath(text: string): string {
  return text
    .replace(/\^\{([^{}]{1,12})\}/g, (m, inner: string) => sup(inner) ?? m)
    .replace(/\^(-?[0-9A-Za-z])/g, (m, inner: string) => sup(inner) ?? m);
}
