import type { GoalArea } from "@/lib/types";

/** Starting points for a goal: pick one and it fills the form. All text can be edited before saving. */
export type GoalTemplate = { key: string; area: GoalArea; emoji: string; title: string; why: string; steps: string[] };

export const GOAL_TEMPLATES: GoalTemplate[] = [
  // Measured: picking it fills "Lose 5 kg", and the form offers to track it with weigh-ins instead of ticks.
  { key: "lose-weight", area: "health", emoji: "⚖️", title: "Lose 5 kg", why: "To feel lighter and fitter", steps: ["Weigh in three times a week", "Hit my protein most days", "Lose the first 2 kg", "Reach the target"] },
  { key: "run-10k", area: "health", emoji: "🏃", title: "Run a 10K", why: "To feel strong and have something to train for", steps: ["Run 2 km without stopping", "Run 5 km without stopping", "Run 8 km", "Pick a race and sign up", "Run the 10K"] },
  { key: "strength", area: "health", emoji: "🏋️", title: "Strength train 3 times a week", why: "To build muscle and keep my back healthy", steps: ["Pick a simple programme", "Go 3 times in a week", "Keep it up for a month", "Add weight on the main lifts"] },
  { key: "sleep", area: "health", emoji: "😴", title: "Sleep 7 hours, every night", why: "Everything is easier when I'm rested", steps: ["Set a fixed bedtime", "No screens in the last 30 minutes", "Hit 7 hours for a full week", "Hold it for a month"] },
  { key: "emergency-fund", area: "money", emoji: "🪙", title: "Build a 6-month emergency fund", why: "So a bad month is only a bad month", steps: ["Work out our monthly basics", "Open a separate jar", "Reach 1 month", "Reach 3 months", "Reach 6 months"] },
  { key: "debt-free", area: "money", emoji: "🧾", title: "Clear a loan", why: "To free up money every month", steps: ["List every balance and rate", "Choose the order to pay them", "Set up an extra monthly payment", "Pay off the first one"] },
  { key: "promotion", area: "work", emoji: "💼", title: "Get ready for the next role", why: "To grow, and to be paid for it", steps: ["Write down what the next role needs", "Ask my manager for feedback", "Take on one stretch project", "Share the results with the team", "Have the promotion conversation"] },
  { key: "skill", area: "learning", emoji: "🎓", title: "Learn a new skill", why: "To keep growing, and because I'm curious", steps: ["Pick a course or a book", "Do 20 minutes, 4 days a week", "Finish the first half", "Make something with it"] },
  { key: "read-12", area: "learning", emoji: "📚", title: "Read 12 books this year", why: "One a month feels doable and good", steps: ["Make a list of 12", "Finish the first book", "Be at 6 by midyear", "Finish number 12"] },
  { key: "date-night", area: "family", emoji: "🏡", title: "A date night every month", why: "To keep time for the two of us", steps: ["Pick a regular night", "Book the first one", "Take turns choosing", "Keep it going all year"] },
  { key: "trip", area: "joy", emoji: "🧳", title: "Plan a trip we'll remember", why: "Something to look forward to together", steps: ["Choose where and when", "Set a budget and a jar", "Book flights and stay", "Pack and go"] },
  { key: "declutter", area: "family", emoji: "🧹", title: "Declutter the house", why: "A calmer home, a calmer head", steps: ["Start with one drawer", "Do one room a month", "Donate or sell what we don't use", "Finish the last room"] },
  { key: "hobby", area: "joy", emoji: "🎨", title: "Make time for a hobby", why: "Just for fun, with no goal attached", steps: ["Pick the hobby", "Block a slot each week", "Show someone what I made"] },
];
