# Lineage Plugin

Connects [Antigravity](https://antigravity.google) and Claude Code to [Lineage](https://lineage.dog) at [https://mcp.lineage.dog](https://mcp.lineage.dog): a public collection of dog family records gathered from registries, breeders, and breed clubs, with a cited source on every claim.

Public lookups work out of the box with no API key or login. Signing in through OAuth unlocks family-wide health lenses, your claimed dogs, animal and kennel shortlists, saved trial pairings and common-ancestor checks, record edits and suggestions, and kennel or breed-editor tools.

## Install

### Antigravity

Once listed in the Antigravity Marketplace, open **Customizations > Marketplace**, search for **Lineage**, and click **Add**, or install from the terminal:

```bash
agy plugin install lineage@antigravity-plugins-partners
```

You can also install directly from GitHub at any time:

```bash
agy plugin install https://github.com/rheos/lineage-plugin
```

### Claude Code

In Claude Code, run:

```text
/plugin marketplace add rheos/lineage-plugin
/plugin install lineage@lineage
```

Or from a terminal:

```bash
claude plugin marketplace add rheos/lineage-plugin
claude plugin install lineage@lineage
```

## What is included

- **MCP server (`https://mcp.lineage.dog`)**: Stateless Streamable HTTP connection (`mcp_config.json` for Antigravity, `.mcp.json` for Claude Code).
- **Skill (`skills/lineage/SKILL.md`)**: Guides the agent through `guide_get` topics (including `editing_records`), multi-breed `breed` lookups, ID lookup before queries, source and certainty citations, offspring and family health-report rules, owner-privacy protections, and write confirmations.

## Public and signed-in tools

- **Public read-only tools (no sign-in needed)**: `guide_get`, `animals_find`, `kennels_find`, `animal_get_pedigree`, `animals_relate`, `animal_list_offspring_health_reports`, and `litters_list_recent` (including ranking recent litters by `expected_share` to a specific dog, and passing optional `breed` slugs for specific breed collections).
- **Signed-in tools (OAuth via `https://lineage.dog/connect`)**:
  - **Family health**: `animal_get_family_health` across an animal's accepted pedigree and relatives.
  - **Account & saved lists**: `my_animals_list`, `animal_claim`, `shortlist_list/add/remove`, `kennel_shortlist_list/add/remove`, `pairings_list/add/remove`, `relations_list/add/remove`, `titles_list`.
  - **Edits & suggestions**: `animal_edit_status`, `animal_edit`, `animal_suggest`, `edit_withdraw`, plus `edits_waiting_list` and `edit_decide` for breed editors and admins.
  - **Kennels**: `my_kennels_list`, `animal_link_kennel`, `litter_add`, `litter_member_add`, `litter_members_list`.
  - **Breed editors & admins**: sourced animal and kennel additions (`animal_add`, `animals_add`, `kennel_add`), updates, reviews, and contributions according to your Lineage account permissions.

## Starter prompts

- "Find a dog on Lineage and show a 4-generation pedigree with sources"
- "Check how two dogs on Lineage are related and list their shared ancestors"
- "Rank recent litters on Lineage by expected genetic share to a specific dog"

## Development and checks

```bash
npm test
npm run check
claude plugin validate . --strict
claude plugin validate .claude-plugin/plugin.json --strict
```

## License

MIT. See [LICENSE](./LICENSE).
