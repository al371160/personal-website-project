// The sentence on the tree (components/SentenceTree.js). Each entry is a branch.
//
//   say    what gets written when it is picked; starts with a comma if it needs one
//   label  shorter text for the branch itself, when `say` is too long
//   next   the branches that grow from it, as many as you like
//   slug   a project: its picture is on the branch
//   name   a project's label
//   icon   "water": moving light in place of a project picture (WaterIcon.js);
//          "carousel": a turning ring of project pictures (CarouselIcon.js)
//   href   a link that opens when the branch is picked
//   to     a page of this site that opens when the branch is picked
//   copies text put on the clipboard when the branch is picked
const REACH = ["email", "linkedin", "github", "itch", "x"];
const TOPICS = ["interfaces", "games", "graphics", "brands", "hardware"];
const AFTER_PROJECT = ["open", "more", "reachToo"];

export const ROOT = "alex";
export const THANKS_AFTER = 3;

export const BRANCHES = {
  alex: { say: "Alex is", next: ["designer", "student", "reach", "happiest"] },

  designer: { say: "a multidisciplinary designer with experience in", label: "a multidisciplinary designer", next: TOPICS },
  student: {
    say: "studying Computer Graphics and Design at the University of Pennsylvania",
    label: "studying at Penn",
    next: ["experience", "resume", "reachToo"],
  },
  reach: { say: "easy to reach", next: [...REACH, "resumeToo"] },
  happiest: { say: "happiest", next: ["water", "carousel"] },
  water: { label: "near or in water", icon: "water", to: "/water" },
  carousel: { label: "riding a carousel", icon: "carousel", to: "/playground" },

  experience: { say: ", with experience in", label: "with experience in", next: TOPICS },
  interfaces: { say: "interfaces, like", label: "interfaces", next: ["pennLabs", "pact", "aegis"] },
  games: { say: "games, like", label: "games", next: ["clockwork", "saturn", "doodle"] },
  graphics: { say: "computer graphics, like", label: "computer graphics", next: ["dunecraft", "saturn", "pact"] },
  brands: { say: "branding, like", label: "branding", next: ["racing", "orble"] },
  hardware: { say: "hardware, like", label: "hardware", next: ["orble", "doodle"] },

  pennLabs: { slug: "penn-labs", name: "Penn Labs", say: "a club dashboard for Penn Labs, redesigned around what officers told us", next: AFTER_PROJECT },
  pact: { slug: "pact", name: "Pact", say: "the map inside Pact, made from real street data and custom shaders", next: AFTER_PROJECT },
  aegis: { slug: "nasa-apps", name: "AEGIS", say: "AEGIS, medical software for spacewalks", next: AFTER_PROJECT },
  dunecraft: { slug: "minecraft", name: "DuneCraft", say: "DuneCraft, a voxel world written from scratch in C++", next: AFTER_PROJECT },
  saturn: { slug: "saturn", name: "Saturn", say: "Saturn, an indie game he's building in public", next: AFTER_PROJECT },
  clockwork: { slug: "clockwork-climb", name: "Clockwork Climb", say: "Clockwork Climb, a puzzle where you draw the bounces", next: AFTER_PROJECT },
  racing: { slug: "penn-electric-racing", name: "electric race car", say: "the livery of an electric race car", next: AFTER_PROJECT },
  orble: { slug: "orble-tea", name: "Orble Tea", say: "Orble Tea, an automated boba machine", next: AFTER_PROJECT },
  doodle: { slug: "hackprinceton-2026", name: "Doodle Duel", say: "Doodle Duel, which pairs AI animation with a haptics headset", next: AFTER_PROJECT },

  open: { label: "see the project", opens: "project" }, // goes to the project it grows from
  more: { say: ", as well as", label: "as well as", next: TOPICS },
  reachToo: { say: ", and is easy to reach", label: "and is easy to reach", next: [...REACH, "resumeToo"] },

  // easter egg: offered beside the usual choices once THANKS_AFTER different projects were picked
  thanks: {
    say: ", and since you were kind enough to explore, here is more of his work",
    label: "and thank you for exploring",
    next: ["moreWork"],
  },
  moreWork: { label: "see more work", to: "/more-work" },

  exit: { label: "See the path so far", exits: true }, // the circled x, added to the newest joint

  resumeToo: { say: "once you've read his résumé", label: "read his résumé", href: "https://drive.google.com/file/d/1v3nWHiU0BMXfvxDUW3JEkwUM9SA2RLsz/view?usp=sharing" },
  resume: { say: ", and here's his résumé", label: "and here's his résumé", href: "https://drive.google.com/file/d/1v3nWHiU0BMXfvxDUW3JEkwUM9SA2RLsz/view?usp=sharing" },
  email: { say: "by email", copies: "aliu10@seas.upenn.edu" },
  copied: { label: "email copied" }, // grows from a branch that copies
  linkedin: { say: "on LinkedIn", href: "https://www.linkedin.com/in/alexander-liu-282739206/" },
  github: { say: "on GitHub", href: "https://github.com/al371160" },
  itch: { say: "on itch.io", href: "https://al371160.itch.io/" },
  x: { say: "on X", href: "https://x.com/a1ex1iu_cgart" },
};
