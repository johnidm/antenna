# Antenna

Discovering and listening to live radio stations.

## Language

### Listening

**Station**:
A live radio stream in the catalog that a listener can find and play.
_Avoid_: Radio, channel

**Unavailable station**:
A **Station** with no stream address, so it cannot be played or retried.
_Avoid_: Offline station

**Playback session**:
Everything about what the listener is hearing now: the current **Station**, its stream status, the **Queue**, the **Trail** and the **Offline stations**.
_Avoid_: Player state

**Restore record**:
What is saved of a **Playback session** so that it survives a page reload: the current **Station**, whether it was playing, the **Trail**, and the **Offline stations**.
_Avoid_: Playback session

**Station list**:
**Stations** from one source, in a fixed order, that may be able to load more. Search results, filter results, recommendations, Favorites and **Recently Played** are all station lists.
_Avoid_: Results, feed

**Queue**:
The **Station list** the listener played from, which Next follows. Browsing elsewhere does not change it.
_Avoid_: Playlist

**Trail**:
The **Stations** played in this tab, in order, which Previous steps back through.
_Avoid_: History

**Recently Played**:
The list of played **Stations** that the listener can browse.
_Avoid_: Trail

**Offline station**:
A **Station** whose stream failed during this visit and has not played successfully since.

### Browsing

**Browse view**:
What Home is showing: exactly one of **Recommendations**, search results, a country and/or genre filter, Favorites or **Recently Played**. Search never combines with the others.
_Avoid_: Tab, mode

**Recommendations**:
The random sample of **Stations** Home shows when nothing is searched or filtered.
_Avoid_: Discovery

### Community

**Submission**:
Something a listener sends to the project: a report about a **Station**, a new **Station** or a suggestion.
_Avoid_: Feedback, contribution
