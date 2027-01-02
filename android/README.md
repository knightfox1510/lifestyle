# Hearth widgets for Android

Home-screen widgets for Hearth (Kotlin, Jetpack Glance). Built for a Samsung Galaxy S24 Ultra; works on Android 12 (API 31) and up. The server side is in `src/app/api/widget/` and `docs/WIDGETS.md`.

## Widgets

| Widget | Size | What it does |
| --- | --- | --- |
| Today | 4×2 | Goal rings (water, meals, doses, check-in), streak, and the next thing to do with a **Take** / **+250 ml** / **Log** button. A taller widget shows up to three. |
| Water | 2×2 | Progress ring with **+250** and **+500 ml** buttons. |
| Groceries | 2×3 | The shared list. Tap an item to tick it off, **+** to add one. |
| Quick log | 4×1 | Water, meal, next dose, weight, and "just say it". |
| Next up | 4×2 | The next three things due, each with a one-tap button. |
| Day timeline | 4×2 | Dots for everything logged today along the day. |
| Food | 2×2 | Calories against goal, plus protein, carbs, fat. |
| Body | 2×2 | Weight to target, steps, sleep, resting heart rate. |
| Cooking | 4×2 | Today's meal plan and pantry items to use soon. |
| Workouts | 4×2 | Today's classes with Done and Skip buttons. |
| Coming up | 4×2 | Renewals, maintenance, documents, birthdays. |
| Meetings | 4×2 | Today's work meetings and notes about doses, lunch and water around them. Needs the work calendar connected in Hearth. |
| Next steps | 4×2 | Your goals' next steps with a **Done** button, and the overall climb. |
| Today's plan | 4×2 | Today's planned tasks, tick them off. Shows minutes focused. |
| Chores | 4×2 | Chores due with **Done**, whose turn it is, and this week's points. |
| Savings jars | 4×2 | How full each jar is. View only: nothing here moves money. |
| Reading now | 4×2 | Books and courses in progress with their percent. |

**Sound mode button** (pull-down panel, not a widget): Ring → Vibrate → Silent. Add it from Alarms & widgets → Sound mode button, or by editing the panel. Asks for Do Not Disturb access the first time.

The app asks the server only for the extra data of widgets you have actually placed.

Taps change the widget at once and are delivered by a background worker. Each request carries its own id, so a retry never logs twice. If you're offline they wait and go when you're back.

## Install (no Play Store)

1. Download `app-debug.apk` and open it on the phone (allow "install unknown apps" for the app you opened it from).
2. In Hearth: **Settings → Phone widgets → Pair this phone**, then tap **Open in the widget app**. (Or open the app and type the address and key.)
3. In the widget app tap **Add a widget**, or touch and hold the home screen → Widgets → Hearth.
4. Samsung: set the app's battery to **Unrestricted** and take it out of "Sleeping apps", so updates keep arriving.

## Build

Needs JDK 17+ and the Android SDK (platform 35, build-tools 35).

```bash
cd android
echo "sdk.dir=/path/to/android-sdk" > local.properties
./gradlew testDebugUnitTest assembleDebug
# app/build/outputs/apk/debug/app-debug.apk
```

A debug build is signed with a key on the machine that built it. Installing a build from a different machine over it fails with a signature clash; uninstall first (you pair again).

## Privacy

- The key is stored in encrypted preferences; app backup is off.
- Only `https` addresses are accepted.
- Medicine names appear only if you chose "Show names" for this phone in Hearth. Otherwise the server sends "Medicine".
