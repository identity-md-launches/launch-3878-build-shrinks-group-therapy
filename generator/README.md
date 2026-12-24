# SHRINKS generator

The art and metadata pipeline for **SHRINKS: Group Therapy - Shrink Wrapped Edition**: 1,000 unique
square comic portraits, drawn from a text seed, with ERC-721 metadata, a rarity report and
ready-to-pin IPFS archives.

It runs on Node.js 22 or newer and nothing else. There is no `npm install`: the only dependency, the
resvg WebAssembly renderer, is committed under `art/vendor/resvg/`, and no step touches the network.

```sh
node generator/shrinks.mjs preview                 # 12 portraits and a contact sheet, about 5 seconds
node generator/shrinks.mjs report                  # rarity tables and the rarest 20, as Markdown
node generator/shrinks.mjs release                 # the whole edition into edition/, about 4 minutes
```

Run these from the repository root. `node generator/shrinks.mjs` alone prints every option.

## Commands

| Command | Writes | Use it to |
| --- | --- | --- |
| `preview [--ids 1-12,500] [--out DIR]` | `svg/N.svg`, `images/N.png`, `contact-sheet.png`, `traits.json` in `edition-preview/` | Look at chosen tokens without waiting for all 1,000. The files are byte-for-byte what `release` produces for the same seed and IDs. Without `--ids` it picks one token per archetype. |
| `report [--top N] [--out FILE]` | Markdown to stdout or a file | Compare configured weights with observed counts and list the rarest portraits. [rarity-report.md](rarity-report.md) is this output for the bundled seed. |
| `ranks [--out FILE]` | JSON to stdout or a file | Get `{id, rank, score, archetype}` for all 1,000, for a gallery sort or a marketplace listing. |
| `release [--out DIR] [--preview]` | The full edition, described below, in `edition/` | Produce what gets pinned. `--preview` also refreshes the samples in `site/`. |

Every command takes `--seed "any text"`. The default is `SHRINKS / purple couch / vol.01`. The same
seed gives the same traits, the same SVG and PNG bytes and the same CIDs on any machine. `preview` and
`release` refuse to write into a directory that already exists, so two seeds never mix.

## What a release contains

| Under the output directory | Meaning |
| --- | --- |
| `svg/1.svg` to `svg/1000.svg` | Self-contained vector sources, one named `<g>` per layer |
| `images/1.png` to `images/1000.png` | 1024 × 1024 exports, plus `cover.png` and `banner.png` for the collection |
| `metadata/1.json` to `metadata/1000.json` | `name`, `description`, `image` and `attributes`, each with `trait_type`, `value` and `rarity` |
| `metadata/collection.json` | `name`, `description`, `image`, `banner_image` for `contractURI` |
| `contact-sheet.png` | One portrait from each of the twelve archetypes |
| `rarity.json` | Seed, weights, per-value counts and percentages, duplicate counters, both CIDs, `baseURI` and `contractURI` |
| `images.car`, `metadata.car` | The two directories as IPFS archives |

The `rarity` on an attribute is the percentage of the 1,000 that share the value: 7.4 means 74 portraits.

## How a portrait is built

Layers are composited back to front. Each is a group in the SVG with the `id` shown.

| Layer `id` | Trait | Options |
| --- | --- | --- |
| `background` | Background | 7 comic backdrops |
| `accent` | Accent | 5 comic marks |
| `couch` | Couch | 4 upholsteries of the purple tufted couch |
| `clothing` | Clothing, Colorway | 6 cuts in 6 colors |
| `character` | Archetype, Pose | The 12 Vol. 01 characters in 3 poses |
| `expression` | Expression | 4 expressions |
| `eyewear` | Eyewear | Bare eyes, 4 drawn frames, or the two signature frames |
| `signature` | Signature | Each archetype's headwear or held item |
| `speech` | Speech bubble, Balloon | Each archetype's subject in one of 3 balloon outlines |

The archetype is the character family. It fixes Character, Degen type, Signature and Speech bubble,
and Nonna Nonfungible and Bridge Boss Bea always wear their signature frames. Everything else is an
independent weighted draw.

| To change | Edit |
| --- | --- |
| The cast, trait values or rarity weights | [art/cast.mjs](../art/cast.mjs). Weights are relative integers. |
| Draw order, duplicate handling, metadata fields | [art/edition.mjs](../art/edition.mjs) |
| The drawings | [art/faces.mjs](../art/faces.mjs), [art/props.mjs](../art/props.mjs), [art/studio.mjs](../art/studio.mjs) |
| Token ranking and the report | [rarity.mjs](rarity.mjs) |

A new trait value needs both a weight and a drawing. After any change, run `node --test checks/*.test.mjs`
and then `release --preview` to adopt the new samples; the tests compare the committed samples and
[rarity-report.md](rarity-report.md) with what the code produces, so they fail until both are refreshed
(`node generator/shrinks.mjs report --out generator/rarity-report.md`).

### Determinism and uniqueness

- Draw `n` is the first 32 bits of `SHA-256(JSON.stringify([seed, n]))`, scaled onto the weight table.
  No `Math.random`, clock or machine state is involved.
- A token whose full trait set has already been issued is discarded and redrawn. The count of redraws
  is `retries` in `rarity.json`.
- While rendering, every SVG and every PNG is hashed. A repeated hash stops the release, so two trait
  sets that happened to look the same could not ship.
- `python3 checks/release.py edition` re-verifies a finished release independently: 1,000 distinct
  trait sets, SVGs and PNGs, every metadata link, every count, and both CARs block by block.

### Rarity score

`report` and `ranks` score a token as the sum of 1 / observed share over its independently drawn
traits. A 2.9% background adds 34.5, a 61.7% balloon adds 1.6. Linked traits are counted once through
the archetype. The score is a reading aid and is not written into the token metadata.

## Pin to IPFS

`release` builds the archives and computes their CIDs locally. [art/car.mjs](../art/car.mjs) writes
CARv1 files holding a flat UnixFS directory, one raw SHA-256 block per file, with a CIDv1 root. The
images are archived first so their root CID can be written into every `image` field, then the metadata
is archived. The result is two roots:

```sh
node -p "const r=require('./edition/rarity.json'); [r.imageCID, r.metadataCID, r.baseURI, r.contractURI]"
```

Pin **both**. Pinning the metadata does not pin the images it points to. Import each CAR so its root is
kept, either with a pinning provider's CAR upload or with a [Kubo](https://docs.ipfs.tech/install/command-line/) node:

```sh
ipfs dag import --pin-roots=true edition/images.car
ipfs dag import --pin-roots=true edition/metadata.car
```

Each import prints the root it pinned. It must equal `imageCID` and `metadataCID`. Uploading a CAR as an
ordinary file, or re-adding the folders with different chunking settings, gives different CIDs and
breaks the links inside the metadata. Then check a few files through a gateway you do not run:

```sh
META=$(node -p "require('./edition/rarity.json').metadataCID")
ipfs cat "/ipfs/$META/1.json" | cmp - edition/metadata/1.json
ipfs cat "/ipfs/$META/collection.json" | cmp - edition/metadata/collection.json
```

The contract's base URI is `baseURI` from `rarity.json` (`ipfs://<metadataCID>/`, trailing slash
included) and its contract URI is `contractURI`. The [project README](../README.md#pin-and-check-ipfs)
has the longer checklist and the owner commands. Nothing here pins, uploads or sends a transaction.
