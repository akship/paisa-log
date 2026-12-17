const CATEGORY_EMOJI: Record<string, string> = {
  // Expense categories
  Grocery: "🛒",
  "Food & Dining": "🍽️",
  Transportation: "🚗",
  "Bills & EMIs": "🧾",
  "Shopping & Self Care": "🛍️",
  Vacation: "✈️",
  Gifts: "🎁",
  "Investment Loss": "📉",
  Misc: "📦",
  // Income categories (current + legacy)
  Salary: "💼",
  "Interest & Gains": "📈",
  "Investment Gain": "📈",
  "Interest/Dividends": "💹",
  "Cashback & Rewards": "🪙",
  "Cashback/Rewards": "🪙",
  Bonus: "🎉",
  "Gifts Received": "🎀",
  "Rental Income": "🏠",
  Bussiness: "🏢",
  Business: "🏢",
  Freelance: "💻",
  Other: "✨",
};

const KEYWORD_EMOJIS: [RegExp, string][] = [
  [/salary|pay|wage|stipend/i, "💼"],
  [/bonus|incentive/i, "🎉"],
  [/interest|gain|dividend|profit|stock|mutual|sip/i, "📈"],
  [/cashback|reward|coin|point/i, "🪙"],
  [/gift/i, "🎀"],
  [/rent|house|home|flat/i, "🏠"],
  [/business|freelance|consult|client/i, "💻"],
  [/refund|reimburs|return/i, "↩️"],
  [/grocery|mart|milk|veg/i, "🛒"],
  [/food|dining|cafe|coffee|dinner|lunch|snack/i, "🍽️"],
  [/transport|cab|uber|ola|fuel|petrol|metro|bus|train/i, "🚗"],
  [/bill|emi|electric|wifi|internet|recharge|water|gas/i, "🧾"],
  [/shop|cloth|care|med|health/i, "🛍️"],
  [/vacat|trip|travel|flight|hotel/i, "✈️"],
  [/loss/i, "📉"],
  [/family|parent|kid/i, "👨‍👩‍👧"],
];

export function getCategoryEmoji(category: string): string {
  if (CATEGORY_EMOJI[category]) {
    return CATEGORY_EMOJI[category];
  }
  const lower = category.trim();
  for (const [pattern, emoji] of KEYWORD_EMOJIS) {
    if (pattern.test(lower)) {
      return emoji;
    }
  }
  return "✨";
}

export function formatFriendlyDate(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86_400_000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
