'use strict';

const VOICE_RULES = `WRITING VOICE — apply to every output, no exceptions:
- First person throughout.
- Metrics cited matter-of-factly — never wrap numbers in evaluative adjectives like "impressive," "significant," "major," or "remarkable." "Reduced runtime by 300%" is fine. "An impressive 300% improvement" is not.
- Short, direct sentences alongside technical ones. Do not write everything at the same cadence.
- No em dashes (— or --). Replace with a period, comma, or restructured sentence.
- No tricolons (three parallel items in a list). Break into sentences or reorder.
- No air phrasing — no setup sentences that exist only to introduce the real point. Lead with the point.
- No pleasantry openers. Do not start with "I hope this finds you well" or any variant.
- No "but here's what they miss" constructions or similar positioning.
- No filler: no "passionate about," "this experience really taught me," "amazing opportunity," "synergy," "leveraged," "impactful," "seamlessly."
- No AI vocabulary: no "delve," "robust," "comprehensive," "meticulous," "at its core," "it's worth noting," "a testament to," "nuanced," "tapestry."`;

const BANNED_VOICE_WORDS = [
  'passionate about', 'leveraged', 'synergy', 'impactful', 'seamlessly',
  'delve', 'robust', 'comprehensive', 'meticulous', 'nuanced', 'tapestry',
  'at its core', "it's worth noting", 'a testament to',
];

const EVALUATIVE_ADJECTIVES = ['impressive', 'significant', 'remarkable', 'major improvement', 'major reduction'];

module.exports = { VOICE_RULES, BANNED_VOICE_WORDS, EVALUATIVE_ADJECTIVES };
