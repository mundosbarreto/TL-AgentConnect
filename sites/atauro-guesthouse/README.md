# Beloi Beach Guesthouse, agentified

The Beloi Beach Guesthouse website with an assistant built into the page — a fictional
demo guesthouse on Atauro Island, Timor-Leste, built for TL AgentConnect. **All rooms,
prices, policies and bookings on this site are fictional demo data. Nothing here books a
real stay.**

The assistant answers questions about the rooms, extras, prices and house policies,
checks availability, fills the booking form, and books or cancels a stay. Other agent
sites — TL AgentConnect for one — can call this site through its network, after the
visitor agrees on a consent card.

## Run it

From this folder:

```powershell
node ..\..\reference\agentic-web\skills\agentify-website\scripts\serve_site.mjs . --port 8081 --open-as localhost
```

Then open http://localhost:8081/ . In the TL AgentConnect local setup the three sites
run on three different loopback hostnames so the runtime keeps their BYOK keys apart:

```powershell
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/tl-agentconnect    --port 8080 --open-as 127.0.0.1
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-guesthouse  --port 8081 --open-as localhost
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-tours       --host ::1 --port 8083
```

To use the assistant, open the AI model settings (the gear in the chat), paste an
OpenAI-compatible key or connect Otari, and ask e.g. *"Is any room free for two guests
for two nights starting three weeks from today?"* The model runs on the visitor's key;
the site never sees it.

## As a partner site

Another agent site calls this network at its network URL,
`http://localhost:8081/atauro_guesthouse` locally — the site base (where
`agent-manifest.json` lives) plus the network name. The caller's browser fetches the
manifest, the resolved network (`atauro_guesthouse.network.json`) and `links.json`,
shows the visitor a consent card, then runs this network's agents **in the caller's
browser on the caller's model and key**. This site's agents never see the key.

What it shares, through `bridge/bridge-actions.js`:

- Reads — `get_guesthouse_state`, `get_house_policies`, `search_rooms`, `quote_stay` —
  run in a hidden frame on this origin (`callerOrigins: ["*"]`, public demo facts only).
- The `request_booking` write (`callerOrigins` lists exact caller origins): a window
  opens **on this site** where the visitor checks the priced stay and types their own
  name, email, phone, arrival and requests. The calling chat gets back only the stay
  and the total. The confirmation code travels back as private `sly_data` (`stay_code`),
  which no model reads; the visitor's chat shows it privately.

## Layout

- `atauro_guesthouse.hocon`: the agent network's source — `guesthouse_assistant`
  (front) and `guesthouse_bookings` (owns booking/cancellation), built with
  `build_network.mjs`.
- `atauro_guesthouse.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html`,
  `bridge/agent-manifest.json`: generated — never hand-edited. Rebuild after changing
  the HOCON or the manifest:

  ```powershell
  node ..\..\reference\agentic-web\skills\agentify-website\scripts\build_network.mjs atauro_guesthouse.hocon --manifest agent-manifest.json
  ```

- `site.js`, `site-actions.js`: the page's boot and the website actions the agents call.
- `bridge/`: `bridge-actions.js` (shared reads), `booking-window.js` (the shared
  booking-inquiry write), `saved-stays.js` (bridge bookings kept in localStorage).
- `js/`: room data, pricing, stay rules, the reservation book and the page controller.
- `tests/`: `node --test "tests/*.test.mjs"` — runs the whole site against stub DOM/model.
- `runtime/`: the official Open Agentic Web browser runtime, copied unchanged.
