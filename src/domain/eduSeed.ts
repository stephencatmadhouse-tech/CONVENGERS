/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Educational content topics for Episodes 1–24 — from the November 27, 2026 meeting notes.
 * Text is kept as written in the notes; nothing is added. These are DEFAULTS: they are shown
 * until the production team edits an episode (edits are stored per episode and take precedence).
 *
 * `suggested` classification and construction links are starting points only — production
 * administrators confirm or change them after review.
 */

export interface EduSeed {
  title: string;
  format: 'standalone' | 'standard';
  topicStatus: 'Pending' | 'For Confirmation' | 'Proposed' | 'For Clarification';
  /** Bullet points exactly as recorded. */
  points: string[];
  /** Items the notes say still need confirming / clarifying / selecting. */
  clarifications: string[];
  references: string[];
  suggestedClass: 'time' | 'flexible';
  /** Suggested links to existing construction register activities (IDs), and why the timing matters. */
  dependency?: { activityIds: string[]; capture: string; siteCondition: string; alert: string };
  /** People named in the notes (not assignments). */
  mentions?: string;
  /** Potential technical resource person named in the notes. */
  techSuggested?: string;
  note?: string;
}

export const EDU_SEED: Record<number, EduSeed> = {
  1: {
    title: 'Standalone',
    format: 'standalone',
    topicStatus: 'For Confirmation',
    points: ['Format: Independent episode.', 'Topic and production details: For confirmation.'],
    clarifications: ['Topic and production details: For confirmation.'],
    references: [],
    suggestedClass: 'flexible',
  },
  2: {
    title: 'Vlog Introduction',
    format: 'standard',
    topicStatus: 'Pending',
    points: ['Vlog introduction.', 'Main topic has not yet been determined.', 'Requires topic confirmation.'],
    clarifications: ['Main topic has not yet been determined.', 'Requires topic confirmation.'],
    references: [],
    suggestedClass: 'flexible',
  },
  3: {
    title: 'Survey, Soil Testing & Layout',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: [
      'Survey to determine property boundaries.',
      'Potential relatable construction jokes.',
      'Soil testing with Ar. Dax and MJ.',
      'Explain how the open layout was developed.',
      'Clarify the references to SWS and elevation.',
      'Confirm the note regarding soil testing for structures with two floors or more.',
      'Multiple topics are available; select the main educational focus for the 90-second segment.',
    ],
    clarifications: [
      'Clarify the references to SWS and elevation.',
      'Confirm the note regarding soil testing for structures with two floors or more.',
      'Multiple topics are available; select the main educational focus for the 90-second segment.',
    ],
    references: [],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_gf_s_0', 'SC-sc_gf_s_1'],
      capture: 'Film the survey, soil testing and layout work on site.',
      siteCondition: 'Survey, soil testing and layout taking place on site',
      alert: 'Schedule filming while the survey and layout work is visible on site.',
    },
    mentions: 'Ar. Dax and MJ (soil testing)',
  },
  4: {
    title: 'Setbacks',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Why are setbacks necessary?', 'Building Code requirements.', 'Natural ventilation.', 'Natural lighting.', 'Fire safety considerations.', 'Technical requirements must undergo review before scripting.'],
    clarifications: ['Technical requirements must undergo review before scripting.'],
    references: [],
    suggestedClass: 'flexible',
  },
  5: {
    title: 'Footing & Excavation',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: [
      'Types of footing.',
      'Excavation conditions: wet soil and possible collapse.',
      'Sloping, shoring, and shielding.',
      'Confirm technical terminology and correct episode assignment.',
      'Note: Mark expressed reservations about proceeding with this topic for the film segment.',
      'Select one primary educational focus.',
    ],
    clarifications: ['Confirm technical terminology and correct episode assignment.', 'Mark expressed reservations about proceeding with this topic for the film segment.', 'Select one primary educational focus.'],
    references: [],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_gf_s_2', 'SC-sc_gf_s_3'],
      capture: 'Film actual excavation and footing preparation.',
      siteCondition: 'Open excavation and footing preparation',
      alert: 'Schedule filming before the excavation is backfilled or the required site condition disappears.',
    },
    mentions: 'Mark',
  },
  6: {
    title: 'Rebar',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Rebar specifications and sizes.', 'Welding and bending.', 'Color coding.', 'Correct sequence of material procurement and construction.', 'Confirm technical specifications and explanations.'],
    clarifications: ['Confirm technical specifications and explanations.'],
    references: ['https://www.facebook.com/share/r/1Ka5uiToEp/', 'https://www.facebook.com/share/r/1EBav5aysc/'],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_gf_s_13', 'SC-sc_3f_s_2'],
      capture: 'Film rebar placement and demonstrate relevant details.',
      siteCondition: 'Exposed rebar before concrete pouring',
      alert: 'Coordinate filming before concrete pouring.',
    },
  },
  7: {
    title: 'Toolbox Meeting',
    format: 'standard',
    topicStatus: 'Proposed',
    points: ['Construction site briefing.', 'Assignment of responsibilities.', 'Checking tools and equipment.', 'Safety awareness and team coordination.'],
    clarifications: [],
    references: ['https://www.facebook.com/share/v/1at6A5hUBn/?mibextid=wwXIfr'],
    suggestedClass: 'time',
    dependency: {
      activityIds: [],
      capture: 'Film an actual construction site briefing.',
      siteCondition: 'A working day with the construction crew on site',
      alert: 'Coordinate with the site team for a working day with an on-site briefing.',
    },
  },
  8: {
    title: 'Tipid sa Oras at Labor',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Main concept: "The best way to tipid is time."', 'Longer project duration can increase labor costs.', 'CHB versus AAC comparison.', 'Clarify the initial cost comparison.', 'Select one main educational focus for 90 seconds.'],
    clarifications: ['Clarify the initial cost comparison.', 'Select one main educational focus for 90 seconds.'],
    references: ['https://www.facebook.com/share/r/1A3UouxQEa/', 'https://www.facebook.com/reel/1423018508769107'],
    suggestedClass: 'flexible',
  },
  9: {
    title: 'Steel vs. Concrete',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Compare steel and concrete construction.', 'MJ as potential technical resource person.', 'Clarify the statement regarding the absence of columns in steel construction before scripting.'],
    clarifications: ['Clarify the statement regarding the absence of columns in steel construction before scripting.'],
    references: [],
    suggestedClass: 'flexible',
    techSuggested: 'MJ (potential)',
  },
  10: {
    title: 'Homework',
    format: 'standard',
    topicStatus: 'Pending',
    points: ['Topic to be determined.', 'Requires additional discussion.'],
    clarifications: ['Topic to be determined.', 'Requires additional discussion.'],
    references: [],
    suggestedClass: 'flexible',
  },
  11: {
    title: 'Homework',
    format: 'standard',
    topicStatus: 'Pending',
    points: ['Topic to be determined.', 'Existing reference video requires review.'],
    clarifications: ['Topic to be determined.', 'Existing reference video requires review.'],
    references: ['https://www.facebook.com/share/r/1EBu7xEpuJ/'],
    suggestedClass: 'flexible',
  },
  12: {
    title: 'Proper CR Layout',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Correct bathroom layout.', 'No specific issue or example identified yet.', 'Requires technical topic development.'],
    clarifications: ['No specific issue or example identified yet.', 'Requires technical topic development.'],
    references: [],
    suggestedClass: 'flexible',
  },
  13: {
    title: 'Electrical Colors',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Wire color identification.', 'Explain the purpose of different wire colors.', 'Confirm applicable electrical standards and color mapping before scripting.'],
    clarifications: ['Confirm applicable electrical standards and color mapping before scripting.'],
    references: ['https://www.facebook.com/share/r/1E1gqsE5SB/', 'https://www.facebook.com/reel/2365427413981471'],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_2f_f_11', 'SC-sc_gf_f_20'],
      capture: 'Film the actual wiring while the wire colors are visible.',
      siteCondition: 'Exposed wiring before walls and ceilings are closed',
      alert: 'Coordinate filming before the wiring is covered.',
    },
  },
  14: {
    title: 'Crowd Checking',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Vlog-type content.', "Gila's homework.", 'Clarify the intended meaning and actual activity referred to as crowd checking.'],
    clarifications: ['Clarify the intended meaning and actual activity referred to as crowd checking.'],
    references: ['https://www.facebook.com/share/r/1CioyFzw1U/'],
    suggestedClass: 'flexible',
    mentions: 'Gila',
  },
  15: {
    title: 'Color & Paint Finish',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Gila as potential presenter.', 'Why was a particular color selected?', 'Color trivia and color theory.', 'Glossy, matte, and semi-gloss finishes.', 'Choose either color selection or paint finishes as the main 90-second topic.'],
    clarifications: ['Choose either color selection or paint finishes as the main 90-second topic.'],
    references: [],
    suggestedClass: 'flexible',
    mentions: 'Gila (potential presenter)',
  },
  16: {
    title: 'Tiles',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Proposed tile torture test.', 'Demonstration concept: tiles that do not easily break.', 'Confirm tile type, testing method, and claims before production.'],
    clarifications: ['Confirm tile type, testing method, and claims before production.'],
    references: ['https://www.facebook.com/share/r/1A8rbESBib/'],
    suggestedClass: 'flexible',
  },
  17: {
    title: 'MDF vs. PVC vs. Melamine',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: [
      'Compare board materials used for furniture and interior applications.',
      'MDF: durability and water resistance.',
      'PVC: durability, weight, and water resistance.',
      'Melamine: accessibility and relevant limitations.',
      'Verify all material claims.',
      'Focus on relevant comparison points that fit within 90 seconds.',
    ],
    clarifications: ['Verify all material claims.', 'Focus on relevant comparison points that fit within 90 seconds.'],
    references: [],
    suggestedClass: 'flexible',
  },
  18: {
    title: 'Mock-Up Rooms',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Gila as potential presenter.', 'Identify which room will be featured.', 'Determine the intended demonstration or explanation.'],
    clarifications: ['Identify which room will be featured.', 'Determine the intended demonstration or explanation.'],
    references: [],
    suggestedClass: 'flexible',
    mentions: 'Gila (potential presenter)',
  },
  19: {
    title: 'Mark Inspection',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Proposed material inspection or testing.', 'Clarify the Kapak marble test reference.', 'Confirm material being tested and what the inspection evaluates.'],
    clarifications: ['Clarify the Kapak marble test reference.', 'Confirm material being tested and what the inspection evaluates.'],
    references: ['https://youtube.com/shorts/vMa6EkINpAM?si=tS7kSXqPskglC4_K', 'https://www.facebook.com/reel/1553857289746573'],
    suggestedClass: 'time',
    dependency: {
      activityIds: [],
      capture: 'Film the material inspection or test on site.',
      siteCondition: 'Material to be inspected available on site',
      alert: 'Confirm the material and schedule the inspection while it is on site.',
    },
    mentions: 'Mark',
  },
  20: {
    title: 'Plumbing with Sean',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Piping systems.', 'Pipe color identification.', 'PPR versus PVC.', 'Potential water damage.', 'Alternative topic: swimming pool.', 'Select one main topic before scripting.'],
    clarifications: ['Select one main topic before scripting.'],
    references: [],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_2f_f_10', 'SC-sc_gf_f_19'],
      capture: 'Film actual piping installation.',
      siteCondition: 'Exposed piping before concealment',
      alert: 'Coordinate before concealment or covering of pipes.',
    },
    mentions: 'Sean',
  },
  21: {
    title: 'Updated House Tour',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Updated house tour.', 'Highlight actual construction progress.', 'Identify the construction details to feature.'],
    clarifications: ['Identify the construction details to feature.'],
    references: [],
    suggestedClass: 'time',
    dependency: {
      activityIds: [],
      capture: 'Film the house tour showing actual construction progress.',
      siteCondition: 'The construction details to feature are visible on site',
      alert: 'Identify the construction details to feature and film them while they are visible.',
    },
  },
  22: {
    title: 'Roof Leak Test',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Roofing leak test.', 'Confirm demonstration requirements.', 'Coordinate with Ser Jos and Conrad to avoid overlap with their roofing content.'],
    clarifications: ['Confirm demonstration requirements.', 'Coordinate with Ser Jos and Conrad to avoid overlap with their roofing content.'],
    references: [],
    suggestedClass: 'time',
    dependency: {
      activityIds: ['SC-sc_3f_s_6', 'SC-sc_3f_s_7'],
      capture: 'Film the roofing leak test.',
      siteCondition: 'Roofing installed and ready for a leak test',
      alert: 'Coordinate the leak test with the roofing schedule.',
    },
    mentions: 'Ser Jos and Conrad',
  },
  23: {
    title: 'Turnover Checklist',
    format: 'standard',
    topicStatus: 'For Clarification',
    points: ['Client-oriented turnover checklist.', 'Determine if the property is livable and ready for turnover.', 'An inspector was mentioned.', 'Confirm inspector assignment and inspection criteria.'],
    clarifications: ['Confirm inspector assignment and inspection criteria.'],
    references: [],
    suggestedClass: 'flexible',
  },
  24: {
    title: 'Standalone',
    format: 'standalone',
    topicStatus: 'For Confirmation',
    points: ['Format: Independent final episode.', 'Topic and production details: For confirmation.'],
    clarifications: ['Topic and production details: For confirmation.'],
    references: [],
    suggestedClass: 'flexible',
  },
};

export const EDU_MEETING = 'November 27, 2026 meeting notes';
