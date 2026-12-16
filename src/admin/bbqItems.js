// Visual metadata for the predefined BBQ items used in ItemsPage and PaymentsPage.
export const BBQ_ITEM_VISUALS = {
  'chicken-skewers': { emoji: '🍢', bg: 'linear-gradient(135deg, #fff1e6, #ffd7ba)' },
  'paneer-veggies': { emoji: '🫑', bg: 'linear-gradient(135deg, #edf8ed, #cdeacc)' },
  'charcoal-firestarters': { emoji: '🔥', bg: 'linear-gradient(135deg, #fff0eb, #ffd0c2)' },
  'marinade-spices': { emoji: '🧂', bg: 'linear-gradient(135deg, #fff7e0, #fde4a6)' },
  'bbq-sauces': { emoji: '🥫', bg: 'linear-gradient(135deg, #fde8e8, #f8c4c4)' },
  'butter-oil': { emoji: '🧈', bg: 'linear-gradient(135deg, #fffbe6, #fff0a8)' },
  'cold-drinks-ice': { emoji: '🧊', bg: 'linear-gradient(135deg, #e8f6ff, #c2e6ff)' },
  'buns-sides': { emoji: '🌽', bg: 'linear-gradient(135deg, #fef5e1, #f7dfaa)' },
  'skewers-foil': { emoji: '🥢', bg: 'linear-gradient(135deg, #eef0f4, #d6dce6)' },
  'plates-napkins': { emoji: '🍽️', bg: 'linear-gradient(135deg, #f3efff, #dfd4ff)' },
};

export function itemVisual(id) {
  return BBQ_ITEM_VISUALS[id] || { emoji: '🍖', bg: 'linear-gradient(135deg, #f5f2ea, #e8e1d1)' };
}
