const colorAliases = {
  red: ['red', 'maroon', 'burgundy', 'wine', 'rust', 'crimson'],
  pink: ['pink', 'rose', 'magenta', 'fuchsia', 'blush'],
  blue: ['blue', 'navy', 'teal', 'turquoise', 'cyan'],
  green: ['green', 'emerald', 'olive', 'sage', 'mint'],
  gold: ['gold', 'golden', 'mustard', 'yellow'],
  pastel: ['pastel', 'lavender', 'lilac', 'peach', 'mauve'],
  'cream-beige': ['cream', 'beige', 'ivory', 'offwhite', 'sand', 'champagne'],
  black: ['black', 'charcoal', 'grey', 'gray'],
};

const slugWords = (value) => String(value || '')
  .normalize('NFKD')
  .toLowerCase()
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .split(/\s+/)
  .filter(Boolean);

const aliasesByColor = new Map(
  Object.entries(colorAliases).flatMap(([color, aliases]) => [
    [color, color],
    ...aliases.map((alias) => [alias, color]),
  ]),
);

export function normalizeSareeColor(value) {
  const words = slugWords(value);
  return words.map((word) => aliasesByColor.get(word) || word);
}

export function productMatchesSareeColor(product, selectedColor) {
  const selected = normalizeSareeColor(selectedColor)[0];
  if (!selected) return false;
  const colors = [
    product?.color,
    ...(Array.isArray(product?.variantColors) ? product.variantColors : []),
    ...(Array.isArray(product?.variants) ? product.variants.map((variant) => variant?.color) : []),
    ...(Array.isArray(product?.tags) ? product.tags : []),
  ];
  return colors.some((value) => normalizeSareeColor(value).includes(selected));
}
