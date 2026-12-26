/**
 * Every kind of work, in groups. A job stores only its kind. The category
 * follows from it, so the two can never disagree.
 */
export const CATEGORIES = {
  technology: {
    label: "Technology",
    kinds: {
      software: "Software development",
      web: "Web and front end",
      mobile: "Mobile apps",
      cloud: "Cloud and DevOps",
      testing: "Software testing",
      security: "Cyber security",
      it_support: "IT support and systems",
    },
  },
  data: {
    label: "Data and AI",
    kinds: {
      data_analysis: "Data analysis",
      data_engineering: "Data engineering",
      machine_learning: "Machine learning and AI",
    },
  },
  design: {
    label: "Design and media",
    kinds: {
      product_design: "Product and UX design",
      graphic_design: "Graphic design",
      video_audio: "Video, audio and music",
    },
  },
  product: {
    label: "Product and projects",
    kinds: {
      product_management: "Product management",
      project_management: "Project management",
    },
  },
  marketing: {
    label: "Marketing and writing",
    kinds: {
      marketing: "Marketing",
      social_media: "Social media and community",
      writing: "Writing and editing",
      translation: "Translation and languages",
    },
  },
  sales: {
    label: "Sales",
    kinds: {
      sales: "Selling",
      account_management: "Account management",
      partnerships: "Partnerships and new business",
    },
  },
  support: {
    label: "Customer service",
    kinds: {
      customer_support: "Customer support",
      customer_success: "Customer success",
    },
  },
  finance: {
    label: "Finance",
    kinds: {
      accounting: "Accounting and payroll",
      financial_analysis: "Financial analysis and banking",
      insurance: "Insurance and claims",
    },
  },
  people: {
    label: "People and hiring",
    kinds: { hr: "Human resources", recruitment: "Recruitment" },
  },
  office: {
    label: "Office and operations",
    kinds: {
      administration: "Administration and assistants",
      operations: "Operations and strategy",
      logistics: "Buying, stock and delivery",
    },
  },
  health: {
    label: "Health and care",
    kinds: {
      doctors: "Doctors",
      nursing: "Nursing",
      therapy: "Therapy and mental health",
      health_other: "Other health work",
    },
  },
  education: {
    label: "Education and science",
    kinds: {
      teaching: "Teaching and training",
      research: "Science and research",
    },
  },
  legal: {
    label: "Legal and compliance",
    kinds: { law: "Law", compliance: "Compliance and policy" },
  },
  engineering: {
    label: "Engineering and building",
    kinds: {
      hardware: "Electrical and hardware",
      mechanical: "Mechanical and process",
      construction: "Building and architecture",
    },
  },
  services: {
    label: "Hospitality and shops",
    kinds: {
      hospitality: "Food, hotels and events",
      retail: "Shops",
    },
  },
  // Left out of every list until somebody asks for it. See isAiTraining.
  ai_training: {
    label: "AI training",
    kinds: { ai_training: "AI training and labelling" },
  },
  other: { label: "Everything else", kinds: { other: "Other work" } },
} as const satisfies Record<
  string,
  { label: string; kinds: Record<string, string> }
>;

export type Category = keyof typeof CATEGORIES;

const all = Object.entries(CATEGORIES) as [
  Category,
  { label: string; kinds: Record<string, string> },
][];

export const categories = all.map(([value, { label }]) => ({ value, label }));

export const isCategory = (text: string): text is Category =>
  Object.hasOwn(CATEGORIES, text);

export const kindsOf = (category: Category) =>
  Object.entries<string>(CATEGORIES[category].kinds).map(([value, label]) => ({
    value,
    label,
  }));

const byKind = new Map(
  all.flatMap(([category, { kinds }]) =>
    Object.entries(kinds).map(([kind, label]) => [
      kind,
      { category, label, group: CATEGORIES[category].label },
    ]),
  ),
);

/**
 * Companies that hire freelancers by the thousand to train AI. Their titles
 * say "Lawyer" or "Surgeon", so the title alone does not show what the work is.
 */
const aiTrainers = new Set([
  "alignerr",
  "appen",
  "dataannotation",
  "invisible technologies",
  "labelbox",
  "mercor",
  "micro1",
  "mindrift",
  "oneforma",
  "outlier",
  "outlier ai",
  "prolific",
  "rise data labs",
  "scale ai",
  "surge ai",
  "telus digital ai",
  "toloka",
  "turing",
  "volga partners",
  "xperteez technology",
]);
const trainsAi =
  /\bAI[- ](training|trainer) (data|platform|project|task)|\b(train|evaluate|improve|teach)(ing)? (\w+ ){0,3}(AI|LLM|large language)( \w+)? (models?|systems?)\b/i;

/**
 * Freelance work that trains or checks AI. A person on the staff of such a
 * company does something else, and so does an engineer who builds the models.
 */
export function isAiTraining(job: {
  title: string;
  employer: string;
  description: string;
  hours?: string;
  contract?: string;
}): boolean {
  if (guessKind(job.title) === "ai_training") return true;
  if (job.contract ? job.contract !== "contractor" : job.hours === "full_time")
    return false;
  return (
    aiTrainers.has(job.employer.toLowerCase()) || trainsAi.test(job.description)
  );
}

/** The label and category of a kind, or undefined when there is no such kind. */
export const findKind = (kind: string) => byKind.get(kind);

/** Choices for the job form, such as "Technology: Mobile apps". */
export const kindOptions = [...byKind].map(([value, { label, group }]) => ({
  value,
  label: value === "other" ? label : `${group}: ${label}`,
}));

// Read from top to bottom, so special cases stand above general words.
const rules: [RegExp, string][] = [
  [
    /annotat|label(l)?ing|\bai (video |content |data )?(train(er|ing)|evaluat|tutor)|\bllm (train|evaluat)|\brater\b/,
    "ai_training",
  ],
  [/business develop/, "partnerships"],
  [/\baccount (exec|manag|director)/, "account_management"],
  [/\bsales\b(?! ?force)/, "sales"],
  [/product (manager|owner)/, "product_management"],
  [/media (buyer|planner|supervisor)|google ads/, "marketing"],
  [/translat|interpret(er|ing)|locali[sz]ation|linguist/, "translation"],
  [
    /teacher|tutor|instructor|\bteaching\b|faculty|lecturer|professor|curriculum|trainer\b/,
    "teaching",
  ],
  [/recruit|talent (acquisition|partner|sourc)|\bsourcer\b/, "recruitment"],
  [
    /human resources|\bhr\b|\bhris\b|people (adviser|advisor|partner|operations|manager|ops)|compensation|learning and development/,
    "hr",
  ],
  [
    /paralegal|lawyer|attorney|counsel\b|\blegal\b|solicitor|contracts? manager/,
    "law",
  ],
  [
    /therap(ist|y)|counsell?or|psycholog|psychiatr|mental health|speech language/,
    "therapy",
  ],
  [/\bnurse|nursing|\brn\b|midwi/, "nursing"],
  [
    /physician|doctor\b|hospitalist|cardiolog|pathologist|p(a)?ediatric|surge(on|ry)|radiolog|dermatolog|neurolog|optometr|ophthalm|rheumatolog|otolaryng|geriatric|anesthesi|\bmd\b|dentist|urolog|oncologist/,
    "doctors",
  ],
  [
    /pharmac|medical|clinical|patient|\bcare (manager|coordinator|assistant)|health ?care|veterinar|dietit|nutrition|case manager|telehealth/,
    "health_other",
  ],
  [
    /compliance|regulatory|policy|privacy|\baudit(or)?\b|\bkyc\b|\baml\b|geopolitic|national security|intelligence (agency|operations|&)/,
    "compliance",
  ],
  [
    /cyber|security (engineer|analyst|architect|specialist|research|operations|lead)|infosec|penetration|threat|\bsoc analyst|application security/,
    "security",
  ],
  [
    /machine learning|\bml\b|\bai\b.*(engineer|scientist|research|developer|architect)|(engineer|scientist|developer).*\b(ai|llm|genai)\b|deep learning|computer vision|\bnlp\b|artificial intelligence/,
    "machine_learning",
  ],
  [
    /data engineer|\betl\b|data (platform|warehouse|architect|infrastructure)|analytics engineer|database/,
    "data_engineering",
  ],
  [
    /data (analyst|analysis|scien|analytic|specialist)|business intelligence|\bbi (analyst|developer)|analytics|statistic|business analyst|quantitative/,
    "data_analysis",
  ],
  [
    /\bqa\b|quality assurance engineer|test (engineer|automation|analyst)|software test|\bsdet\b|\btester\b/,
    "testing",
  ],
  [
    /devops|site reliability|\bsre\b|cloud|platform engineer|infrastructure engineer|kubernetes/,
    "cloud",
  ],
  [/\bios\b|android|mobile|flutter|react native/, "mobile"],
  [
    /front ?end|webflow|wordpress|web (developer|designer|engineer)|website|shopify|\breact\b/,
    "web",
  ],
  [
    /\bit (support|operations|manager|admin|specialist|technician)|help ?desk|desktop support|system(s)? admin|network (engineer|admin)|technical support|support engineer|salesforce admin/,
    "it_support",
  ],
  [
    /electrical|electronic|semiconductor|\basic\b|firmware|embedded|hardware|\brf\b|silicon|\bfpga\b/,
    "hardware",
  ],
  [
    /mechanical|manufactur|process engineer|chemical|\bhse\b|safety manager|maintenance|industrial|technician|coatings|diesel/,
    "mechanical",
  ],
  [
    /construction|civil engineer|structural|^architect|\bbim\b|autocad|estimator|surveyor|carpent|site manager|joiner|electrician/,
    "construction",
  ],
  [
    /software|full ?stack|back ?end|programmer|\bswe\b|developer|engineering manager|(java|python|ruby|golang|rust|node|php|net) engineer|(staff|senior|principal|systems|solutions?|founding|product|ai) engineer|engineering lead|\bcto\b|solutions? architect/,
    "software",
  ],
  [
    /product design|\bux\b|\bui\b|user (experience|research)|interaction design/,
    "product_design",
  ],
  [
    /video|audio|music|voice|sound|animat|motion|photograph|podcast|film/,
    "video_audio",
  ],
  [/graphic|illustrat|designer|art director|visual design/, "graphic_design"],
  [/social media|community manager|influencer|\bcommunity\b/, "social_media"],
  [
    /writ(er|ing)|editor|journalis|content (strateg|creator|specialist|manager)|proofread/,
    "writing",
  ],
  [
    /product (manager|owner|management|lead)|head of product|\bcpo\b/,
    "product_management",
  ],
  [
    /project (manage|coordinat|lead)|program(me)? (manag|coordinat|director)|scrum|delivery manager|\bpmo\b/,
    "project_management",
  ],
  [
    /customer success|client success|onboarding|implementation/,
    "customer_success",
  ],
  [
    /account (manag|executive|director)|client (partner|relationship)/,
    "account_management",
  ],
  [
    /business development|partner(ship)?s?\b|\bgtm\b|new business/,
    "partnerships",
  ],
  [
    /marketing|\bseo\b|\bppc\b|paid (media|social|search|ads)|growth|brand|creative strateg|demand generation|public relations|copywrit/,
    "marketing",
  ],
  [/insurance|claims|underwrit|actuar/, "insurance"],
  [
    /account(ant|ing|s)|bookkeep|payroll|\btax\b|controller|billing|invoic/,
    "accounting",
  ],
  [
    /financ|investment|bank(ing|er)|trader|trading|\bfp&a\b|treasury|economist|mortgage|loan|credit/,
    "financial_analysis",
  ],
  [/\bsales\b|\bseller\b|closer|telemarket|\bsdr\b|revenue/, "sales"],
  [
    /customer (support|service|care|experience)|call cent|contact cent|support (agent|specialist|representative|adviser)|chat agent|client service/,
    "customer_support",
  ],
  [
    /warehouse|logistic|supply chain|procurement|purchas|buyer|driver|dispatch|freight|courier|inventory|fleet/,
    "logistics",
  ],
  [
    /chef|cook\b|kitchen|baker|waiter|barista|restaurant|hotel|front of house|housekeep|event|travel|hospitality|food/,
    "hospitality",
  ],
  [/shop|store manager|retail|merchandis/, "retail"],
  [
    /assistant|administrat|receptionist|secretary|data entry|clerk|office|scheduler/,
    "administration",
  ],
  [
    /scien(ce|tist)|research|laborator|biolog|chemist|physic|environmental|climate/,
    "research",
  ],
  [
    /operations|strateg|chief of staff|consultant|director|general manager|transformation|coordinator|\bmanager\b/,
    "operations",
  ],
];

/**
 * The most likely kind for a job that nobody sorted by hand. The title is
 * tried first, then each further hint, and "other" is the honest last answer.
 */
export function guessKind(title: string, ...hints: string[]): string {
  for (const hint of [title, ...hints]) {
    const text = ` ${hint} `
      .toLowerCase()
      .replace(/[-_/|,.()–—]+/g, " ")
      .replace(/\s+/g, " ");
    const rule = rules.find(([pattern]) => pattern.test(text.trim()));
    if (rule) return rule[1];
  }
  // On its own, "engineer" nearly always means software in a remote job.
  return /engineer/i.test(title) ? "software" : "other";
}
