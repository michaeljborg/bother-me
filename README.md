# Bother Me

One big button. When she presses it, your phone gets a push notification.

- `public/index.html`: her page, with the button (manifest: `manifest.json`).
- `public/setup.html`: your phone's setup page, installed as a separate Home Screen app (manifest: `manifest-setup.json`).
- `public/sw.js`: the service worker that shows the notification.
- `api/key.js`: gives the page the public VAPID key.
- `api/bother.js`: sends the push. It only sends if the request has the right passcode.

## Environment variables (Vercel)

| Name | What it is |
|---|---|
| `VAPID_PUBLIC_KEY` | Public key for web push |
| `VAPID_PRIVATE_KEY` | Private key for web push |
| `MY_SUBSCRIPTION` | Your phone's subscription JSON, copied from `/#setup` |
| `BOTHER_PASSCODE` | The passcode she needs to send |
| `CONTACT_EMAIL` | Optional. A contact address for the push service |

Generate the VAPID keys once:

```sh
npx web-push generate-vapid-keys
```

Generate a long random passcode:

```sh
node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
```

After changing any of these variables, redeploy.

## Set up your phone (the one that gets bothered)

1. In Safari, open `https://your-app.vercel.app/setup.html` and add it to your Home Screen. It installs as its own app called **Vittoria**, so notifications read "from Vittoria".
2. Open that new icon. A Home Screen app has no address bar, which is why setup has its own page.
3. Tap **Turn on notifications**, then **Copy code**.
4. Paste the code into `MY_SUBSCRIPTION` in Vercel, then redeploy.

If pushes stop arriving, the subscription has probably expired. Repeat these steps.

## Checking whether a bother arrived

Each send gets a short id, and the logs show where it got to:

- `[bother] sent id=… apple=201`: Apple accepted the push.
- `[bother] FAILED id=…`: Apple refused it. A 404 or 410 means the subscription expired, so redo phone setup.
- `[seen] arrived id=…`: your phone received it and showed the notification.
- `[seen] tapped id=…`: you tapped it.

A `sent` line with no matching `arrived` line means the push is stuck between Apple and your phone. An `arrived` line for a notification you never saw means iOS hid it (Focus, Scheduled Summary).

Read them in the Vercel dashboard under Logs, or with `vercel logs --project bother-me --since 1h --query "bother OR seen"`. The Hobby plan keeps these lines for about an hour, so check soon after a test.

## Give her access: send her a link

Send her this link, with your passcode in place of `YOURCODE`:

```
https://your-app.vercel.app/#code=YOURCODE
```

Opening the link saves the passcode on her phone and removes it from the address bar. After that she only sees the button and never types the passcode.

1. She opens the link in Safari.
2. She adds the page to her Home Screen.
3. She opens the page from the icon and presses the button.

On iOS, a Home Screen app sometimes keeps its own storage separate from Safari. If the app asks for the passcode, she enters it once and it's remembered from then on.

If you change `BOTHER_PASSCODE`, her saved passcode stops working. The page then asks her for the new one, or you send her a new link.

Keep the link private: anyone who has it can bother you.
