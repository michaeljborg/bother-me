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

1. Fork the repo and deploy it on Vercel.
2. Create a public Blob store and connect it to the project. It holds the picture, the names, each phone's notification settings and the leaderboard totals.
3. Generate push keys with `npx web-push generate-vapid-keys`.
4. In Vercel, add the push keys and a passcode you make up (`BOTHER_PASSCODE`), then redeploy.
5. Open your site in Safari, enter the passcode and pick who you are. Settings opens: set both names and add a picture.
6. Add it to your Home Screen. Do this after setting the names, because your app is named after the other person.
7. Open the app from your Home Screen (enter the passcode again if it asks), tap the gear and turn on notifications.
8. Send the other person `https://your-app.vercel.app/#code=YOURPASSCODE`. They open it in Safari, pick who they are, add it to their Home Screen and turn on notifications.

| Variable | |
|---|---|
| `BOTHER_PASSCODE` | A passcode you choose. Both phones need it |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push keys |
| `BLOB_READ_WRITE_TOKEN` | Added when you connect the Blob store |

Run locally with `npm install` and `vercel dev`.

## Stack

- Plain HTML, CSS and JavaScript, no framework or build step
- Installable web app (PWA) with a service worker
- Web Push with VAPID keys, via [`web-push`](https://github.com/web-push-libs/web-push)
- Vercel Functions for the API
- Vercel Blob for the picture, names, notification settings and leaderboard totals
