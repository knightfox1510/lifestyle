"use client";

import { useRouter } from "next/navigation";
import { useToast } from "@/components/toaster";
import { AddWorkout } from "@/components/workout/add-workout";

export function AddWorkoutScreen() {
  const router = useRouter();
  const { toast } = useToast();
  return <AddWorkout done={(m) => { toast(m); router.push("/my-body"); router.refresh(); }} />;
}
