# Bother Me 🔴
> One big red button. Press it, and the other person's phone buzzes. No message, no cooldown, just pure, concentrated bother.

<p align="center">
  <img src="docs/demo.gif" alt="Demo: pressing the button on one phone, and the notifications stacking up on the other" width="560">
</p>

## Features

- Each press sends a push notification to the other phone
- Works both ways, one app per phone
- No cooldown
- Leaderboard of who has bothered who more
- Something happens at every 1,000 bothers

## Setup

1. Fork the repo and deploy it on Vercel.
2. Create a public Blob store and connect it to the project. It holds the picture and each phone's notification settings.
3. Generate push keys with `npx web-push generate-vapid-keys`.
4. Add the environment variables below and redeploy.
5. On each iPhone, open the site in Safari and Add to Home Screen. One person uses `/`, the other uses `/setup.html`.
6. In each app, tap the bell and turn on notifications.
7. Upload a picture from the bell menu.

Tip: send the other person `https://your-app.vercel.app/#code=YOURPASSCODE` so they never have to type the passcode.

| Variable | |
|---|---|
| `OWNER_NAME` | Name of the person using `/setup.html` |
| `PARTNER_NAME` | Name of the person using `/` |
| `BOTHER_PASSCODE` | Passcode needed to send |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push keys |
| `BLOB_READ_WRITE_TOKEN` | Added when you connect the Blob store |

Run locally with `npm install` and `vercel dev`.

Built with plain HTML/CSS/JS, Web Push and Vercel.
