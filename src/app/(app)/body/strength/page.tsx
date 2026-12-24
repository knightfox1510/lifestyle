import { redirect } from "next/navigation";

// Strength lives in Workouts now (one home for lifting); old links and bookmarks land there.
export default function OldStrength() {
  redirect("/fitness/strength");
}
