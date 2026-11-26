# @unmap/geocoding

Typed client for the [unmap](https://unmap.dev) geocoding API: full-text search, type-ahead
autocomplete, category search, and reverse lookup over Canadian addresses and places, with
English, French, and Indigenous-language names on the same record, plus US addresses and POIs in
ten metros and US place names nationwide. No map dependency; works in
Node and the browser.

```bash
npm i @unmap/geocoding
```

```ts
import { Geocoder } from '@unmap/geocoding'

const geocoder = new Geocoder({ key: 'um_live_...' })

await geocoder.search('Château Frontenac', { lang: 'fr', limit: 5 })
await geocoder.autocomplete('rue sainte-cath', { lang: 'fr' })
await geocoder.nearby('pharmacy', { near: [-114.07, 51.05], radius: 2000 })
await geocoder.reverse(-68.517, 63.749)
await geocoder.identify({ at: [-114.07, 51.05] })
await geocoder.queryLayer({ layer: 'municipalities', bbox: [-114.3, 50.9, -113.8, 51.2] })

// The US: ask for it, or send a point there
await geocoder.search('Space Needle', { country: 'US' })
await geocoder.reverse(-122.3493, 47.6205)
```

Every method resolves to a `GeocodeResult[]`: `id`, `name`, `layer`, `lng`, `lat`, plus `score`
(search and autocomplete), `distance` in metres and `category` (nearby), `names` when the record
carries language-keyed labels, and a structured `address` when one exists.

The legal-land, energy and parcel exports (`parseLegalLand`, `looksLikeLegalLand`,
`parseEnergyQuery`, `ENERGY_SEARCH_LAYERS`, `parseParcel` and their types, the `legal_land`,
`well`, `facility` and `parcel` layers, and the `survey.*` and `energy.*` identify ids) are
deprecated and will be removed in the next release: the API stopped serving them on
2026-11-24.

`search` and `autocomplete` take `{ limit, lang, bbox, signal }`; `nearby` takes exactly one of
`near: [lng, lat]` or `bbox`, plus `{ radius, limit, lang, signal }`; `reverse` takes
`{ lang, signal }`; `identify` takes `{ at: [lng, lat], layers?, geometry?, signal }` and
returns `{ at, results }` (default layer `municipalities`; empty until
`municipalities.copy` is baked into the Land image).
`queryLayer` takes `{ layer, bbox, limit?, geometry?, signal }` and returns
`{ layer, bbox, results }` (`GET /data/query`; tile-only catalog ids are a 501).
The SDK name is `unmap.data.query`.
`category` accepts taxonomy ids (`health.pharmacy`) or plain English or French words
(`pharmacy`, `pharmacie`), one at a time or up to eight as an array. A non-2xx response
throws a `GeocoderError` carrying the HTTP `status` and, when the body has one, `code`.
Every method takes `country`: `'CA'`, `'US'`, or a list such as `['CA', 'US']` (`structured` takes
one code). Omitted, it is
Canada, unless the request's point (`focus` on search, autocomplete and structured; `near` on
reverse and nearby) is in the US, which makes it a US request; a border point stays Canadian. US
street addresses and POIs cover ten metros (Los Angeles, New York, Miami, SF Bay Area, Seattle,
Washington DC, Austin, Boston, Denver, Chicago); elsewhere in the US a query mostly resolves to its
city. `'MX'` is in the type but not released, and rejects with status `422` and code
`outside_coverage`. A coordinate outside Canada and the US on `nearby` or `reverse` is the same
`422`.
`structured` reads `region` and `postalcode` in that country's rules, so `region: 'CA'` is
California under `country: 'US'`.
A longitude or latitude outside WGS84, including a bbox corner, is status `400` and code
`bad_request`. A text search with no match is an empty list.

Parameters, defaults, the category list, and error bodies are documented at
[unmap.dev/docs/apis/geocoding](https://unmap.dev/docs/apis/geocoding).
