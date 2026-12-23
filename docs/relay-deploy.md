# Deploy the signaling relay

This guide deploys the signaling relay to `wss://relay.raventi.de`.
The relay is a Cloudflare Worker. Each room uses one Durable Object.

## Before you start

Check these requirements:

1. Use a Cloudflare account that owns the `raventi.de` zone.
2. Use Node.js 22 or later.
3. Run `npm ci` in the repository root.

Caution: Your Cloudflare login controls the live relay. Do not share your Wrangler login or API tokens.

## Step 1: Check the Wrangler configuration

The file `packages/relay/wrangler.toml` defines the Worker, the Durable Object, and the custom domain.

1. Open `packages/relay/wrangler.toml`.
2. Check that `routes` contains `relay.raventi.de` with `custom_domain = true`.
3. Check that the `ROOMS` binding uses the class `RoomRelay`.
4. Check that the `v1` migration lists `RoomRelay` in `new_sqlite_classes`.

Caution: Do not change a migration tag after you deploy it. Add a new migration tag for later changes to the Durable Object class.

## Step 2: Sign in to Cloudflare

This guide uses Wrangler 4.177.0. Replace the version in each `npx wrangler@4.177.0` command when you use a newer release.

1. Open a terminal in the repository root.
2. Run `npx wrangler@4.177.0 login`.
3. Approve the request in the browser window.
4. Return to the terminal. Wait for a success message.

## Step 3: Run the local checks

1. Run `npm test`.
2. Run `npm run typecheck`.
3. Run `npm run build`.
4. If a command fails, fix the failure before you deploy.

## Step 4: Deploy the relay

1. Run `npx wrangler@4.177.0 deploy --config packages/relay/wrangler.toml`.
2. Wait until Wrangler reports a successful deploy.
3. Check that the output lists the route `relay.raventi.de`.

Warning: A deploy can disconnect players in open rooms. Deploy when no match runs on the relay.

## Step 5: Add a rate-limiting rule

The Worker limits messages per socket. It does not limit how fast clients open new sockets. Add a Cloudflare rule for that.

1. Open the Cloudflare dashboard and select the `raventi.de` zone.
2. Open the WAF section and select "Rate limiting rules". If the menu name differs, search for "Rate limiting rules".
3. Select "Create rule". Enter the name `relay-new-connections`.
4. In the rule expression, enter `http.host eq "relay.raventi.de"`.
5. Count requests per IP address. Set the limit to 30 requests in a 10 second period.
6. Set the action to block for 60 seconds.
7. Save and deploy the rule.

Caution: Players behind one shared IP address share one limit. Set the limit high enough for a whole household.

## Step 6: Verify the deployed relay

1. Run `npm run check --workspace=@raventide/relay -- wss://relay.raventi.de`.
2. Check the first word of the output. It must be `PASS`.
3. If the first word is `FAIL`, go to Troubleshooting.
4. Run `curl -i https://relay.raventi.de/`.
5. Check that the first line shows status `426`.

The check script opens two sockets in a new room. It sends one frame from the first socket. It expects the second socket to receive the same frame. Then it sends a malformed frame and expects close code `1008`.

## Step 7: Set the client relay URL

The client reads the default relay URL from `DEFAULT_RELAY_URL` in `packages/client/src/net/transport.ts`.

To change the default for all players:

1. Open `packages/client/src/net/transport.ts`.
2. Set `DEFAULT_RELAY_URL` to the new relay URL.
3. Build the client with `npm run build`.
4. Publish the client build as usual.

Players can also choose a relay in the multiplayer dialog:

- To use the default relay, leave the "Relay URL override" field blank.
- To use another relay for one session, type its URL in the field.
- To use no relay, clear "Use WebSocket signaling relay".

Caution: A relay URL must start with `wss://`. Use `ws://` only for `localhost` or `127.0.0.1`. A relay URL must not contain a username or password.

## Relay limits

| Limit | Value |
| --- | --- |
| Frame size | 64 KiB, measured in UTF-8 bytes |
| Players per room | 16 sockets |
| Messages per socket | 500 messages in each 10 second window |
| Browser origins | `https://raventi.de` and `localhost`, `127.0.0.1`, `[::1]` on any port. Other origins get HTTP 403. Requests without an `Origin` header are allowed. |

## Room codes and privacy

Room codes are shared secrets. Anyone who knows a room code can join that room.
The client makes a random 10-character code by default. Share a code only with the players you invite.

Caution: The relay operator sees player IP addresses in signaling messages. Describe this in your privacy notice.

If a socket breaks a limit, the relay closes it with a close code. Code `1009` means the frame is too large. Code `1008` means the frame is invalid or the socket sent too many messages. Code `1003` means the frame is binary.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Deploy fails with a Durable Object error | Check that your Cloudflare plan includes Durable Objects. |
| `relay.raventi.de` does not resolve | Check that the `raventi.de` zone is on your account. Then deploy again. |
| The check prints `FAIL: cannot open` | Check the route in the Cloudflare dashboard. Then run Step 6 again. |
| The check prints a different close code | Check that no other Worker uses the `relay.raventi.de` route. |
