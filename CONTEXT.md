# RSS Watcher

A self-hosted web app that watches RSS/Atom feeds and sends matching new items to an ntfy server as push notifications.

## Language

**Feed**:
A configured source: a URL, its keywords, and its notification settings.
_Avoid_: Subscription, source, watch

**Item**:
A single post inside a feed.
_Avoid_: Post, entry, article

**Keyword**:
A case-insensitive text fragment; an item matches a feed when its text contains any of the feed's keywords. The keyword `*` matches every item. A feed with no keywords matches nothing.
_Avoid_: Filter, tag (tags are the ntfy header built from matched keywords)

**Seen**:
An item that has been recorded in history and will never notify again.
_Avoid_: Processed, checked, handled

**Check**:
One fetch of a feed on the schedule (or Check now), with its result: how many items were new, how many were sent, or the error. Consecutive Checks of a feed with the same result are shown as one line with a count.
_Avoid_: Poll, scan, run

**Baseline**:
The first successful fetch of a newly added feed, which marks every item seen without sending any notification.
_Avoid_: Initial sync, warm-up

**Topic**:
The ntfy destination a notification is published to. Each feed may name its own; otherwise the Default Topic is used.
_Avoid_: Channel, channel name

**Default Topic**:
The topic used by every feed that does not name its own.
_Avoid_: Global topic, fallback channel

**Effective Topic**:
The topic a feed's notifications will actually go to: its own topic if set, else the Default Topic.
_Avoid_: Resolved topic

**ntfy Credentials**:
The token, or username and password, the app uses to publish to a protected ntfy server.
_Avoid_: API key, login (login means signing in to this app)

**Access Mode**:
How this app's own web UI and API are protected: open (default), basic auth, or OIDC. Exactly one is active at a time.
_Avoid_: Auth type, security mode
