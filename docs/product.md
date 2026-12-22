# Prospector — Product

Prospector is a hybrid note-taking and documentation engine. It closes the gap between raw, unstructured
notes and polished technical documentation by treating knowledge capture as **extraction and refinement**:
collect atomic thoughts freely, then synthesise them into structured documents without losing where each
idea came from.

For how this is built, see [architecture.md](architecture.md).

| | |
| --- | --- |
| **Metaphor** | Dig through raw notes to find valuable insights (*nuggets*), then refine them into structured knowledge (*ingots*). |
| **Audience** | Knowledge workers, researchers, software engineers and writers working across interconnected technical domains. |
| **Value** | Messy atomic capture and clean, structured synthesis in one tool, with attribution preserved. |

## Information architecture: the mine

Content lives in a three-level hierarchy, with refined Ingots kept apart from it in the Vault.

| Level | Entity | Role | Example |
| --- | --- | --- | --- |
| 1 | **Shaft** (Mineshaft) | Top-level domain or workspace. | *Software Engineering* |
| 2 | **Vein** | Sub-topic within a Shaft. | *Database Schema* |
| 3 | **Nugget** | Atomic Markdown note: raw thoughts, meeting notes, snippets, references. Tagged. | *API rate-limiting policy* |

Veins are currently one level deep under a Shaft. Nested Veins are a candidate for later (see
[Roadmap](#roadmap)).

The **Vault** is a separate, flat collection outside the hierarchy. It holds **Ingots**: read-only
documents that combine several Nuggets from any Vein in one place (*Public Developer Docs*). An Ingot has
no text of its own and no parent Shaft or Vein.

## Smelting: Nuggets into Ingots

Smelting is Prospector's core differentiator: building an Ingot out of existing Nuggets without
copying or moving them.

1. **Select.** Pick Nuggets (later, individual heading blocks within them) from any Vein.
2. **Combine.** The new Ingot shows them together, in order, as live references. Editing a source
   Nugget updates every Ingot it is in.
3. **Arrange.** An Ingot is read only: you cannot type into it, but you can *resmelt* it to reorder, add or
   remove its sources. Its tags are the union of its sources' tags.

**Smelting by tag.** Filter by tags and select every match, then edit the selection before smelting. The Ingot
holds the Nuggets chosen then; Nuggets tagged later aren't added to it.

### Lifecycle and attribution rules

- **Nuggets are never consumed.** Smelting doesn't move or delete a Nugget; it stays in its Vein.
- **Nuggets are reusable.** One Nugget can be a source of any number of Ingots.
- **Attribution is visible.** A smelted Nugget lists its Ingots under **Used in**, linking back
  to each Ingot that uses it.

## MVP scope (v1.0)

Prospector v1.0 is a desktop app for one user, on Windows, macOS and Linux. Notes are stored locally.

| Pillar | Capabilities |
| --- | --- |
| **CRUD** | Create, read, update and delete Shafts, Veins, Nuggets and Ingots. |
| **Navigation** | Resizable tree sidebar, filters by item type (Nuggets vs Ingots), quick-jump search, breadcrumbs. |
| **Markdown editor** | Live preview, syntax-highlighted code blocks, task lists, heading anchors. |
| **Linking** | Markdown links between Nuggets by their URL, with `[[` autocomplete, plus a **Used in** panel showing the Nuggets that link to this one and the Ingots it is in. |
| **Search** | Fast (target: under 100 ms) full-text search across Shaft, Vein, Nugget and Ingot titles, Nugget content and tags, and Ingot descriptions. Results show where each lives; paths aren't searched. |
| **Smelting** | Select Nuggets into an Ingot in the Vault, resmelt to reorder its sources, with attribution on each Nugget. |

## Roadmap

Work is tracked as GitHub issues, grouped by the labels in brackets.

| Stage | Focus | Deliverables |
| --- | --- | --- |
| 1 | Data architecture (`data-arch`) | Domain types, `StorageRepository`, SQLite driver, REST API. |
| 2 | Hierarchy and navigation (`navigation`) | Layout shell, breadcrumbs, tree sidebar, CRUD dialogs for Shafts and Veins. |
| 3 | Editor and links (`editor`) | Markdown editor (done, PRSP-10), Nugget links with autocomplete and backlinks (done, PRSP-89). |
| 4 | Search (`search`) | Full-text search updated on every change, with quick jump (done, PRSP-90). |
| 5 | Smelting engine (`smelting`) | Multi-select flow, transclusion renderer, attribution on each Nugget (done, PRSP-88). |
| 6 | Desktop launch (`infra`) | Desktop installers, public releases, end-to-end tests. |

### Post-MVP backlog (`post-mvp`)

- **Mine map:** an interactive graph of hierarchy density, links and topic clusters.
- **Nested Veins:** Veins within Veins, for deeper topic trees.
