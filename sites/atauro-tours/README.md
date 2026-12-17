# Atauro Reef Tours, agentified

The Atauro Reef Tours website with an assistant built into the page — a fictional demo
tour company on Atauro Island, Timor-Leste, built for TL AgentConnect. **All trips,
prices, policies and reservations on this site are fictional demo data. Nothing here
reserves a real place on a real boat.**

The assistant answers questions about the trips, times and prices, fills the basket,
reserves trips and cancels a reservation. Other agent sites — TL AgentConnect for one —
can call this site through its network, after the visitor agrees on a consent card.

## Run it

From this folder:

```powershell
node ..\..\reference\agentic-web\skills\agentify-website\scripts\serve_site.mjs . --host ::1 --port 8083
```

Then open http://[::1]:8083/ . In the TL AgentConnect local setup the three sites run on
three different loopback hostnames so the runtime keeps their BYOK keys apart:

```powershell
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/tl-agentconnect    --port 8080 --open-as 127.0.0.1
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-guesthouse  --port 8081 --open-as localhost
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-tours       --host ::1 --port 8083
```

To use the assistant, open the AI model settings (the gear in the chat), paste an
OpenAI-compatible key or connect Otari, and ask e.g. *"What could 2 adults do next
Saturday, and what would it cost?"* The model runs on the visitor's key; the site never
sees it.

## As a partner site

Another agent site calls this network at its network URL,
`http://[::1]:8083/atauro_tours` locally — the site base (where `agent-manifest.json`
lives) plus the network name. The caller's browser fetches the manifest, the resolved
network (`atauro_tours.network.json`) and `links.json`, shows the visitor a consent
card, then runs this network's agents **in the caller's browser on the caller's model
and key**. This site's agents never see the key.

What it shares, through `bridge/bridge-actions.js`:

- Reads — `get_tours_state`, `get_good_to_know`, `find_departures` — run in a hidden
  frame on this origin (`callerOrigins: ["*"]`, public demo facts only).
- The `book_departure` and `cancel_tour_booking` writes (`callerOrigins` lists exact
  caller origins): a window opens **on this site** where the visitor confirms and types
  their own name, email and phone. The calling chat gets back only the trips and the
  total. The reservation code travels back as private `sly_data` (`tour_code`), which no
  model reads; the visitor's chat shows it privately.

## Layout

- `atauro_tours.hocon`: the agent network's source — `tours_assistant` (front),
  `tours_basket` (basket + reserve) and `tours_reservations` (cancel), built with
  `build_network.mjs`.
- `atauro_tours.network.json`, `agent-mcp.json`, `.well-known/`, `bridge/action-bridge.html`,
  `bridge/agent-manifest.json`: generated — never hand-edited. Rebuild after changing
  the HOCON or the manifest:

  ```powershell
  node ..\..\reference\agentic-web\skills\agentify-website\scripts\build_network.mjs atauro_tours.hocon --manifest agent-manifest.json
  ```

- `site.js`, `site-actions.js`: the page's boot and the website actions the agents call.
- `bridge/`: `bridge-actions.js` (shared reads), `booking-window.js` and
  `cancel-window.js` (the shared writes), `saved-trips.js` (bridge reservations kept in
  localStorage).
- `js/`: trip data, fares, trip rules, the trip book, the basket and the page controller.
- `tests/`: `node --test "tests/*.test.mjs"` — runs the whole site against stub DOM/model.
- `runtime/`: the official Open Agentic Web browser runtime, copied unchanged.
