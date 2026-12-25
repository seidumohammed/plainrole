import type { Job } from "../src/db/schema";
import type { Sector } from "./companies";

export type Role = {
  title: string;
  level: Job["level"];
  /** Yearly full-time pay in pounds. Other countries are worked out from it. */
  pay: [number, number];
  hourly?: true;
  desk?: true;
  summary: string;
  duties: string[];
  needs: string[];
  skills: string[];
};

/** Each company advertises its sector's six roles and four of these. */
export const sharedRoles: Role[] = [
  {
    title: "Accounts Assistant",
    level: "entry",
    pay: [26000, 29500],
    desk: true,
    summary: "Keep supplier bills and customer payments up to date.",
    duties: [
      "Enter supplier bills and check them against orders",
      "Match payments to the bank statement each morning",
      "Chase late payments politely by phone and email",
    ],
    needs: [
      "Careful with numbers",
      "Comfortable with spreadsheets",
      "Happy to ask when something looks wrong",
    ],
    skills: ["Bookkeeping", "Excel"],
  },
  {
    title: "Customer Support Adviser",
    level: "entry",
    pay: [25500, 28500],
    desk: true,
    summary: "Answer customers by email, chat and phone, and fix what you can.",
    duties: [
      "Answer around forty questions a day",
      "Pass on problems with the details the next person needs",
      "Suggest changes to help pages that do not help",
    ],
    needs: [
      "Clear, friendly writing",
      "Patience with people having a bad day",
      "Experience serving customers in any setting",
    ],
    skills: ["Customer service", "Writing"],
  },
  {
    title: "People Adviser",
    level: "mid",
    pay: [32000, 37000],
    desk: true,
    summary: "Be the first person staff and managers ask about work.",
    duties: [
      "Answer questions about leave, contracts and policies",
      "Help managers prepare for difficult conversations",
      "Welcome new starters in their first month",
    ],
    needs: [
      "Experience in a people or HR team",
      "Working knowledge of employment law",
      "Able to keep a confidence",
    ],
    skills: ["Human resources", "Employment law"],
  },
  {
    title: "Marketing Coordinator",
    level: "mid",
    pay: [30000, 35000],
    desk: true,
    summary: "Plan, write and measure our newsletters and campaigns.",
    duties: [
      "Write and send the monthly newsletter",
      "Keep the campaign calendar honest",
      "Report what worked and what did not",
    ],
    needs: [
      "Examples of writing you are proud of",
      "Experience with an email marketing tool",
      "Basic confidence with figures",
    ],
    skills: ["Marketing", "Writing", "Email campaigns"],
  },
  {
    title: "IT Support Technician",
    level: "mid",
    pay: [28500, 33500],
    summary: "Keep laptops, phones and accounts working for the whole team.",
    duties: [
      "Fix day-to-day problems in person and by phone",
      "Set up equipment for new starters",
      "Remove access promptly when people leave",
    ],
    needs: [
      "Experience in an IT support role",
      "Good knowledge of Windows and basic networking",
      "Able to explain things without jargon",
    ],
    skills: ["IT support", "Windows", "Networking"],
  },
  {
    title: "Operations Manager",
    level: "lead",
    pay: [45000, 53000],
    summary: "Make sure the week runs as planned, and fix the plan when not.",
    duties: [
      "Plan staffing and budgets for each quarter",
      "Lead a team of six to ten people",
      "Find the cause of repeated problems",
    ],
    needs: [
      "Experience leading a team",
      "Experience managing a budget",
      "Calm when plans change",
    ],
    skills: ["Operations", "Team leadership", "Budgeting"],
  },
  {
    title: "Data Analyst",
    level: "mid",
    pay: [36000, 43000],
    desk: true,
    summary: "Turn everyday records into answers people can act on.",
    duties: [
      "Build and look after a small set of reports",
      "Answer one-off questions with SQL",
      "Say clearly when the data cannot answer a question",
    ],
    needs: [
      "Good SQL",
      "Experience with a reporting tool",
      "Able to explain a chart to a busy person",
    ],
    skills: ["SQL", "Reporting", "Excel"],
  },
  {
    title: "Executive Assistant",
    level: "senior",
    pay: [36000, 42000],
    summary: "Give two directors a diary that works.",
    duties: [
      "Manage two busy diaries",
      "Prepare papers for monthly meetings",
      "Follow up on actions until they are done",
    ],
    needs: [
      "Experience supporting senior staff",
      "Excellent organisation",
      "Discretion",
    ],
    skills: ["Diary management", "Minute taking"],
  },
];

export const sectorRoles: Record<Sector, Role[]> = {
  office: [
    {
      title: "Receptionist",
      level: "entry",
      pay: [25500, 27500],
      hourly: true,
      summary: "Be the first face people see and the voice they hear.",
      duties: [
        "Welcome visitors and issue passes",
        "Answer and direct calls",
        "Keep the front desk tidy and stocked",
      ],
      needs: [
        "A warm, steady manner",
        "Reliable timekeeping",
        "Confidence using a computer",
      ],
      skills: ["Reception", "Customer service"],
    },
    {
      title: "Payroll Administrator",
      level: "mid",
      pay: [29000, 33500],
      desk: true,
      summary: "Pay people correctly and on time, every time.",
      duties: [
        "Run weekly and monthly payrolls",
        "Check hours, tax codes and deductions",
        "Explain payslips to people who have questions",
      ],
      needs: [
        "Experience running a payroll",
        "Strong attention to detail",
        "Good spreadsheet skills",
      ],
      skills: ["Payroll", "Excel"],
    },
    {
      title: "Office Manager",
      level: "senior",
      pay: [34000, 40000],
      summary: "Run a building that other people never have to think about.",
      duties: [
        "Manage cleaning, repairs and suppliers",
        "Lead a front desk team of four",
        "Keep health and safety records up to date",
      ],
      needs: [
        "Experience managing an office or building",
        "Experience leading a small team",
        "Good at agreeing fair prices",
      ],
      skills: ["Facilities", "Team leadership"],
    },
    {
      title: "Document Controller",
      level: "mid",
      pay: [28000, 32000],
      desk: true,
      summary: "Make sure everyone is reading the latest version.",
      duties: [
        "File, number and share documents",
        "Remove old versions",
        "Train colleagues to find things themselves",
      ],
      needs: [
        "A tidy, methodical approach",
        "Experience with a document system",
        "Clear writing",
      ],
      skills: ["Record keeping", "Administration"],
    },
    {
      title: "Post Room Assistant",
      level: "entry",
      pay: [25000, 26500],
      hourly: true,
      summary: "Sort, deliver and send everything that comes through the door.",
      duties: [
        "Sort the morning post by floor",
        "Book couriers and record parcels",
        "Prepare large mailings",
      ],
      needs: [
        "Able to lift parcels up to 15 kg",
        "Careful with names and addresses",
        "Early starts suit you",
      ],
      skills: ["Post handling", "Organisation"],
    },
    {
      title: "Client Services Coordinator",
      level: "mid",
      pay: [29500, 34000],
      desk: true,
      summary: "Look after thirty clients and spot problems early.",
      duties: [
        "Be the named contact for your clients",
        "Set up new clients in their first two weeks",
        "Hold a short review with each one every quarter",
      ],
      needs: [
        "Experience looking after business customers",
        "Well organised",
        "Comfortable on the phone",
      ],
      skills: ["Account management", "Administration"],
    },
  ],
  shop: [
    {
      title: "Shop Assistant",
      level: "entry",
      pay: [25500, 27000],
      hourly: true,
      summary: "Help customers, keep shelves full and run the till.",
      duties: [
        "Serve customers on the shop floor and till",
        "Unpack deliveries and fill shelves",
        "Write down what customers ask for",
      ],
      needs: [
        "Friendly and reliable",
        "Able to work some Saturdays",
        "No experience needed",
      ],
      skills: ["Customer service", "Till work"],
    },
    {
      title: "Shop Manager",
      level: "lead",
      pay: [33000, 39000],
      summary: "Run one shop as if it were your own.",
      duties: [
        "Lead, train and schedule a team of twelve",
        "Choose part of the shop's stock",
        "Own the shop's sales and waste figures",
      ],
      needs: [
        "Experience running a shop or a department",
        "Fair and consistent with staff",
        "Good with figures",
      ],
      skills: ["Retail management", "Team leadership"],
    },
    {
      title: "Stock Controller",
      level: "mid",
      pay: [27500, 31500],
      summary: "Keep the right amount of everything in the right place.",
      duties: [
        "Count stock and explain differences",
        "Order from regular suppliers",
        "Move slow stock to shops that can sell it",
      ],
      needs: [
        "Experience with stock or a warehouse",
        "Good spreadsheet skills",
        "Persistent about small differences",
      ],
      skills: ["Stock control", "Excel"],
    },
    {
      title: "Window Display Designer",
      level: "mid",
      pay: [29000, 34000],
      summary: "Give people a reason to stop on the pavement.",
      duties: [
        "Design and build a new window every month",
        "Write simple instructions for other shops",
        "Work within a small materials budget",
      ],
      needs: [
        "A portfolio of displays or sets",
        "Practical making skills",
        "Comfortable up a ladder",
      ],
      skills: ["Visual display", "Design"],
    },
    {
      title: "Online Orders Assistant",
      level: "entry",
      pay: [25500, 27500],
      hourly: true,
      summary: "Pick, pack and send online orders without mix-ups.",
      duties: [
        "Pick and pack around eighty orders a shift",
        "Check each parcel before it is sealed",
        "Process returns the day they arrive",
      ],
      needs: [
        "Careful and quick",
        "Able to stand for most of a shift",
        "Comfortable using a scanner",
      ],
      skills: ["Order packing", "Returns"],
    },
    {
      title: "Buyer",
      level: "senior",
      pay: [38000, 45000],
      desk: true,
      summary: "Choose what we sell next year and agree a fair price for it.",
      duties: [
        "Plan ranges with shop teams",
        "Agree prices and delivery dates with suppliers",
        "Drop products that are not earning their place",
      ],
      needs: [
        "Experience buying for shops",
        "Confident negotiator",
        "Able to back a choice with sales figures",
      ],
      skills: ["Buying", "Negotiation"],
    },
  ],
  software: [
    {
      title: "Front-end Developer",
      level: "mid",
      pay: [42000, 52000],
      desk: true,
      summary: "Build screens that busy people understand at a glance.",
      duties: [
        "Build and test features in React and TypeScript",
        "Work with a designer from first sketch to release",
        "Fix accessibility problems as you find them",
      ],
      needs: [
        "Experience with React and TypeScript",
        "Good HTML and CSS",
        "Care about keyboard and screen reader users",
      ],
      skills: ["React", "TypeScript", "CSS"],
    },
    {
      title: "Back-end Developer",
      level: "senior",
      pay: [55000, 68000],
      desk: true,
      summary: "Look after the services and data everything else depends on.",
      duties: [
        "Design and build APIs in Node.js",
        "Improve slow PostgreSQL queries",
        "Share the on-call rota, one week in eight",
      ],
      needs: [
        "Experience running a service in production",
        "Strong SQL",
        "Writes tests that catch real mistakes",
      ],
      skills: ["Node.js", "PostgreSQL", "TypeScript"],
    },
    {
      title: "QA Engineer",
      level: "mid",
      pay: [38000, 46000],
      desk: true,
      summary: "Find problems before customers do, and help prevent them.",
      duties: [
        "Write browser tests for the most important journeys",
        "Explore new features by hand",
        "Help developers test their own work",
      ],
      needs: [
        "Experience testing web applications",
        "Some experience writing automated tests",
        "Clear bug reports",
      ],
      skills: ["Testing", "Playwright"],
    },
    {
      title: "Product Manager",
      level: "senior",
      pay: [55000, 66000],
      desk: true,
      summary: "Decide what we build next and explain why.",
      duties: [
        "Speak to customers every week",
        "Write short, clear plans",
        "Measure whether a change helped",
      ],
      needs: [
        "Experience managing a software product",
        "Able to say no kindly",
        "Comfortable with data",
      ],
      skills: ["Product management", "User research"],
    },
    {
      title: "Junior Developer",
      level: "entry",
      pay: [30000, 35000],
      desk: true,
      summary: "Learn to build software properly, with time set aside for it.",
      duties: [
        "Fix small bugs from your first week",
        "Pair with a senior developer twice a week",
        "Grow into owning a small feature",
      ],
      needs: [
        "Something you have built, of any size",
        "Basic JavaScript or Python",
        "Curiosity and good questions",
      ],
      skills: ["JavaScript", "Git"],
    },
    {
      title: "Technical Writer",
      level: "mid",
      pay: [36000, 43000],
      desk: true,
      summary: "Write help pages that make the support team less busy.",
      duties: [
        "Write and test step-by-step guides",
        "Keep the API documentation correct",
        "Remove pages that nobody needs",
      ],
      needs: [
        "Writing samples",
        "Able to learn a product by using it",
        "Basic understanding of APIs",
      ],
      skills: ["Technical writing", "Documentation"],
    },
  ],
  design: [
    {
      title: "Graphic Designer",
      level: "mid",
      pay: [30000, 36000],
      summary: "Design clear things for people in a hurry.",
      duties: [
        "Take projects from sketch to print-ready files",
        "Test designs with people outside the studio",
        "Talk to printers about materials and cost",
      ],
      needs: [
        "A portfolio with finished work",
        "Strong typography",
        "Good knowledge of print",
      ],
      skills: ["Graphic design", "Typography", "Print"],
    },
    {
      title: "Senior Designer",
      level: "senior",
      pay: [40000, 48000],
      summary: "Lead projects and help two younger designers improve.",
      duties: [
        "Lead three or four projects at a time",
        "Present work to clients",
        "Give useful, specific feedback",
      ],
      needs: [
        "Experience leading design projects",
        "Confident explaining design decisions",
        "A generous approach to teaching",
      ],
      skills: ["Design leadership", "Typography"],
    },
    {
      title: "Design Researcher",
      level: "mid",
      pay: [35000, 42000],
      summary: "Watch how people really behave and tell us what you saw.",
      duties: [
        "Plan and run visits and interviews",
        "Turn notes into findings the team can use",
        "Check whether finished work solved the problem",
      ],
      needs: [
        "Experience running user research",
        "Good listener",
        "Short, honest reports",
      ],
      skills: ["User research", "Interviews"],
    },
    {
      title: "Studio Coordinator",
      level: "entry",
      pay: [26000, 30000],
      summary: "Keep projects, samples and people where they should be.",
      duties: [
        "Track deadlines across the studio",
        "Order samples and materials",
        "Arrange client visits",
      ],
      needs: ["Organised and calm", "Good on the phone", "Interest in design"],
      skills: ["Project coordination", "Administration"],
    },
    {
      title: "Artworker",
      level: "mid",
      pay: [29000, 34000],
      desk: true,
      summary: "Make sure what leaves the studio prints exactly as designed.",
      duties: [
        "Prepare final files for print",
        "Check colour, spelling and barcodes",
        "Keep the studio's templates in order",
      ],
      needs: [
        "Experience preparing print files",
        "Very good eye for detail",
        "Strong knowledge of design software",
      ],
      skills: ["Artwork", "Print"],
    },
    {
      title: "Project Manager",
      level: "senior",
      pay: [38000, 45000],
      desk: true,
      summary: "Keep client projects on time without making anyone rush.",
      duties: [
        "Plan time and budget for each project",
        "Tell clients early when something will slip",
        "Hold a short review after every project",
      ],
      needs: [
        "Experience managing client projects",
        "Straightforward communicator",
        "Good with budgets",
      ],
      skills: ["Project management", "Budgeting"],
    },
  ],
  finance: [
    {
      title: "Payroll Accountant",
      level: "mid",
      pay: [38000, 44000],
      summary: "Run payroll for clients and explain it when they ask.",
      duties: [
        "Run payroll for about twenty clients",
        "File returns before they are due",
        "Answer client questions in plain language",
      ],
      needs: [
        "Experience running payroll for several employers",
        "Good knowledge of payroll tax",
        "Clear on the phone",
      ],
      skills: ["Payroll", "Accounting"],
    },
    {
      title: "Bookkeeper",
      level: "mid",
      pay: [29000, 34000],
      hourly: true,
      desk: true,
      summary: "Keep tidy books for a dozen small businesses.",
      duties: [
        "Record sales, purchases and payments",
        "Match accounts to the bank each month",
        "Prepare figures for the accountant",
      ],
      needs: [
        "Bookkeeping experience",
        "Confident with accounting software",
        "Patient with a shoebox of receipts",
      ],
      skills: ["Bookkeeping", "Accounting"],
    },
    {
      title: "Senior Accountant",
      level: "senior",
      pay: [48000, 57000],
      summary: "Prepare accounts and help owners understand them.",
      duties: [
        "Prepare year-end accounts",
        "Review work by two junior colleagues",
        "Meet clients twice a year",
      ],
      needs: [
        "A recognised accounting qualification",
        "Experience preparing accounts",
        "Able to explain figures simply",
      ],
      skills: ["Accounting", "Tax"],
    },
    {
      title: "Credit Analyst",
      level: "mid",
      pay: [36000, 43000],
      summary: "Read applications and decide who can afford to borrow.",
      duties: [
        "Review accounts and bank statements",
        "Speak to applicants before deciding",
        "Write a short reason for every decision",
      ],
      needs: [
        "Experience reading business accounts",
        "Sound, independent judgement",
        "Clear writing",
      ],
      skills: ["Credit analysis", "Excel"],
    },
    {
      title: "Trainee Accountant",
      level: "entry",
      pay: [26500, 30000],
      summary: "Study for your qualification while doing real work.",
      duties: [
        "Help prepare accounts and tax returns",
        "Check figures against records",
        "Study one day a week, paid",
      ],
      needs: [
        "Good with numbers",
        "Committed to three years of study",
        "Willing to ask questions",
      ],
      skills: ["Accounting", "Excel"],
    },
    {
      title: "Compliance Officer",
      level: "senior",
      pay: [46000, 55000],
      desk: true,
      summary: "Help us follow the rules, and make the rules easy to follow.",
      duties: [
        "Check a sample of files every month",
        "Turn new rules into short guidance",
        "Train every new starter",
      ],
      needs: [
        "Experience in financial compliance",
        "Able to explain why a rule exists",
        "Firm and fair",
      ],
      skills: ["Compliance", "Training"],
    },
  ],
  hospitality: [
    {
      title: "Chef",
      level: "mid",
      pay: [29000, 34000],
      hourly: true,
      summary: "Cook good food from scratch, at sensible hours.",
      duties: [
        "Prepare and cook the daily menu",
        "Keep records of allergens and temperatures",
        "Suggest dishes for next week",
      ],
      needs: [
        "Experience in a professional kitchen",
        "Food safety training",
        "Works cleanly",
      ],
      skills: ["Cooking", "Food safety"],
    },
    {
      title: "Head Chef",
      level: "lead",
      pay: [40000, 47000],
      summary: "Lead a kitchen of eight where nobody shouts.",
      duties: [
        "Plan menus and costs",
        "Train and schedule the team",
        "Keep food waste low and recorded",
      ],
      needs: [
        "Experience running a kitchen",
        "Good with costs",
        "A calm way of leading",
      ],
      skills: ["Cooking", "Team leadership", "Menu planning"],
    },
    {
      title: "Kitchen Assistant",
      level: "entry",
      pay: [25000, 26500],
      hourly: true,
      summary: "Wash, chop, carry and learn.",
      duties: [
        "Prepare vegetables and simple dishes",
        "Keep the kitchen clean through the shift",
        "Receive and store deliveries",
      ],
      needs: ["Reliable", "Happy on your feet", "No experience needed"],
      skills: ["Food preparation", "Cleaning"],
    },
    {
      title: "Front of House Team Member",
      level: "entry",
      pay: [25000, 27000],
      hourly: true,
      summary: "Look after guests from the first hello to the bill.",
      duties: [
        "Welcome and serve guests",
        "Explain the menu, including allergens",
        "Set up and clear the room",
      ],
      needs: [
        "Friendly and attentive",
        "Able to work some weekends",
        "Good memory",
      ],
      skills: ["Customer service", "Table service"],
    },
    {
      title: "Events Coordinator",
      level: "mid",
      pay: [28500, 33000],
      summary: "Plan lunches, parties and meetings that run to time.",
      duties: [
        "Agree plans and prices with customers",
        "Write clear running orders for the team",
        "Be there on the day",
      ],
      needs: [
        "Experience organising events",
        "Good with details",
        "Unflustered by late changes",
      ],
      skills: ["Event planning", "Customer service"],
    },
    {
      title: "Delivery Driver",
      level: "entry",
      pay: [26000, 28500],
      hourly: true,
      summary: "Get every order to the right door on time.",
      duties: [
        "Load and check orders",
        "Follow a planned route",
        "Keep the van clean and report faults",
      ],
      needs: [
        "Full driving licence",
        "Polite at the door",
        "Early starts suit you",
      ],
      skills: ["Driving", "Customer service"],
    },
  ],
};

export const sampleBenefits: string[][] = [
  ["Pay reviewed every January", "Paid training days", "Sick pay from day one"],
  ["Six weeks of paid leave", "Rota or hours agreed in advance"],
  ["Travel costs covered in part", "Paid leave on your birthday"],
  ["Equipment provided", "A paid half day each month for learning"],
];

export const sampleSteps: string[][] = [
  ["A short phone call", "One interview with your manager"],
  ["One interview", "A paid trial shift or half day"],
  ["A video call", "A small task, one hour at most", "A meeting with the team"],
];
