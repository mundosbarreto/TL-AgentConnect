# TL AgentConnect — Competition Checklist

Cognizant Open Agentic Web Challenge. **TL AgentConnect — Open Network of Local
Services**: a national platform connecting independent local service providers
(accommodation, tours and guides, transport, food, activities, other) across all of
Timor-Leste's municipalities. Three independent static sites whose agents talk to
each other through the official browser runtime. All data is fictional demo data;
nothing is booked, paid or sent to a real provider. Atauro is one demo scenario, not
the scope.

## Stage 1 conformance (`conformance/check_site.mjs --local-site`)

| Rule | tl-agentconnect | atauro-guesthouse | atauro-tours |
|---|---|---|---|
| S1 manifest published | PASS | PASS | PASS |
| S2 HTTPS | WARN (http local; https on Netlify) | WARN | WARN |
| M1–M5 manifest, CORS, networks, router, peer_policy | PASS | PASS | PASS |
| L1 links.json public | PASS | PASS | PASS |
| N1–N4 network public, CORS, parses, resolved data | PASS | PASS | PASS |
| N5–N8 ≥2 agents, front_man, instructions, resolvable tools | PASS | PASS | PASS |
| N9 partner URLs end in network name | PASS | PASS | PASS |
| N10 grounded capability (website_* actions) | PASS | PASS | PASS |
| N11 sly_data rules name explicit fields | PASS | PASS | PASS |
| N12 no undeclared coded tools | PASS | PASS | PASS |
| F1 no secrets in published files | PASS | PASS | PASS |
| P1 page runs network in-browser | PASS | PASS | PASS |
| P3 agent calls grounded capability | PASS | PASS | PASS |
| P4 asks before irreversible action; nothing after "No" | PASS | PASS | PASS |
| P5 consent card before partner contact; nothing after decline | PASS | PASS | PASS |
| P6 visitor key only reaches the model router | PASS | PASS | PASS |
| P2 real model request | needs `CONFORMANCE_OTARI_API_KEY` | same | same |

## Node test suites

| Suite | Result |
|---|---|
| `sites/atauro-guesthouse/tests/` | 36/36 |
| `sites/atauro-tours/tests/` | 59/59 |
| `sites/tl-agentconnect/tests/` | 12/12 |

## Interoperability (`scripts/check_partner.mjs`)

- `http://localhost:8081/atauro_guesthouse` callable from `http://127.0.0.1:8080` — OK
- `http://[::1]:8083/atauro_tours` callable from `http://127.0.0.1:8080` — OK
- `http://127.0.0.1:8080/tl_agentconnect` callable from `http://localhost:8081` — OK

## Scope requirements (national network)

- [x] Destination guide covers every municipality (14 entries incl. Oecusse and Atauro)
- [x] Service categories are a data taxonomy (accommodation, tours-and-guides, transport, food, activities, other)
- [x] Partner routing is by municipality + categories from the guide read, not hardcoded destination names
- [x] New partner = 1 data row + URL/label/origin entries + rebuild; no redesign
- [x] Atauro kept as one demo scenario (2 live partners)

## Scenario requirements

- [x] Main agent contacts independent partner agents and combines replies
- [x] Consent card before every third-party contact ("Always allow" is per-host, session-scoped)
- [x] ≤4 partner calls per message, ≤1 per partner per message (runtime-enforced; tested)
- [x] Booking inquiries run in the partner's own window (`confirmsInWindow`); chat never takes names, emails, phones or card details
- [x] Private codes travel only via allowed `sly_data` fields (`stay_code`, `tour_code`)
- [x] Closed `peer_policy` with explicit `allowed_peers`
- [x] No invented availability/prices: agents ground on `website_*` tool results only
- [x] No REST substitute: partners load as peer networks and run in the caller's browser
- [x] Official runtime copied verbatim into each site (`sites/*/runtime/`)
- [x] All demo data labeled fictional; no real providers
- [x] Netlify `_headers` prepared (CORS on the six public files, CSP on sandbox-worker)

## Before deploying to Netlify

- [ ] Create 3 Netlify sites (distinct origins) and deploy each `sites/*` folder
- [ ] In `sites/tl-agentconnect/tl_agentconnect.hocon`: replace the two loopback partner
      URLs in `tools` and `link_labels` with the partners' `https://…` network URLs
- [ ] In `sites/tl-agentconnect/agent-manifest.json`: replace `allowed_peers` with the
      partners' `https://` origins
- [ ] Same swap inside `sites/atauro-tours/js/tour-data.js` and
      `sites/tl-agentconnect/js/destination-data.js` partner `siteUrl`/`networkUrl`
      fields (displayed links)
- [ ] Rebuild all three networks (`build_network.mjs … --check`)
- [ ] Re-run `check_site.mjs https://<each-site>/ --local-site` with
      `CONFORMANCE_OTARI_API_KEY` set
- [ ] Screenshots + <2 min demo video (Phase 7)
