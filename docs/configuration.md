# Configuration

Nothing needs to be set in Vercel: the app makes its push keys and asks for a passcode the first time it's opened. If you'd rather set them yourself, these environment variables take priority:

| Variable | |
|---|---|
| `BOTHER_PASSCODE` | The passcode. Set it here to change one that was chosen in the app |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Push keys, from `npx web-push generate-vapid-keys`. Made automatically if not set |

## Running locally

```
npm install
vercel dev
```

`vercel dev` uses the same Blob store as your deployed app, so anything you change locally (names, picture, passcode) changes there too.
