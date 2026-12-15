<h1 align="center">Bother Me 🔴</h1>

<p align="center"><i>One big red button. Press it, and the other person's phone buzzes. No message, no cooldown, just pure, concentrated bother.</i></p>

<p align="center">
  <img src="docs/demo.gif" alt="Demo: pressing the button on one phone, and the notifications stacking up on the other" width="560">
</p>

## Features

- Each press sends a push notification to the other phone
- Works both ways: one link for both people, each phone picks who it is
- No cooldown
- Leaderboard of who has bothered who more
- Something happens at every 1,000 bothers

## Setup

<p align="center">
  <img src="docs/setup.gif" alt="Setting up: passcode, picking who you are, names, picture and notifications" width="400">
</p>

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmichaeljborg%2Fbother-me&stores=%5B%7B%22type%22%3A%22blob%22%2C%22access%22%3A%22public%22%7D%5D)

1. Click **Deploy**. It copies the repo and creates the storage the app needs.
2. Open your site in Safari and choose a passcode. Both phones will use it.
3. Pick who you are. Settings opens: set both names and add a picture.
4. Add it to your Home Screen. Do this after setting the names, because your app is named after the other person.
5. Open the app from your Home Screen (enter the passcode again if it asks), tap the gear and turn on notifications.
6. Send the other person `https://your-app.vercel.app/#code=YOURPASSCODE`, and tell them the passcode too. They open the link in Safari, pick who they are, add it to their Home Screen and turn on notifications.

Nothing needs to be set in Vercel. If you'd rather, these override what the app sets up itself:

| Variable | |
|---|---|
| `BOTHER_PASSCODE` | The passcode. Set it here to change one that was chosen in the app |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push keys, from `npx web-push generate-vapid-keys`. Made automatically if not set |

Run locally with `npm install` and `vercel dev`.

## Stack

- Plain HTML, CSS and JavaScript, no framework or build step
- Installable web app (PWA) with a service worker
- Web Push with VAPID keys, via [`web-push`](https://github.com/web-push-libs/web-push)
- Vercel Functions for the API
- Vercel Blob for the picture, names, passcode, push keys, notification settings and leaderboard totals
