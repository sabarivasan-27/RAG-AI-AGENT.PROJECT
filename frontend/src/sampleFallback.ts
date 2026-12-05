import type { AskResult, Decision, Digest, Doc, EvalState, GraphEdge, GraphNode, Stats } from "./api";

export const SAMPLE_STATS: Stats = {
  documents: 11,
  processing: 0,
  decisions: 8,
  queries: 24,
  avg_latency_ms: 2400,
  by_source: [
    { source_type: "meeting", n: 4 },
    { source_type: "email", n: 2 },
    { source_type: "report", n: 2 },
    { source_type: "chat", n: 1 },
    { source_type: "decision", n: 1 },
    { source_type: "document", n: 1 },
  ],
  projects: ["Pulse", "Atlas"],
};

export const SAMPLE_DOCS: Doc[] = [
  {
    id: "sample-1",
    title: "2025-02-14_architecture_review_meeting.md",
    source_type: "meeting",
    project: "Pulse",
    doc_date: "2025-02-14",
    people: ["Rahul Verma", "Kavya Iyer", "Arjun Mehta"],
    summary: "Agreed to migrate Pulse from MongoDB to PostgreSQL after the 5 February availability query outage.",
    status: "ready",
    error: null,
    chars: 1420,
    created_at: "2025-02-14T10:00:00Z",
    decisions: [],
  },
  {
    id: "sample-2",
    title: "2025-01-20_payments_vendor_email.eml",
    source_type: "email",
    project: "Pulse",
    doc_date: "2025-01-20",
    people: ["Arjun Mehta", "Kavya Iyer", "Rahul Verma"],
    summary: "Selected Razorpay over Stripe and PayU for native UPI support and lower transaction fees (2% vs 2.9%).",
    status: "ready",
    error: null,
    chars: 980,
    created_at: "2025-01-20T10:12:00Z",
    decisions: [],
  },
  {
    id: "sample-3",
    title: "2025-04-02_launch_delay_email.eml",
    source_type: "email",
    project: "Pulse",
    doc_date: "2025-04-02",
    people: ["Priya Sharma", "Kavya Iyer", "Rahul Verma"],
    summary: "Moved the Pulse launch from 15 April to 6 May 2025 to resolve three high-severity SecureAxis findings.",
    status: "ready",
    error: null,
    chars: 1120,
    created_at: "2025-04-02T09:30:00Z",
    decisions: [],
  },
];

export const SAMPLE_DECISIONS: Decision[] = [
  {
    id: 1,
    doc_id: "sample-2",
    doc_title: "2025-01-20_payments_vendor_email.eml",
    source_type: "email",
    title: "Use Razorpay for Pulse payments",
    decision: "Select Razorpay instead of Stripe or PayU as the payment provider for Pulse.",
    rationale: "70% of pilot clinics pay over UPI, and Razorpay quoted 2% fees versus 2.9% for Stripe.",
    owner: "Arjun Mehta",
    decision_date: "2025-01-20",
    project: "Pulse",
  },
  {
    id: 2,
    doc_id: "sample-1",
    doc_title: "2025-02-14_architecture_review_meeting.md",
    source_type: "meeting",
    title: "Migrate Pulse backend to PostgreSQL",
    decision: "Replace MongoDB with PostgreSQL for Pulse bookings and reporting.",
    rationale: "The 5 February outage showed relational joins and reporting queries timed out in MongoDB.",
    owner: "Rahul Verma",
    decision_date: "2025-02-14",
    project: "Pulse",
  },
  {
    id: 3,
    doc_id: "sample-3",
    doc_title: "2025-04-02_launch_delay_email.eml",
    source_type: "email",
    title: "Move Pulse launch to 6 May",
    decision: "Delay the Pulse public launch from 15 April to 6 May 2025.",
    rationale: "SecureAxis found 3 high-severity security issues that Kavya Iyer is fixing before launch.",
    owner: "Priya Sharma",
    decision_date: "2025-04-02",
    project: "Pulse",
  },
];

export const SAMPLE_GRAPH: { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean } = {
  nodes: [
    { id: "Kavya Iyer", type: "person", description: "Backend lead who mitigated the Feb 5 outage and closed the security audit.", sources: ["2025-02-05_pulse_eng_slack.json", "2025-04-25_security_remediation_report.md"] },
    { id: "Rahul Verma", type: "person", description: "CTO who approved the PostgreSQL migration and Razorpay.", sources: ["2025-02-14_architecture_review_meeting.md"] },
    { id: "Pulse", type: "project", description: "Clinic booking and payments platform.", sources: ["2025-01-08_pulse_kickoff_meeting.md"] },
    { id: "PostgreSQL", type: "technology", description: "Primary relational database for Pulse.", sources: ["2025-02-14_architecture_review_meeting.md"] },
    { id: "Razorpay", type: "organization", description: "Payment provider chosen for UPI support.", sources: ["2025-01-20_payments_vendor_email.eml"] },
  ],
  edges: [
    { id: "e1", source: "Kavya Iyer", target: "Pulse", description: "Leads backend engineering and security remediation for Pulse", keywords: "engineering", weight: 2 },
    { id: "e2", source: "Rahul Verma", target: "PostgreSQL", description: "Approved migration from MongoDB to PostgreSQL", keywords: "approval", weight: 2 },
    { id: "e3", source: "Pulse", target: "PostgreSQL", description: "Runs bookings and reporting on PostgreSQL", keywords: "database", weight: 2 },
    { id: "e4", source: "Pulse", target: "Razorpay", description: "Uses Razorpay for UPI clinic payments", keywords: "payments", weight: 1 },
  ],
  truncated: false,
};

export const SAMPLE_EXPERTS = [
  { person: "Kavya Iyer", topics: ["PostgreSQL", "Security audit", "Booking API", "On-call"], count: 6 },
  { person: "Arjun Mehta", topics: ["Razorpay", "Payments", "UPI", "Checkout"], count: 4 },
  { person: "Meera Nair", topics: ["Atlas", "Metabase", "dbt", "Reporting"], count: 4 },
];

export const SAMPLE_DIGEST: Digest = {
  headline: "Pulse launched cleanly on 6 May after migrating to PostgreSQL and closing all security audit items.",
  themes: [
    { title: "Reliability over speed", detail: "The team delayed launch by three weeks to resolve SecureAxis findings and move off MongoDB." },
    { title: "Self-serve analytics", detail: "Atlas launched to give finance and product teams direct access to Pulse metrics." },
  ],
  changed_decisions: [
    { topic: "Primary database", before: "MongoDB", after: "PostgreSQL", why: "Availability lookup scans caused the 5 Feb outage and reporting required joins." },
    { topic: "Launch date", before: "15 April 2025", after: "6 May 2025", why: "Needed time to fix three high-severity security findings." },
  ],
  risks: [
    { title: "On-call concentration", detail: "Kavya Iyer carried primary on-call and security remediation simultaneously." },
  ],
  open_questions: [
    "Why did we move from MongoDB to PostgreSQL?",
    "Why was the Pulse launch delayed?",
  ],
  recommendations: [
    "Rotate primary on-call duties across two engineers.",
  ],
};

export const SAMPLE_EVAL: EvalState = {
  running: false,
  error: null,
  results: {
    ran_at: "Sample data (backend offline)",
    rows: [
      {
        question: "Why did we move from MongoDB to PostgreSQL?",
        expected: "Feb 5 outage and relational reporting joins",
        type: "multi",
        memory_answer: "Because a slow MongoDB availability query caused the 5 Feb outage and reporting needed joins.",
        memory_correct: true,
        memory_source_hit: true,
        memory_seconds: 2.1,
        keyword_top3_hit: true,
        keyword_first_rank: 2,
        manual_minutes: 6,
        error: null,
      },
      {
        question: "Why was the Pulse launch delayed and to when?",
        expected: "3 high-severity security issues; moved to 6 May 2025",
        type: "single",
        memory_answer: "Moved from 15 April to 6 May 2025 to fix three high-severity SecureAxis findings.",
        memory_correct: true,
        memory_source_hit: true,
        memory_seconds: 1.8,
        keyword_top3_hit: true,
        keyword_first_rank: 1,
        manual_minutes: 3,
        error: null,
      },
    ],
    summary: {
      questions: 12,
      memory_accuracy: 0.92,
      memory_source_hit: 0.92,
      keyword_top3_hit: 0.58,
      avg_memory_seconds: 2.4,
      avg_manual_minutes: 5.5,
      multi_hop_memory_accuracy: 0.86,
      multi_hop_keyword_top3_hit: 0.4,
    },
  },
};

export function sampleAskFallback(question: string): AskResult {
  return {
    answer:
      `Here is what I found in the sample memory for **"${question}"**:\n\n` +
      `- Pulse migrated from **MongoDB to PostgreSQL** on 14 February 2025 after the 5 February outage [1].\n` +
      `- **Razorpay** was chosen for payments because of native UPI support and 2% fees [2].\n` +
      `- The launch moved from 15 April to **6 May 2025** to close three high-severity security findings [3].`,
    found: true,
    mode: "sample",
    latency_ms: 420,
    references: [
      { reference_id: "1", file_path: "2025-02-14_architecture_review_meeting.md" },
      { reference_id: "2", file_path: "2025-01-20_payments_vendor_email.eml" },
      { reference_id: "3", file_path: "2025-04-02_launch_delay_email.eml" },
    ],
    entities: [
      { name: "Kavya Iyer", type: "person", description: "Backend and security lead" },
      { name: "PostgreSQL", type: "technology", description: "Primary database for Pulse" },
      { name: "Razorpay", type: "organization", description: "Payment provider" },
    ],
    chunks: [
      { file_path: "2025-02-14_architecture_review_meeting.md", content: "Rahul Verma approved migrating Pulse from MongoDB to PostgreSQL after the 5 Feb availability query outage." },
      { file_path: "2025-01-20_payments_vendor_email.eml", content: "We are going with Razorpay: native UPI support and 2% transaction fees vs 2.9% for Stripe." },
      { file_path: "2025-04-02_launch_delay_email.eml", content: "Pulse launch moved from 15 April to 6 May 2025 to resolve 3 high-severity SecureAxis findings." },
    ],
  };
}
