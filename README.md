# TL AgentConnect — Open Network of Local Services

An interoperable network of independent local service providers across Timor-Leste's
municipalities, for the Cognizant Open Agentic Web Challenge, built on the official
[Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) browser runtime.

Three static sites, each with its own agent network that runs **in the visitor's
browser**. The main site's concierge answers for every municipality and service
category — accommodation, tours and guides, transport, food, activities and more —
and asks partner sites' agents after a consent card, then combines their replies
into one trip proposal. Everything is clearly labeled fictional demo data: no real
providers, availability or bookings.

```
sites/
├── tl-agentconnect/    Main portal + concierge (tl_travel_concierge, itinerary_builder)
├── atauro-guesthouse/  Beloi Beach Guesthouse, demo accommodation partner (Atauro)
└── atauro-tours/       Atauro Reef Tours, demo activities partner (Atauro)
reference/agentic-web/  Official repo clone (dev tools only, not deployed)
CHECKLIST.md            Competition requirement tracker
```

## The user scenario

> "I want to visit Atauro Island for 2 days. Find accommodation and snorkeling
> activities under $200."

Atauro is one demonstration scenario of the national network. The concierge reads
this page's guide (one destination per municipality, plus the service-category
taxonomy), picks the partners whose **municipality and categories match**, shows a
consent card per partner, runs each partner's network locally on the visitor's
key/router, merges quotes, and builds the itinerary. Booking inquiries open in the
partner's own window — personal details never pass through the chat.

## Adding a partner site

The network is designed for nationwide growth. A new independent provider joins by:

1. Building its own site bundle like `sites/atauro-*` (manifest, HOCON, bridge,
   runtime copy) on its own origin.
2. One row in `sites/tl-agentconnect/js/destination-data.js` `PARTNERS` — its
   municipality and service `categories` drive the concierge's routing.
3. Three entries in `sites/tl-agentconnect/`: the network URL in the concierge's
   `tools` and `link_labels` in `tl_agentconnect.hocon`, and its origin in
   `agent-manifest.json` `allowed_peers` (closed peer policy).
4. Rebuild: `build_network.mjs tl_agentconnect.hocon --manifest agent-manifest.json`.

No instruction or routing-logic changes are needed.

## Run locally (three loopback hosts, PowerShell)

Three terminals from the repo root — each site on a different host name, because the
runtime mirrors BYOK keys per host:

```powershell
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/tl-agentconnect   --port 8080 --open-as 127.0.0.1
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-guesthouse --port 8081 --open-as localhost
node reference/agentic-web/skills/agentify-website/scripts/serve_site.mjs sites/atauro-tours      --host ::1 --port 8083
```

Then open http://127.0.0.1:8080/ and add an Otari (or OpenRouter/OpenAI) key under
"⚙ AI model settings".

## Build, check, test

```powershell
# Rebuild + validate a network after editing its .hocon or manifest:
node reference/agentic-web/skills/agentify-website/scripts/build_network.mjs `
  sites/<site>/<network>.hocon --manifest sites/<site>/agent-manifest.json --check

# Node tests (no LLM calls):
node --test "sites/atauro-guesthouse/tests/*.test.mjs"   # 36 tests
node --test "sites/atauro-tours/tests/*.test.mjs"        # 59 tests
node --test "sites/tl-agentconnect/tests/*.test.mjs"     # 12 tests

# Partner reachability, as the main site's origin sees it:
node reference/agentic-web/skills/agentify-website/scripts/check_partner.mjs `
  http://localhost:8081/atauro_guesthouse --origin http://127.0.0.1:8080

# Official conformance check (same script the judges run; needs Chrome):
node reference/agentic-web/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site
```

## Deploy

Each `sites/*` folder is a self-contained static bundle. Deploy the three folders to
three Netlify sites; each already has `_headers` with the required CORS and CSP
rules. Before deploying, swap the loopback partner URLs for the real `https://`
network URLs (see CHECKLIST.md) and rebuild.
