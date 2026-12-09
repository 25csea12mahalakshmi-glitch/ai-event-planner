// Planning knowledge used in demo mode (no API key) and as hints for the
// live agents. Each template describes a typical budget split, run-of-show
// and preparation checklist for one kind of event.

const TEMPLATES = {
  'college-fest': {
    label: 'College fest',
    match: /fest|cultural|symposium|techfest|college|annual day|sports day/i,
    foodPerHeadINR: 150,
    budget: [
      ['Venue & stage setup', 18, 'Stage, seating, power backup'],
      ['Sound & lighting', 16, 'PA system, lights, DJ console'],
      ['Decoration & branding', 10, 'Banners, standees, entrance arch'],
      ['Prizes & certificates', 12, 'Trophies, cash prizes, certificates'],
      ['Marketing & printing', 7, 'Posters, social media boosts, passes'],
      ['Guests & judges', 8, 'Honorarium, travel, mementos'],
      ['Logistics & volunteers', 6, 'T-shirts, ID cards, transport'],
    ],
    schedule: [
      ['Venue setup & sound check', 90, 'Logistics team', 'setup'],
      ['Registration & welcome', 30, 'Registration desk'],
      ['Inauguration & lamp lighting', 30, 'Event coordinator'],
      ['Technical / cultural events – round 1', 120, 'Event heads'],
      ['Lunch break', 60, 'Food committee'],
      ['Main competitions & performances', 150, 'Event heads'],
      ['Tea & snacks', 20, 'Food committee'],
      ['Prize distribution & valedictory', 45, 'Event coordinator'],
      ['Cleanup & return of rentals', 45, 'Logistics team'],
    ],
    checklist: [
      ['Get permission from the principal / HOD', 30, 'Event coordinator', 'high', 'Approvals'],
      ['Book auditorium and grounds', 28, 'Event coordinator', 'high', 'Venue'],
      ['Finalise event list and rules', 25, 'Event heads', 'high', 'Programme'],
      ['Approach sponsors', 25, 'Sponsorship team', 'medium', 'Funding'],
      ['Open online registration', 21, 'Tech team', 'high', 'Registration'],
      ['Book sound, lights and DJ', 14, 'Logistics team', 'high', 'Vendors'],
      ['Confirm judges and chief guest', 14, 'Event coordinator', 'high', 'Guests'],
      ['Print posters, passes and certificates', 7, 'Design team', 'medium', 'Printing'],
      ['Order trophies and prizes', 7, 'Treasurer', 'medium', 'Purchases'],
      ['Confirm caterer and final headcount', 3, 'Food committee', 'high', 'Food'],
      ['Volunteer briefing and duty chart', 1, 'Event coordinator', 'high', 'Team'],
      ['Arrange first-aid kit and fire extinguishers', 1, 'Logistics team', 'high', 'Safety'],
      ['Settle vendor payments and collect bills', 0, 'Treasurer', 'medium', 'Finance'],
    ],
  },

  workshop: {
    label: 'Workshop',
    match: /workshop|bootcamp|training|hands-on|masterclass|class/i,
    foodPerHeadINR: 200,
    budget: [
      ['Venue / lab booking', 20, 'Hall or lab with power and Wi-Fi'],
      ['Speaker honorarium & travel', 25, 'Trainer fee, travel, memento'],
      ['Workshop kits & materials', 15, 'Handouts, kits, stationery'],
      ['AV & internet', 8, 'Projector, mics, extra Wi-Fi'],
      ['Certificates & printing', 5, 'Participation certificates, ID tags'],
      ['Marketing', 4, 'Posters, social media'],
    ],
    schedule: [
      ['Lab setup & connectivity test', 60, 'Tech volunteer', 'setup'],
      ['Registration & kit distribution', 30, 'Registration desk'],
      ['Welcome & speaker introduction', 15, 'Host'],
      ['Session 1 – concepts', 90, 'Speaker'],
      ['Tea break', 15, 'Volunteers'],
      ['Session 2 – hands-on lab', 90, 'Speaker'],
      ['Lunch', 45, 'Volunteers'],
      ['Session 3 – project / exercise', 90, 'Speaker'],
      ['Q&A, feedback & certificates', 30, 'Host'],
    ],
    checklist: [
      ['Confirm speaker, topic and fee', 21, 'Organiser', 'high', 'Speaker'],
      ['Book venue / lab', 20, 'Organiser', 'high', 'Venue'],
      ['Publish registration form', 18, 'Organiser', 'high', 'Registration'],
      ['Share prerequisites and software to install', 7, 'Organiser', 'medium', 'Participants'],
      ['Prepare workshop kits and handouts', 5, 'Volunteers', 'medium', 'Materials'],
      ['Test projector, mics and Wi-Fi', 2, 'Tech volunteer', 'high', 'AV'],
      ['Confirm food order and headcount', 2, 'Volunteers', 'high', 'Food'],
      ['Print certificates', 2, 'Organiser', 'medium', 'Printing'],
      ['Send reminder with venue and timing', 1, 'Organiser', 'medium', 'Participants'],
      ['Collect feedback form responses', 0, 'Organiser', 'low', 'Follow-up'],
    ],
  },

  birthday: {
    label: 'Birthday party',
    match: /birthday|bday|anniversary|party|celebration/i,
    foodPerHeadINR: 350,
    budget: [
      ['Venue', 20, 'Party hall, restaurant or home setup'],
      ['Cake', 8, 'Cake and candles'],
      ['Decoration', 12, 'Balloons, backdrop, lights'],
      ['Entertainment', 10, 'Music, games, host'],
      ['Return gifts', 8, 'Small gifts for guests'],
      ['Photography', 7, 'Photographer or photo booth'],
    ],
    schedule: [
      ['Decoration & setup', 90, 'Family / decorator', 'setup'],
      ['Guests arrive & welcome drinks', 30, 'Host'],
      ['Games & music', 60, 'Entertainer'],
      ['Cake cutting', 20, 'Host'],
      ['Dinner', 60, 'Caterer'],
      ['Return gifts & goodbyes', 20, 'Host'],
      ['Cleanup', 45, 'Family'],
    ],
    checklist: [
      ['Fix the guest list', 21, 'Host', 'high', 'Guests'],
      ['Book venue', 18, 'Host', 'high', 'Venue'],
      ['Send invitations', 14, 'Host', 'high', 'Guests'],
      ['Book caterer / restaurant', 10, 'Host', 'high', 'Food'],
      ['Order cake', 5, 'Host', 'high', 'Food'],
      ['Buy decorations and return gifts', 4, 'Family', 'medium', 'Purchases'],
      ['Plan games and playlist', 3, 'Entertainer', 'low', 'Entertainment'],
      ['Confirm RSVPs and final headcount', 2, 'Host', 'high', 'Guests'],
      ['Charge camera / book photographer', 1, 'Family', 'low', 'Photos'],
      ['Pick up cake', 0, 'Family', 'high', 'Food'],
    ],
  },

  wedding: {
    label: 'Wedding / reception',
    match: /wedding|reception|engagement|marriage|sangeet|mehendi/i,
    foodPerHeadINR: 600,
    budget: [
      ['Venue', 22, 'Hall / lawn rental'],
      ['Decoration & flowers', 15, 'Stage, mandap, flowers'],
      ['Photography & video', 10, 'Photo, video, drone'],
      ['Attire & makeup', 8, 'Outfits, makeup artist'],
      ['Music & entertainment', 6, 'DJ / band'],
      ['Invitations & gifts', 5, 'Cards, return gifts'],
    ],
    schedule: [
      ['Venue decoration & vendor setup', 120, 'Decorator', 'setup'],
      ['Guest arrival & welcome', 45, 'Family'],
      ['Main ceremony', 90, 'Priest / officiant'],
      ['Photo session with guests', 60, 'Photographer'],
      ['Dinner buffet', 90, 'Caterer'],
      ['Music & dance', 60, 'DJ'],
      ['Send-off', 30, 'Family'],
    ],
    checklist: [
      ['Book venue', 60, 'Family', 'high', 'Venue'],
      ['Book caterer and tasting', 45, 'Family', 'high', 'Food'],
      ['Book photographer', 40, 'Family', 'high', 'Vendors'],
      ['Print and send invitations', 30, 'Family', 'high', 'Guests'],
      ['Book decorator', 30, 'Family', 'medium', 'Vendors'],
      ['Book makeup artist', 20, 'Family', 'medium', 'Vendors'],
      ['Confirm final headcount with caterer', 5, 'Family', 'high', 'Food'],
      ['Prepare vendor payment schedule', 3, 'Family', 'medium', 'Finance'],
      ['Final walkthrough at venue', 1, 'Family', 'high', 'Venue'],
    ],
  },

  conference: {
    label: 'Conference / seminar',
    match: /conference|seminar|summit|meetup|talk|hackathon|webinar|launch/i,
    foodPerHeadINR: 400,
    budget: [
      ['Venue', 25, 'Hall, breakout rooms'],
      ['AV & streaming', 12, 'Projectors, mics, live stream'],
      ['Speakers', 15, 'Travel, stay, honorarium'],
      ['Branding & swag', 10, 'Badges, banners, kits'],
      ['Marketing', 6, 'Ads, emails, printing'],
      ['Staff & volunteers', 5, 'Meals, T-shirts, travel'],
    ],
    schedule: [
      ['Venue setup & AV test', 75, 'Ops team', 'setup'],
      ['Registration & breakfast', 45, 'Registration desk'],
      ['Opening keynote', 45, 'Host'],
      ['Talks – morning track', 105, 'Speakers'],
      ['Lunch & networking', 60, 'Ops team'],
      ['Panel discussion', 60, 'Moderator'],
      ['Tea break', 20, 'Ops team'],
      ['Talks – afternoon track', 90, 'Speakers'],
      ['Closing & thank-you', 20, 'Host'],
    ],
    checklist: [
      ['Book venue', 45, 'Organiser', 'high', 'Venue'],
      ['Confirm speakers and topics', 35, 'Programme lead', 'high', 'Speakers'],
      ['Open registrations', 30, 'Organiser', 'high', 'Registration'],
      ['Book AV and streaming vendor', 21, 'Ops team', 'high', 'Vendors'],
      ['Order badges and swag', 14, 'Ops team', 'medium', 'Purchases'],
      ['Collect speaker slides', 5, 'Programme lead', 'medium', 'Speakers'],
      ['Confirm catering headcount', 3, 'Ops team', 'high', 'Food'],
      ['Run-of-show rehearsal', 1, 'Organiser', 'high', 'Programme'],
      ['Send attendee reminder email', 1, 'Organiser', 'medium', 'Registration'],
    ],
  },
};

const GENERIC = {
  label: 'Event',
  foodPerHeadINR: 250,
  budget: [
    ['Venue', 25, 'Rental and setup'],
    ['Decoration', 12, 'Decor and signage'],
    ['Sound & AV', 10, 'Mics, speakers, projector'],
    ['Activities / entertainment', 12, 'Programme costs'],
    ['Printing & marketing', 6, 'Invites, posters'],
  ],
  schedule: [
    ['Setup', 60, 'Organiser', 'setup'],
    ['Arrival & welcome', 30, 'Host'],
    ['Main programme – part 1', 90, 'Organiser'],
    ['Refreshments', 30, 'Volunteers'],
    ['Main programme – part 2', 90, 'Organiser'],
    ['Closing', 20, 'Host'],
    ['Cleanup', 30, 'Volunteers'],
  ],
  checklist: [
    ['Fix guest list and goals', 21, 'Organiser', 'high', 'Planning'],
    ['Book venue', 18, 'Organiser', 'high', 'Venue'],
    ['Send invitations', 14, 'Organiser', 'high', 'Guests'],
    ['Book food and vendors', 10, 'Organiser', 'high', 'Vendors'],
    ['Buy supplies and decoration', 4, 'Volunteers', 'medium', 'Purchases'],
    ['Confirm headcount', 2, 'Organiser', 'high', 'Guests'],
    ['Day-before walkthrough', 1, 'Organiser', 'medium', 'Venue'],
  ],
};

export const CURRENCY_FACTOR = { INR: 1, USD: 0.06, EUR: 0.055, GBP: 0.05 };

export function pickTemplate(eventType = '') {
  for (const t of Object.values(TEMPLATES)) {
    if (t.match.test(eventType)) return t;
  }
  return GENERIC;
}
