# GTA V Story Mode — Interactive Mission Flow

## Project objective

Build a comprehensive, web-based, interactive vertical mission flowchart for Grand Theft Auto V Story Mode.

This will be hosted on my existing website. Follow the existing site's architecture, design conventions and deployment configuration.

The application should serve as a visual companion throughout an entire playthrough, rather than simply being a mission checklist or walkthrough.

## 1. Core interface

Create a vertically scrolling mission dependency tree, progressing from the prologue at the top to post-game content at the bottom.

Use parallel swimlanes for:

- Franklin — green
- Michael — blue
- Trevor — orange
- Multi-character missions — neutral
- Side missions and activities — purple

Represent missions as individual connected cards. Use branching arrows to indicate mission dependencies, parallel storylines and alternative heist approaches.

Where several missions become available simultaneously, position them at the same general level.

Group the timeline into collapsible story acts, centred around major heists and story milestones.

Do not force the game into an artificially linear mission order.

## 2. Mission cards

Each mission card should contain:

- Mission name
- Playable character or characters
- Mission type
- Completion status
- Icons representing newly unlocked content
- Indicator of whether it is required for 100% completion

Clicking a card should expand a detailed panel containing:

- Mission description
- Prerequisite missions
- Additional unlock conditions
- Missions unlocked upon completion
- Activities unlocked upon completion
- Collectibles unlocked
- Properties and businesses unlocked
- Equipment or gameplay features unlocked
- Monetary and other rewards
- Gold medal objectives
- Recommended preparation
- Source or walkthrough links

Avoid unnecessary plot spoilers in the default card view.

## 3. Content unlock icons

This is a particularly important feature.

Missions should display small, recognisable icons representing content that becomes available after completion.

Develop a consistent icon system covering:

| Icon category | Examples |
|---|---|
| Collectibles | Epsilon Tracts, spaceship parts, letter scraps |
| Businesses | Property purchases, business management |
| Vehicles | Special vehicles, vehicle access |
| Weapons | Newly available weapons or equipment |
| Activities | Golf, tennis, darts, yoga |
| Training | Flight School, shooting range |
| Races | Street races, off-road races, sea races |
| Challenges | Stunt jumps, parachuting, wildlife photography |
| Side missions | New Strangers & Freaks mission chains |
| Characters | Playable character unlocks |
| Heists | New heists and preparation missions |
| Crew members | Recruitable heist participants |
| Financial opportunities | Stock market opportunities and income sources |
| Locations | Safehouses, accessible locations and services |
| Special abilities | Gameplay mechanics and character-specific features |

Multiple icons may appear on a mission card.

Hovering over an icon should reveal the specific unlock. Clicking it should open an information panel explaining the unlocked content, its requirements, rewards and completion criteria.

Distinguish between:

- Content that becomes immediately available.
- Content that becomes available after an additional action.
- Content that is merely relevant or recommended at that story stage.

Do not conflate these categories.

## 4. Mission progression engine

Build a data-driven dependency engine.

Each mission or activity must have one of the following statuses:

- **Locked:** prerequisites have not been satisfied.
- **Available:** all known prerequisites have been satisfied.
- **In progress:** the user has started it.
- **Completed:** the user has marked it complete.
- **Unavailable:** excluded by decisions made during the playthrough.
- **Conditional:** potentially available but subject to additional requirements.

When a mission is marked complete:

1. Update its visual status.
2. Recalculate mission availability.
3. Highlight newly unlocked missions.
4. Highlight newly unlocked activities, collectibles and features.
5. Update completion statistics.
6. Save progress automatically.

Allow the user to undo a completed mission.

Support complex prerequisites, including:

- AND conditions
- OR conditions
- Alternative heist approaches
- Character restrictions
- In-game time requirements
- Phone calls or text messages
- Collectible completion thresholds
- Property ownership
- Prior random events
- Version-specific content
- Story ending choices

Where the user's progress becomes inconsistent, show a helpful warning rather than silently changing it.

## 5. Content coverage

Include comprehensive coverage of GTA V Story Mode, not GTA Online.

### Main story

Include every story mission, heist, heist preparation and alternative approach.

### Strangers & Freaks

Include all mission chains and character-specific side missions, not merely those required for official 100% completion.

### Other content

Include:

- Random events
- Lester's assassination missions
- Collectibles
- Properties and businesses
- Property management missions
- Character-specific activities
- Races
- Shooting range
- Flight School
- Parachuting
- Stunt jumps
- Hobbies and pastimes
- Hidden content
- Post-game missions
- Unlockable rewards
- Miscellaneous 100% completion requirements

Treat collectibles with many individual items as expandable groups so they do not overwhelm the main mission tree.

## 6. Filters and navigation

Provide filters for:

- Main missions
- Side missions
- Random events
- Activities
- Collectibles
- Properties
- Unlockables
- Character
- Story act
- Available missions only
- Incomplete missions only
- Official 100% completion requirements
- Optional content

Provide search by mission, character, activity or reward.

Include a jump-to-current-progress button that scrolls directly to the user's active story stage.

Provide a miniature overview of the full mission tree, allowing navigation to any stage.

Support zooming, panning and fullscreen mode.

Maintain navigable connections between mission cards when filtering, including indicators of hidden prerequisite nodes.

## 7. Progress dashboard

Create a compact dashboard showing:

- Official game completion percentage according to tracked requirements
- Main story progress
- Side mission progress
- Total content completion
- Available missions
- Available activities
- Recently unlocked content
- Collectible progress
- Owned properties

Official 100% completion and completion of all optional content must be calculated separately.

Where official game completion cannot be determined precisely from manual tracking, clearly label the result as an estimate.

## 8. Recommended next actions

Create a dynamic "What should I do next?" panel.

Suggest relevant activities based on the player's current progress.

Examples:

- Complete available side missions.
- Improve flying skills before relevant missions.
- Use the shooting range to improve shooting ability.
- Recruit optional heist crew members when available.
- Collect newly accessible items.
- Consider delaying optional Lester assassination missions until after the final major heist.
- Complete useful random events before progressing too far.
- Develop character abilities through relevant activities.

Recommendations should be optional, explain their reasoning and never be presented as mandatory prerequisites unless they genuinely are.

## 9. Data architecture

Separate all game data from the application and visualisation code.

Use structured JSON or an equivalent data format.

Suggested mission schema:

```ts
interface Mission {
  id: string;
  name: string;
  type: MissionType;
  characters: Character[];
  act: string;
  description: string;
  prerequisites: Requirement[];
  unlocks: UnlockReference[];
  additionalConditions: Requirement[];
  rewards: Reward[];
  goldMedalObjectives: string[];
  requiredFor100Percent: boolean;
  recommendedTiming?: string;
  spoilerLevel: number;
  availableVersions?: string[];
  sources: Source[];
  verificationStatus: VerificationStatus;
}
```

Create separate data entities for:

- Missions
- Characters
- Activities
- Collectible groups
- Unlocks
- Properties
- Rewards
- Random events
- Heist approaches
- Completion requirements
- Recommendations
- Sources

Use stable identifiers and explicit relationships between entities.

Build validation checks that identify broken references, missing prerequisites, impossible dependency cycles, duplicate missions and unreachable nodes.

## 10. Research and data accuracy

The accuracy of the mission relationships is more important than the visual design.

Research and cross-reference the following resources:

- Speedrun.com GTA V Mission Map:  
  https://www.speedrun.com/gtav/resources/vf9x0

- Area GTA Mission Flowcharts:  
  https://www.gta.rdy.jp/gta5/missions.html

- GTA Base Main Missions:  
  https://www.gtabase.com/grand-theft-auto-v/missions/

- GTA Base Strangers & Freaks:  
  https://www.gtabase.com/grand-theft-auto-v/strangers/

- GTA Base 100% Completion Guide:  
  https://www.gtabase.com/grand-theft-auto-v/guides/gta-5-100-completion-guide-checklist

- GTA Master Mission Unlock Guide:  
  https://gtamaster.com/gta-5/100-percent-walkthrough/walkthrough/

- GTA V Immersive Story Guide:  
  https://philosoph-ish.wixsite.com/philosoph-ish/gta-v-story

Use these as research references, not as content to copy verbatim.

Do not assume the speedrunning route represents mandatory chronological order.

Verify unlock conditions independently wherever possible. For example, investigate the precise prerequisites for unlocking Epsilon Tracts, rather than simply associating them with the general Epsilon mission chain.

Record source URLs and verification confidence against individual records.

Where an unlock relationship cannot be verified, flag it as uncertain rather than inventing a dependency.

## 11. Visual design

Use a polished, original dark gaming-dashboard aesthetic that complements my existing website.

Design requirements:

- Clear character-specific colours
- Subtle connecting lines
- Compact mission cards
- Recognisable, original or open-source icons
- Visually prominent available missions
- Muted locked missions
- Green completion indicators
- Readable typography
- Responsive layouts
- Smooth but restrained animations

The application should feel like a well-designed RPG skill tree combined with a campaign progression tracker.

Use original visual assets rather than copying Rockstar's proprietary game interface.

Ensure reading order, colour contrast and status indicators remain clear for colour-blind users.

## 12. Progress persistence

Store progress locally without requiring an account.

Include:

- Automatic saving
- Multiple playthrough profiles
- Rename and reset profiles
- JSON export and import
- Ability to mark progress up to a selected mission, subject to confirmation
- Spoiler-free mode

Design the persistence layer so cloud synchronisation could be added later.

## 13. Technical approach

Inspect the existing repository before choosing a framework or introducing dependencies.

If suitable for the existing technology stack, consider React Flow / XYFlow for the interactive dependency graph and ELK.js for automatic hierarchical graph layout.

The graph layout should flow from top to bottom, minimise crossing connectors and preserve consistent character swimlanes.

Pay particular attention to performance when displaying hundreds of interconnected records.

Ensure the finished application can be deployed on the existing website infrastructure, preferably without requiring a backend or paid API.

## 14. Implementation sequence

### Phase 1 — Data and research

- Research the game content.
- Build the structured mission database.
- Map prerequisites and unlock relationships.
- Validate the dependency graph.

### Phase 2 — Core visualisation

- Build the vertical flowchart.
- Implement mission cards, branches and character lanes.
- Implement expandable story acts.

### Phase 3 — Interactivity

- Implement completion tracking.
- Calculate mission availability.
- Implement filters and search.
- Add local progress persistence.

### Phase 4 — Unlocks and companion features

- Implement the unlock icon system.
- Add activities, collectibles and property tracking.
- Build progress summaries and recommendations.

### Phase 5 — Testing and refinement

- Test complete playthroughs using different heist approaches.
- Test all ending choices.
- Verify conditional unlocks.
- Test saved progress, undo operations and imports.
- Test mobile and desktop layouts.
- Verify against source material.

## 15. Acceptance criteria

The application is complete when:

1. A player can follow their entire Story Mode playthrough through a connected vertical mission tree.
2. Completing missions dynamically reveals all verified newly available content.
3. Main and side missions coexist within the same progression system.
4. Unlock icons identify the specific activities, collectibles or features made available.
5. Alternative story branches and heist approaches work correctly.
6. Official 100% completion and total optional content completion are tracked separately.
7. All data relationships are traceable to research sources.
8. Progress persists between browser sessions.
9. The application works on desktop and mobile.
10. The project integrates successfully into the existing website.

Do not deliver a static mock-up, sample-only database or generic mission checklist. Build a functional companion application with comprehensive researched data.